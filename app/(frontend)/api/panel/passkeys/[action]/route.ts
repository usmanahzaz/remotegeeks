import { cookies } from 'next/headers';
import { LockedAuth } from 'payload';
import { audit } from '@/cms/audit';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { isSafeNext } from '@/lib/panel/next';
import { currentOrigin } from '@/lib/panel/url';
import {
  clearResume, clearTwoFactorPending, getCustomer, getPayloadClient, isFreshSession, requestMeta, startCustomerSession, twoFactorPendingCustomer,
} from '@/lib/panel/session';
import { canRemove } from '@/lib/auth/social';
import { signInMethods } from '@/lib/auth/social-server';
import { finishAuthentication, finishRegistration, removePasskey, rpFor, startAuthentication, startRegistration, CHALLENGE_TTL_MS } from '@/lib/auth/passkeys';
import { revokeTokenSession } from '@/lib/auth/two-factor-server';
import { passkeyAddedEmail } from '@/lib/auth/two-factor-emails';

export const dynamic = 'force-dynamic';

/**
 * Passkeys for the portal (lib/auth/passkeys.ts), called by components/panel/Passkeys.tsx:
 *   POST register-options  { password? }       signed in; the password is asked again before a passkey is added, unless
 *                                              this browser signed in within the last 15 minutes (then it was just checked)
 *   POST register          { response }        signed in
 *   POST login-options     { secondStep? }     signed out (or after the password, for the second step)
 *   POST login             { response, next?, secondStep? }
 *   POST remove            { id }              signed in
 * Only requests from our own pages are accepted (Origin must be this site), so other sites can't drive them.
 */
const COOKIE = 'rg-passkey';
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (error: string, status = 400) => json({ error }, status);

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const here = await currentOrigin();
  const origin = req.headers.get('origin');
  const rp = origin === here ? rpFor(origin) : null;
  if (!rp) return fail('Please use this from the RemoteGeeks site.', 403);
  if (!(await allowed('passkey'))) return fail(TOO_MANY, 429);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const jar = await cookies();
  const payload = await getPayloadClient();
  const meta = await requestMeta();
  const setChallenge = (id: string) => jar.set(COOKIE, id, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/panel/passkeys', maxAge: CHALLENGE_TTL_MS / 1000 });
  const challengeId = () => { const v = jar.get(COOKIE)?.value; jar.delete({ name: COOKIE, path: '/api/panel/passkeys' }); return v; };

  /* ---------- signed in: add and remove ---------- */
  if (action === 'register-options' || action === 'register' || action === 'remove') {
    const customer = await getCustomer();
    if (!customer) return fail('Please sign in again.', 401);

    if (action === 'register-options') {
      const password = typeof body.password === 'string' ? body.password : '';
      if (!password && !(await isFreshSession(payload, customer as typeof customer & { _sid?: string }))) {
        // Customers who signed up with Google etc. have no password to type: they confirm with that provider instead
        const methods = await signInMethods(payload, customer.id);
        return json({ error: methods.password ? 'Enter your password.' : 'Please confirm it’s you first.', needs: methods.password ? 'password' : 'reauth' }, 400);
      }
      if (password && !(await allowed('login', customer.email))) return fail(TOO_MANY, 429);
      if (password) try {
        // Checks the password only (already signed in with both steps); the session Payload makes for it is dropped
        const r = await payload.login({ collection: 'customers', data: { email: customer.email, password }, context: { twoFactorDone: true } });
        await revokeTokenSession(payload, customer.id, r.token);
      } catch (err) {
        if (err instanceof LockedAuth) return fail('Too many attempts. Your account is locked for 15 minutes.', 429);
        return fail('That isn’t your password.');
      }
      const r = await startRegistration(payload, customer, rp);
      if ('error' in r) return fail(r.error);
      setChallenge(r.challengeId);
      return json({ options: r.options });
    }

    if (action === 'register') {
      const r = await finishRegistration(payload, customer.id, challengeId(), body.response as never, req.headers.get('user-agent'));
      if ('error' in r) return fail(r.error);
      await audit(payload, { action: 'auth.passkey_added', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'passkeys', entityId: String(r.passkey.id), ...meta, meta: { name: r.passkey.name } });
      const mail = passkeyAddedEmail(r.passkey.name);
      await payload.sendEmail({ to: customer.email, subject: mail.subject, html: mail.html }).catch((err: unknown) => payload.logger.warn({ err }, 'passkey-added email failed'));
      return json({ ok: true, name: r.passkey.name });
    }

    const id = Number(body.id);
    if (!Number.isInteger(id)) return fail('Unknown passkey.');
    if (!canRemove(await signInMethods(payload, customer.id), { passkey: true })) return fail('This passkey is your only way to sign in. Set a password or connect Google, GitHub or LinkedIn first.');
    const removed = await removePasskey(payload, customer.id, id);
    if (!removed) return fail('Unknown passkey.');
    await audit(payload, { action: 'auth.passkey_removed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'passkeys', entityId: String(id), ...meta, meta: { name: removed.name } });
    return json({ ok: true });
  }

  /* ---------- signing in ---------- */
  if (action === 'login-options') {
    const pendingId = body.secondStep ? await twoFactorPendingCustomer() : undefined;
    if (body.secondStep && !pendingId) return fail('Your sign-in timed out. Please sign in again.', 401);
    const r = await startAuthentication(payload, rp, pendingId ?? undefined);
    if ('error' in r) return fail(r.error);
    setChallenge(r.challengeId);
    return json({ options: r.options });
  }

  if (action === 'login') {
    const secondStep = !!body.secondStep;
    const pendingId = secondStep ? await twoFactorPendingCustomer() : null;
    if (secondStep && !pendingId) return fail('Your sign-in timed out. Please sign in again.', 401);
    const r = await finishAuthentication(payload, challengeId(), body.response as never, secondStep ? 'second-step' : 'login');
    if ('error' in r) {
      await audit(payload, { action: 'auth.passkey_failed', actorType: 'anonymous', entity: 'customers', ...meta, meta: { reason: r.error } });
      return fail(r.error);
    }
    if (secondStep && r.customerId !== pendingId) return fail('That passkey didn’t work. Try again, or sign in with your password.');
    if (!(await startCustomerSession(payload, r.customerId, { twoFactorPassed: true }))) return fail('We couldn’t sign you in. Your account may be locked for a few minutes, or your email isn’t confirmed yet.');
    await clearTwoFactorPending();
    await clearResume();
    const user = await payload.update({ collection: 'customers', id: r.customerId, data: { lastLoginAt: new Date().toISOString() }, overrideAccess: true, context: { skipAudit: true } });
    await audit(payload, { action: 'auth.login', actorType: 'customer', actorId: String(r.customerId), actorEmail: user.email, entity: 'customers', entityId: String(r.customerId), ...meta, meta: { via: secondStep ? 'password + passkey' : 'passkey', passkey: r.passkeyId } });
    return json({ ok: true, next: isSafeNext(body.next) ? body.next : '/panel' });
  }

  return fail('Not found.', 404);
}
