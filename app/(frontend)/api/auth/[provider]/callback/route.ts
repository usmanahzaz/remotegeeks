import { cookies } from 'next/headers';
import type { Payload } from 'payload';
import { audit } from '@/cms/audit';
import { allowed } from '@/lib/rate-limit';
import { isSafeNext } from '@/lib/panel/next';
import { currentOrigin } from '@/lib/panel/url';
import {
  clearResume, getCustomer, getPayloadClient, requestMeta, setTwoFactorPending, startCustomerSession, SESSION_COOKIE,
} from '@/lib/panel/session';
import { revokeTokenSession, sendEmailCode } from '@/lib/auth/two-factor-server';
import {
  callbackUrl, decide, exchangeCode, fetchProfile, isProvider, openState, PROVIDER_LABEL, providerConfig, sameState, stateCookie,
  type OAuthState, type Provider,
} from '@/lib/auth/social';
import { claimUnverified, createSocialAccount, findByEmail, findBySubject, linkIdentity, sendLinkEmail } from '@/lib/auth/social-server';

export const dynamic = 'force-dynamic';

/**
 * Where Google, GitHub and LinkedIn send the customer back (lib/auth/social.ts). Registered at each provider once per
 * address (remotegeeks.com, portal.remotegeeks.com, and the staging address), so the flow cookie set by
 * /api/auth/<provider>/start on this address is here, and the customer stays on the address they started on.
 *
 * Two-step sign-in: Google & co. stand in for the password only. An account with two-step sign-in on still gets the
 * code screen (or its passkey) before it is signed in, exactly as after a password: it's a setting the customer chose,
 * and a provider account can be weaker than it (no 2FA there, or a shared Google login).
 */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(req.url);
  const here = await currentOrigin();
  if (!isProvider(provider)) return new Response('Not found', { status: 404 });

  const jar = await cookies();
  const st = openState(process.env.PAYLOAD_SECRET ?? '', jar.get(stateCookie(provider))?.value);
  jar.set(stateCookie(provider), '', { path: '/api/auth', maxAge: 0 }); // one use only

  const go = (path: string) => Response.redirect(`${here}${path}`, 303);
  const fail = (code: string, s: OAuthState | null = st) => {
    const from = s?.from ?? 'login';
    const q = new URLSearchParams({ 'social-error': code, provider });
    if (from !== 'settings' && s?.next && s.next !== '/panel') q.set('next', s.next);
    return go(`/panel/${from}?${q}${from === 'settings' ? '#sign-in' : ''}`);
  };

  // Our cookie, for this provider and this address, and the `state` the provider sent back must match it
  if (!st || st.p !== provider || st.origin !== here || !sameState(url.searchParams.get('state'), st.state)) return fail('expired', null);
  if (url.searchParams.get('error')) return fail('cancelled'); // e.g. "Cancel" on the consent screen
  const code = url.searchParams.get('code');
  if (!code) return fail('failed');
  const cfg = providerConfig(provider);
  if (!cfg) return fail('unavailable');
  if (!(await allowed('social'))) return fail('busy');

  const payload = await getPayloadClient();
  const meta = await requestMeta();
  let profile;
  try {
    const tokens = await exchangeCode(cfg, code, callbackUrl(here, provider), st.verifier);
    profile = await fetchProfile(cfg, tokens, st.nonce);
  } catch (err) {
    payload.logger.warn({ err: err instanceof Error ? err.message : err, provider }, 'social sign-in failed');
    await audit(payload, { action: 'auth.social_failed', actorType: 'anonymous', entity: 'customers', ...meta, meta: { provider, reason: err instanceof Error ? err.message : 'error' } });
    return fail('failed');
  }

  // Connecting or re-confirming from Settings: must still be the customer who pressed the button
  let current: { id: number; email: string } | null = null;
  if (st.mode !== 'signin') {
    const c = await getCustomer();
    if (!c || c.id !== st.cid) return fail('signed-out');
    current = { id: c.id, email: c.email };
  }

  const bySubject = await findBySubject(payload, provider, profile.subject);
  const byEmail = st.mode === 'signin' && !bySubject && profile.emailVerified ? await findByEmail(payload, profile.email) : null;
  const d = decide(st.mode, profile, provider, bySubject, byEmail, current?.id);
  const auditBase = { entity: 'customers', ...meta };

  try {
    switch (d.kind) {
      case 'refuse':
        await audit(payload, { action: 'auth.social_refused', actorType: current ? 'customer' : 'anonymous', actorId: current ? String(current.id) : undefined, actorEmail: current?.email ?? profile.email, ...auditBase, meta: { provider, reason: d.reason, mode: st.mode } });
        return fail(d.reason);

      case 'link':
      case 'already-linked':
        if (d.kind === 'link') {
          await linkIdentity(payload, d.customerId, provider, profile);
          await audit(payload, { action: 'auth.social_linked', actorType: 'customer', actorId: String(d.customerId), actorEmail: current!.email, entityId: String(d.customerId), ...auditBase, meta: { provider, providerEmail: profile.email, via: 'settings' } });
          await sendLinkEmail(payload, current!.email, provider, 'linked');
        }
        return go(`/panel/settings?social=connected&provider=${provider}#sign-in`);

      case 'reauth': {
        // A fresh session for the same customer (they already passed any second step): Settings can now add a passkey
        const oldToken = jar.get(SESSION_COOKIE)?.value;
        if (!(await startCustomerSession(payload, d.customerId, { twoFactorPassed: true }))) return fail('failed');
        await revokeTokenSession(payload, d.customerId, oldToken);
        await audit(payload, { action: 'auth.social_reauth', actorType: 'customer', actorId: String(d.customerId), actorEmail: current!.email, entityId: String(d.customerId), ...auditBase, meta: { provider } });
        return go(`/panel/settings?social=confirmed&provider=${provider}#${st.next.endsWith('#password') ? 'password' : 'passkeys'}`);
      }

      case 'link-signin':
        if (d.unverified) await claimUnverified(payload, d.customerId);
        await linkIdentity(payload, d.customerId, provider, profile);
        await audit(payload, { action: 'auth.social_linked', actorType: 'customer', actorId: String(d.customerId), actorEmail: profile.email, entityId: String(d.customerId), ...auditBase, meta: { provider, via: 'sign-in (same verified email)', claimedUnconfirmedAccount: d.unverified || undefined } });
        await sendLinkEmail(payload, profile.email!, provider, d.unverified ? 'claimed' : 'linked');
        return signIn(payload, d.customerId, provider, st, false, go, fail);

      case 'signin':
        return signIn(payload, d.customerId, provider, st, false, go, fail);

      case 'create': {
        const id = await createSocialAccount(payload, provider, profile, meta);
        // Ad conversion "sign-up", as /api/panel/verify sets it after an email confirmation (the provider has already
        // confirmed this address): picked up once by the page tags, and only if the visitor allowed them
        const host = new URL(here).hostname;
        jar.set('rg-conv', `sign_up:c${id}`, { path: '/', maxAge: 3600, sameSite: 'lax', secure: here.startsWith('https:'), httpOnly: false, ...(/(^|\.)remotegeeks\.com$/.test(host) ? { domain: '.remotegeeks.com' } : {}) });
        return signIn(payload, id, provider, st, true, go, fail);
      }
    }
  } catch (err) {
    payload.logger.error({ err, provider }, 'social sign-in: account step failed');
    return fail('failed');
  }
}

/** Signs the customer in, or hands over to the two-step code screen when they have it on. */
async function signIn(payload: Payload, customerId: number, provider: Provider, st: OAuthState, isNew: boolean, go: (p: string) => Response, fail: (c: string) => Response) {
  const meta = await requestMeta();
  const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as { email: string; twoFactorMethod?: string | null } | null;
  if (!raw) return fail('failed');
  const next = isSafeNext(st.next) ? st.next : '/panel';
  if (raw.twoFactorMethod && raw.twoFactorMethod !== 'off') {
    await setTwoFactorPending(customerId);
    if (raw.twoFactorMethod === 'email') await sendEmailCode(payload, customerId, 'signin').catch((e: unknown) => payload.logger.error({ err: e }, 'two-step email code failed'));
    await audit(payload, { action: 'auth.social_ok_two_step', actorType: 'anonymous', actorEmail: raw.email, entity: 'customers', entityId: String(customerId), ...meta, meta: { provider } });
    return go(next !== '/panel' ? `/panel/two-step?next=${encodeURIComponent(next)}` : '/panel/two-step');
  }
  if (!(await startCustomerSession(payload, customerId))) return fail('failed');
  await payload.update({ collection: 'customers', id: customerId, data: { lastLoginAt: new Date().toISOString() }, overrideAccess: true, context: { skipAudit: true } });
  await audit(payload, { action: 'auth.login', actorType: 'customer', actorId: String(customerId), actorEmail: raw.email, entity: 'customers', entityId: String(customerId), ...meta, meta: { via: PROVIDER_LABEL[provider], newAccount: isNew || undefined } });
  await clearResume();
  return go(isNew && next === '/panel' ? '/panel?welcome=new' : next);
}
