import 'server-only';
import crypto from 'crypto';
import type { Payload } from 'payload';
import { audit, type AuditEntry } from '@/cms/audit';
import { layout } from '@/cms/emails';
import { PROVIDER_LABEL, displayName, type Candidate, type Linked, type Profile, type Provider, type SignInMethods } from './social';

/**
 * One-click sign-in, database side (see lib/auth/social.ts for the flow). Provider accounts live in `social-logins`
 * (customer, provider, the provider's own account id; staff-only); a unique index on provider + account id stops one
 * provider account from belonging to two customers.
 */

type Raw = { id: number; email: string; name?: string; _verified?: boolean | null; noPassword?: boolean | null };
type Row = Linked & { id: number; customer: number | { id: number }; linkedAt?: string | null };
type Meta = Pick<AuditEntry, 'ip' | 'userAgent'>;

const customerOf = (r: Row) => (typeof r.customer === 'object' ? r.customer.id : r.customer);
async function load(payload: Payload, id: number) {
  return (await payload.findByID({ collection: 'customers', id, depth: 0, overrideAccess: true, showHiddenFields: true }).catch(() => null)) as unknown as Raw | null;
}
async function rowsOf(payload: Payload, customerId: number) {
  const { docs } = await payload.find({ collection: 'social-logins', where: { customer: { equals: customerId } }, depth: 0, limit: 20, sort: 'createdAt', overrideAccess: true });
  return docs as unknown as Row[];
}
async function candidate(payload: Payload, r: Raw): Promise<Candidate> {
  return { id: r.id, verified: !!r._verified, linked: (await rowsOf(payload, r.id)).map((l) => ({ provider: l.provider, subject: l.subject, email: l.email })) };
}

/** The customer this provider account is linked to, if any. */
export async function findBySubject(payload: Payload, provider: Provider, subject: string) {
  const { docs } = await payload.find({ collection: 'social-logins', where: { and: [{ provider: { equals: provider } }, { subject: { equals: subject } }] }, depth: 0, limit: 1, overrideAccess: true });
  const row = docs[0] as unknown as Row | undefined;
  const c = row ? await load(payload, customerOf(row)) : null;
  return c ? candidate(payload, c) : null;
}

export async function findByEmail(payload: Payload, email: string | undefined) {
  if (!email) return null;
  const { docs } = await payload.find({ collection: 'customers', where: { email: { equals: email.toLowerCase() } }, depth: 0, limit: 1, overrideAccess: true, showHiddenFields: true });
  return docs[0] ? candidate(payload, docs[0] as unknown as Raw) : null;
}

/** Every way this customer can sign in: password (unless they signed up with a provider and never set one), passkeys, providers. */
export async function signInMethods(payload: Payload, customerId: number): Promise<SignInMethods & { email: string; linked: (Linked & { linkedAt?: string | null })[] }> {
  const r = await load(payload, customerId);
  const { totalDocs } = await payload.count({ collection: 'passkeys', where: { customer: { equals: customerId } }, overrideAccess: true });
  const linked = (await rowsOf(payload, customerId)).map((l) => ({ provider: l.provider, subject: l.subject, email: l.email, linkedAt: l.linkedAt }));
  return { email: r?.email ?? '', password: !r?.noPassword, passkeys: totalDocs, providers: linked, linked };
}

/** Adds (or refreshes) the link to this provider account. Throws if another customer already has it (unique index). */
export async function linkIdentity(payload: Payload, customerId: number, provider: Provider, profile: Profile) {
  const { docs } = await payload.find({ collection: 'social-logins', where: { and: [{ provider: { equals: provider } }, { subject: { equals: profile.subject } }] }, depth: 0, limit: 1, overrideAccess: true });
  const existing = docs[0] as unknown as Row | undefined;
  if (existing && customerOf(existing) !== customerId) throw new Error('This provider account belongs to another customer');
  const data = { customer: customerId, provider, subject: profile.subject, email: profile.email?.toLowerCase() ?? null, linkedAt: new Date().toISOString() };
  // context.skipAudit: audited by the caller, with the provider and how it happened
  if (existing) await payload.update({ collection: 'social-logins', id: existing.id, overrideAccess: true, context: { skipAudit: true }, data });
  else await payload.create({ collection: 'social-logins', overrideAccess: true, context: { skipAudit: true }, data });
}

/** Disconnects the customer's account at this provider; returns what was removed (null if none). */
export async function unlinkIdentity(payload: Payload, customerId: number, provider: Provider) {
  const rows = (await rowsOf(payload, customerId)).filter((l) => l.provider === provider);
  for (const r of rows) await payload.delete({ collection: 'social-logins', id: r.id, overrideAccess: true, context: { skipAudit: true } });
  return rows[0] ?? null;
}

/** After a password reset every other way in is removed (lib/panel/actions.ts): returns the providers that were connected. */
export async function unlinkAllProviders(payload: Payload, customerId: number) {
  const rows = await rowsOf(payload, customerId);
  for (const r of rows) await payload.delete({ collection: 'social-logins', id: r.id, overrideAccess: true, context: { skipAudit: true } });
  return rows.map((r) => r.provider);
}

/**
 * An account was created with this email but never confirmed, and now the email's real owner arrives through a provider
 * that has verified it. Whoever made the account may have set its password (someone else's email, waiting for the owner
 * to start using it), so that password is replaced with a random one and any sessions are dropped before the owner gets in.
 * (An unconfirmed account can't sign in, add passkeys or turn on two-step sign-in, so nothing else can be waiting.)
 */
export async function claimUnverified(payload: Payload, customerId: number) {
  await payload.update({ collection: 'customers', id: customerId, overrideAccess: true, context: { skipAudit: true }, data: { password: crypto.randomBytes(32).toString('base64url') } });
  await payload.db.updateOne({ collection: 'customers', id: customerId, data: { _verified: true, _verificationToken: null, noPassword: true, sessions: [] }, returning: false });
}

/**
 * A new account from a provider profile: customer (email already verified by the provider, a random password nobody
 * knows), organisation, owner membership, and the terms acceptance in the audit log, like the sign-up form.
 */
export async function createSocialAccount(payload: Payload, provider: Provider, profile: Profile, meta: Meta) {
  const email = profile.email!.toLowerCase();
  const name = displayName(profile);
  let customerId: number | undefined;
  try {
    const customer = await payload.create({
      collection: 'customers',
      overrideAccess: true,
      disableVerificationEmail: true, // the provider has verified the address
      context: { skipAudit: true },
      data: {
        name,
        email,
        password: crypto.randomBytes(32).toString('base64url'),
        _verified: true,
        noPassword: true,
      } as never,
    });
    customerId = customer.id;
    await linkIdentity(payload, customer.id, provider, profile);
    // Make sure: Payload's create marks new accounts unverified when verification is on
    await payload.db.updateOne({ collection: 'customers', id: customer.id, data: { _verified: true, _verificationToken: null }, returning: false });
    const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: `${name}'s account`, billingEmail: email } });
    await payload.create({ collection: 'memberships', overrideAccess: true, data: { customer: customer.id, organisation: org.id, role: 'owner' } });
    // The agreement is shown next to the buttons ("By continuing, you agree to …") and recorded here, as for the form
    await audit(payload, { action: 'customer.signup', actorType: 'customer', actorId: String(customer.id), actorEmail: email, entity: 'customers', entityId: String(customer.id), ...meta, meta: { via: provider, acceptedTerms: true, termsUrl: '/legal/terms', privacyUrl: '/legal/privacy', acceptedAt: new Date().toISOString() } });
    return customer.id;
  } catch (err) {
    if (customerId) await payload.delete({ collection: 'customers', id: customerId, overrideAccess: true }).catch(() => {});
    throw err;
  }
}

/** Tells the account owner a provider was connected or removed, so a change they didn't make is noticed. */
export async function sendLinkEmail(payload: Payload, to: string, provider: Provider, kind: 'linked' | 'unlinked' | 'claimed') {
  const label = PROVIDER_LABEL[provider];
  const settings = `${process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'}/panel/settings#sign-in`;
  const subject = kind === 'unlinked' ? `${label} sign-in removed from your RemoteGeeks account` : `You can now sign in to RemoteGeeks with ${label}`;
  const body =
    kind === 'unlinked' ? `<p>${label} sign-in was removed from your RemoteGeeks account. If this was you, there’s nothing to do.</p><p>If it wasn’t, reset your password now and contact us.</p>`
    : kind === 'claimed' ? `<p>You signed in with ${label}, which confirmed your email address. Your account was waiting for that confirmation, so its earlier password was cleared to keep it safe.</p><p>Sign in with ${label} from now on, or set a new password from the sign-in page (“Forgot password?”).</p>`
    : `<p>Your RemoteGeeks account is now connected to ${label}, so you can sign in with one click. If this was you, there’s nothing to do.</p><p>If it wasn’t, disconnect it in Account Settings, change your password and contact us.</p>`;
  await payload.sendEmail({ to, subject, html: layout(subject, body, { label: 'Account Settings', href: settings }) }).catch((err: unknown) => payload.logger.warn({ err }, 'social sign-in email failed'));
}
