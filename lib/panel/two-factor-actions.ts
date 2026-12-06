'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import QRCode from 'qrcode';
import { audit } from '@/cms/audit';
import { allowed, clientIp, hit, TOO_MANY } from '@/lib/rate-limit';
import { groupKey, otpauthUri } from '@/lib/auth/two-factor';
import {
  beginAppSetup, checkSecondFactor, confirmAppSetup, confirmEmailSetup, keepOnlySession, loadTwoFactor, replaceRecoveryCodes,
  sendEmailCode, turnOff, type CodeKind,
} from '@/lib/auth/two-factor-server';
import { twoFactorOffEmail, twoFactorOnEmail } from '@/lib/auth/two-factor-emails';
import { isSafeNext } from './next';
import { clearResume, clearTwoFactorPending, getCustomer, getPayloadClient, requestMeta, startCustomerSession, twoFactorPendingCustomer } from './session';

/**
 * Two-step sign-in: the code screen after the password (/panel/two-step) and the Security section of Account Settings.
 * Every change to the settings needs a current code; every check is rate-limited (per IP here, per account in the
 * database: 5 wrong codes lock the second step for 15 minutes).
 */
export type TwoFactorFormState = {
  ok?: boolean;
  message?: string;
  error?: string;
  recoveryCodes?: string[];
  step?: 'codes' | 'done';
};

const WRONG = 'That code isn’t right. Check it and try again.';
const LOCKED = 'Too many wrong codes. Wait 15 minutes, then try again.';
const EXPIRED = 'That code has expired or was already used. Send a new one.';
const kindOf = (v: FormDataEntryValue | null): CodeKind => (v === 'email' ? 'email' : v === 'recovery' ? 'recovery' : 'app');
const code = (fd: FormData) => String(fd.get('code') ?? '').slice(0, 40);

/** Per-IP limit on code checks (on top of the per-account lock). */
async function underLimit(customerId: number) {
  const ip = await clientIp();
  return hit('twofactor', ip) && hit('twofactor', `${ip}|${customerId}`);
}

/* ---------------- sign-in: the second step ---------------- */

export async function submitSignInCode(_: TwoFactorFormState, fd: FormData): Promise<TwoFactorFormState> {
  const id = await twoFactorPendingCustomer();
  if (!id) return { error: 'Your sign-in timed out. Please sign in again.', step: 'done' };
  if (!(await underLimit(id))) return { error: TOO_MANY };
  const kind = kindOf(fd.get('kind'));
  const next = isSafeNext(String(fd.get('next') ?? '')) ? String(fd.get('next')) : '/panel';

  const payload = await getPayloadClient();
  const meta = await requestMeta();
  const { result, recoveryLeft } = await checkSecondFactor(payload, id, kind, code(fd), 'signin');
  if (result !== 'ok') {
    const acct = await loadTwoFactor(payload, id);
    await audit(payload, { action: result === 'locked' ? 'auth.two_step_locked' : 'auth.two_step_failed', actorType: 'anonymous', actorEmail: acct?.email, entity: 'customers', entityId: String(id), ...meta, meta: { kind } });
    return { error: result === 'locked' ? LOCKED : result === 'expired' ? EXPIRED : WRONG };
  }
  if (!(await startCustomerSession(payload, id, { twoFactorPassed: true }))) {
    await clearTwoFactorPending();
    return { error: 'We couldn’t sign you in. Your account may be locked for a few minutes. Please sign in again.', step: 'done' };
  }
  await clearTwoFactorPending();
  const acct = await loadTwoFactor(payload, id);
  await payload.update({ collection: 'customers', id, data: { lastLoginAt: new Date().toISOString() }, overrideAccess: true, context: { skipAudit: true } });
  await audit(payload, { action: 'auth.login', actorType: 'customer', actorId: String(id), actorEmail: acct?.email, entity: 'customers', entityId: String(id), ...meta, meta: { twoStep: kind, ...(kind === 'recovery' ? { recoveryLeft } : {}) } });
  await clearResume();
  // Used a recovery code (and not on the way somewhere): show how many are left on the Security settings
  redirect(kind === 'recovery' && next === '/panel' ? '/panel/settings?recovery-used=1#security' : next);
}

export async function resendSignInCode(_: TwoFactorFormState): Promise<TwoFactorFormState> {
  const id = await twoFactorPendingCustomer();
  if (!id) return { error: 'Your sign-in timed out. Please sign in again.', step: 'done' };
  if (!(await allowed('twofactormail', String(id)))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  const acct = await loadTwoFactor(payload, id);
  if (acct?.method !== 'email') return { error: 'Use the code from your authenticator app.' };
  const r = await sendEmailCode(payload, id, 'signin');
  if (r === 'locked') return { error: LOCKED };
  if (r === 'wait') return { message: 'We just sent a code. Give it a minute, and check your spam folder.' };
  return { ok: true, message: 'New code sent. Earlier codes no longer work.' };
}

/* ---------------- settings ---------------- */

async function signedIn() {
  const customer = await getCustomer();
  if (!customer) redirect('/panel/login?next=%2Fpanel%2Fsettings');
  return customer as typeof customer & { _sid?: string };
}

export type AppSetup = { error?: string; qr?: string; key?: string };

/** Step 1 of the app setup: a new secret as a QR code and as a key to type in. */
export async function startAppSetup(): Promise<AppSetup> {
  const customer = await signedIn();
  if (!(await allowed('twofactorsetup', String(customer.id)))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  const r = await beginAppSetup(payload, customer.id);
  if (!r) return { error: 'Two-step sign-in is already on.' };
  const qr = await QRCode.toString(otpauthUri(r.secret, r.email), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#141413', light: '#ffffff' } });
  return { qr: `data:image/svg+xml;base64,${Buffer.from(qr).toString('base64')}`, key: groupKey(r.secret) };
}

/** Step 1 of the email setup: send a code to the account's address. */
export async function startEmailSetup(): Promise<TwoFactorFormState> {
  const customer = await signedIn();
  if (!(await allowed('twofactormail', String(customer.id)))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  const acct = await loadTwoFactor(payload, customer.id);
  if (acct?.method !== 'off') return { error: 'Two-step sign-in is already on.' };
  const r = await sendEmailCode(payload, customer.id, 'setup');
  if (r === 'locked') return { error: LOCKED };
  return { ok: true, message: r === 'wait' ? 'We just sent a code. Check your inbox and spam folder.' : `We sent a 6-digit code to ${customer.email}.` };
}

async function afterEnable(customer: Awaited<ReturnType<typeof signedIn>>, method: 'app' | 'email') {
  const payload = await getPayloadClient();
  await keepOnlySession(payload, customer.id, customer._sid); // anyone else signed in is signed out
  await audit(payload, { action: 'auth.two_step_on', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()), meta: { method } });
  const mail = twoFactorOnEmail(method);
  await payload.sendEmail({ to: customer.email, subject: mail.subject, html: mail.html }).catch((err: unknown) => payload.logger.warn({ err }, 'two-step on email failed'));
}

/** Step 2: confirm with a code from the app (or the email), turn it on, show the recovery codes once. */
export async function confirmTwoFactorSetup(_: TwoFactorFormState, fd: FormData): Promise<TwoFactorFormState> {
  const customer = await signedIn();
  if (!(await underLimit(customer.id))) return { error: TOO_MANY };
  const method = fd.get('method') === 'email' ? 'email' : 'app';
  const payload = await getPayloadClient();
  const r = method === 'app' ? await confirmAppSetup(payload, customer.id, code(fd)) : await confirmEmailSetup(payload, customer.id, code(fd));
  if (r.result !== 'ok') return { error: r.result === 'locked' ? LOCKED : r.result === 'expired' ? (method === 'app' ? 'Setup timed out. Start again.' : EXPIRED) : WRONG };
  await afterEnable(customer, method);
  return { ok: true, step: 'codes', recoveryCodes: r.recoveryCodes };
}

/** Emails a code for confirming a change (email method only). */
export async function sendManageCode(_: TwoFactorFormState): Promise<TwoFactorFormState> {
  const customer = await signedIn();
  if (!(await allowed('twofactormail', String(customer.id)))) return { error: TOO_MANY };
  const payload = await getPayloadClient();
  const r = await sendEmailCode(payload, customer.id, 'manage');
  if (r === 'locked') return { error: LOCKED };
  return { ok: true, message: r === 'wait' ? 'We just sent a code. Check your inbox and spam folder.' : `We sent a 6-digit code to ${customer.email}.` };
}

async function checkManageCode(customerId: number, fd: FormData): Promise<string | undefined> {
  if (!(await underLimit(customerId))) return TOO_MANY;
  const payload = await getPayloadClient();
  const { result } = await checkSecondFactor(payload, customerId, kindOf(fd.get('kind')), code(fd), 'manage');
  if (result === 'ok') return undefined;
  return result === 'locked' ? LOCKED : result === 'expired' ? EXPIRED : WRONG;
}

export async function regenerateRecoveryCodes(_: TwoFactorFormState, fd: FormData): Promise<TwoFactorFormState> {
  const customer = await signedIn();
  const problem = await checkManageCode(customer.id, fd);
  if (problem) return { error: problem };
  const payload = await getPayloadClient();
  const codes = await replaceRecoveryCodes(payload, customer.id);
  if (!codes) return { error: 'Two-step sign-in is off.' };
  await audit(payload, { action: 'auth.recovery_codes_replaced', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()) });
  return { ok: true, step: 'codes', recoveryCodes: codes };
}

export async function turnOffTwoFactor(_: TwoFactorFormState, fd: FormData): Promise<TwoFactorFormState> {
  const customer = await signedIn();
  const problem = await checkManageCode(customer.id, fd);
  if (problem) return { error: problem };
  const payload = await getPayloadClient();
  await turnOff(payload, customer.id);
  await audit(payload, { action: 'auth.two_step_off', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'customers', entityId: String(customer.id), ...(await requestMeta()) });
  const mail = twoFactorOffEmail();
  await payload.sendEmail({ to: customer.email, subject: mail.subject, html: mail.html }).catch((err: unknown) => payload.logger.warn({ err }, 'two-step off email failed'));
  revalidatePath('/panel/settings');
  return { ok: true, step: 'done', message: 'Two-step sign-in is off.' };
}
