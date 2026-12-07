'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { audit } from '@/cms/audit';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { canRemove, isProvider, PROVIDER_LABEL } from '@/lib/auth/social';
import { sendLinkEmail, signInMethods, unlinkIdentity } from '@/lib/auth/social-server';
import { layout } from '@/cms/emails';
import { getCustomer, getPayloadClient, isFreshSession, requestMeta, setSessionCookie } from './session';

/** Settings → Sign-in methods. Connecting a provider is a form POST to /api/auth/<provider>/start (mode=link). */
export type MethodsState = { ok?: boolean; message?: string; error?: string };

async function signedIn() {
  const customer = await getCustomer();
  if (!customer) redirect('/panel/login?next=%2Fpanel%2Fsettings');
  return customer;
}

/** Disconnects Google, GitHub or LinkedIn, unless it is the last way to sign in. */
export async function disconnectProvider(_: MethodsState, fd: FormData): Promise<MethodsState> {
  const customer = await signedIn();
  const provider = String(fd.get('provider') ?? '');
  if (!isProvider(provider)) return { error: 'Unknown sign-in method.' };
  if (!(await allowed('social', String(customer.id)))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  if (!canRemove(await signInMethods(payload, customer.id), { provider })) {
    return { error: `${PROVIDER_LABEL[provider]} is your only way to sign in. Add a passkey or set a password first.` };
  }
  const removed = await unlinkIdentity(payload, customer.id, provider);
  if (!removed) return { error: `${PROVIDER_LABEL[provider]} isn’t connected.` };
  await audit(payload, { action: 'auth.social_unlinked', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()), meta: { provider, providerEmail: removed.email } });
  await sendLinkEmail(payload, customer.email, provider, 'unlinked');
  revalidatePath('/panel/settings');
  return { ok: true, message: `${PROVIDER_LABEL[provider]} disconnected.` };
}

/**
 * For accounts made with Google & co.: choose a first password, so email + password works too. No current password to
 * ask for, so (like adding a passkey) it needs a sign-in from the last 15 minutes; otherwise the page asks the customer
 * to confirm with their provider first. Done through Settings rather than a reset link, because a reset also removes
 * passkeys and connected providers.
 */
export async function setFirstPassword(_: MethodsState, fd: FormData): Promise<MethodsState & { needs?: 'reauth' }> {
  const customer = await signedIn();
  const password = String(fd.get('password') ?? '');
  if (password.length < 10) return { error: 'Use at least 10 characters.' };
  if (password.length > 200) return { error: 'That password is too long.' };
  if (!(await allowed('reset', customer.email))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  const methods = await signInMethods(payload, customer.id);
  if (methods.password) return { error: 'You already have a password. Change it in the Password section.' };
  if (!(await isFreshSession(payload, customer as typeof customer & { _sid?: string }))) return { error: 'Please confirm it’s you first.', needs: 'reauth' };
  await payload.update({ collection: 'customers', id: customer.id, data: { password }, overrideAccess: true, context: { passwordChange: true, skipAudit: true } });
  // Signing in with the new password checks it, gives this browser a fresh session and clears the "no password" mark
  const result = await payload.login({ collection: 'customers', data: { email: customer.email, password }, context: { twoFactorDone: true } });
  if (result.token) await setSessionCookie(result.token);
  await audit(payload, { action: 'auth.password_set', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()) });
  await payload.sendEmail({ to: customer.email, subject: 'You set a RemoteGeeks password', html: layout('Password set', '<p>You can now sign in to RemoteGeeks with your email and password as well. If this was you, there’s nothing to do.</p><p>If it wasn’t, reset your password now and contact us.</p>') }).catch((err: unknown) => payload.logger.warn({ err }, 'password-set email not sent'));
  revalidatePath('/panel/settings');
  return { ok: true, message: 'Password set. You can now also sign in with your email and password.' };
}
