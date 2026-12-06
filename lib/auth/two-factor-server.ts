import 'server-only';
import type { Payload } from 'payload';
import { decrypt, encrypt } from '@/lib/crypto';
import {
  canResendEmail, checkEmailCode, isLocked, newEmailCode, newRecoveryCodes, newTotpSecret, recordFailure, recordSuccess,
  SETUP_TTL_MS, useRecoveryCode, verifyTotp,
  type CodePurpose, type TwoFactorMethod, type TwoFactorState,
} from './two-factor';
import { recoveryUsedEmail, twoFactorCodeEmail } from './two-factor-emails';

/**
 * Two-step sign-in, database side. State lives on the customer (twoFactorMethod + hidden twoFactor JSON) and is
 * written with payload.db directly: no hooks, no validation, nothing copied into logs. Every read-change-write runs
 * under a per-customer lock so two requests can't use the same code at once (one server instance).
 */

export const serverSecret = () => {
  const s = process.env.PAYLOAD_SECRET;
  if (!s) throw new Error('PAYLOAD_SECRET is not set');
  return s;
};

type Raw = { id: number; email: string; name?: string; twoFactorMethod?: TwoFactorMethod | null; twoFactor?: TwoFactorState | null; sessions?: { id: string; createdAt?: string | Date; expiresAt: string | Date }[] };

export type TwoFactorAccount = { id: number; email: string; name?: string; method: TwoFactorMethod; state: TwoFactorState };

export async function loadTwoFactor(payload: Payload, customerId: number): Promise<TwoFactorAccount | null> {
  const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as Raw | null;
  if (!raw) return null;
  return { id: raw.id, email: raw.email, name: raw.name, method: raw.twoFactorMethod ?? 'off', state: (raw.twoFactor && typeof raw.twoFactor === 'object' ? raw.twoFactor : {}) as TwoFactorState };
}

async function save(payload: Payload, id: number, data: { method?: TwoFactorMethod; state: TwoFactorState | null }) {
  await payload.db.updateOne({
    collection: 'customers',
    id,
    data: { ...(data.method ? { twoFactorMethod: data.method } : {}), twoFactor: data.state },
    returning: false,
  });
}

const g = globalThis as { __rg2faLocks?: Map<number, Promise<unknown>> };
const locks: Map<number, Promise<unknown>> = (g.__rg2faLocks ??= new Map());
/** Runs fn after any earlier call for the same customer has finished. */
export function withCustomerLock<T>(id: number, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  locks.set(id, tail);
  void tail.then(() => { if (locks.get(id) === tail) locks.delete(id); });
  return run;
}

/* ---------------- email codes ---------------- */

/** Emails a fresh code (replacing any earlier one). 'wait' if one was sent in the last 30 seconds. */
export function sendEmailCode(payload: Payload, customerId: number, purpose: CodePurpose): Promise<'sent' | 'wait' | 'locked'> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct) return 'locked';
    if (isLocked(acct.state)) return 'locked';
    if (!canResendEmail(acct.state) && acct.state.emailCode?.purpose === purpose) return 'wait';
    const { code, stored } = newEmailCode(serverSecret(), purpose);
    await save(payload, customerId, { state: { ...acct.state, emailCode: stored } });
    const mail = twoFactorCodeEmail(code, purpose);
    await payload.sendEmail({ to: acct.email, subject: mail.subject, html: mail.html });
    return 'sent';
  });
}

/* ---------------- checking a code ---------------- */

export type CodeKind = 'app' | 'email' | 'recovery';
export type CheckResult = 'ok' | 'wrong' | 'locked' | 'expired';

/**
 * Checks a code against the account's current method (app or email) or its recovery codes, and records the outcome:
 * accepted codes can't be used again; wrong ones count toward the 15-minute lock.
 */
export function checkSecondFactor(payload: Payload, customerId: number, kind: CodeKind, code: string, purpose: CodePurpose): Promise<{ result: CheckResult; recoveryLeft?: number }> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct || acct.method === 'off') return { result: 'wrong' as const };
    let state = acct.state;
    if (isLocked(state)) return { result: 'locked' as const };

    let ok = false;
    let expired = false;
    if (kind === 'app' && acct.method === 'app' && state.secret) {
      const step = verifyTotp(decrypt(state.secret), code, state.lastStep);
      if (step !== null) { ok = true; state = { ...state, lastStep: step }; }
    } else if (kind === 'email' && acct.method === 'email') {
      const r = checkEmailCode(serverSecret(), state, purpose, code);
      state = r.state;
      ok = r.result === 'ok';
      expired = r.result === 'expired' || r.result === 'none';
    } else if (kind === 'recovery') {
      const next = useRecoveryCode(serverSecret(), state, code);
      if (next) { ok = true; state = next; }
    }

    if (ok) {
      state = recordSuccess(state);
      await save(payload, customerId, { state });
      if (kind === 'recovery') {
        const left = state.recovery?.length ?? 0;
        const mail = recoveryUsedEmail(left);
        await payload.sendEmail({ to: acct.email, subject: mail.subject, html: mail.html }).catch((err: unknown) => payload.logger.warn({ err }, 'recovery-used email failed'));
        return { result: 'ok' as const, recoveryLeft: left };
      }
      return { result: 'ok' as const };
    }
    state = recordFailure(state);
    await save(payload, customerId, { state });
    if (isLocked(state)) return { result: 'locked' as const };
    return { result: expired ? ('expired' as const) : ('wrong' as const) };
  });
}

/* ---------------- turning it on and off ---------------- */

/** Starts authenticator-app setup: a new secret, kept (encrypted) as pending until a code from the app confirms it. */
export function beginAppSetup(payload: Payload, customerId: number): Promise<{ secret: string; email: string } | null> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct || acct.method !== 'off') return null;
    const secret = newTotpSecret();
    await save(payload, customerId, { state: { ...acct.state, pendingSecret: encrypt(secret), pendingExpiresAt: Date.now() + SETUP_TTL_MS } });
    return { secret, email: acct.email };
  });
}

export type EnableResult = { result: 'ok'; recoveryCodes: string[] } | { result: 'wrong' | 'locked' | 'expired' };

/** Finishes app setup with a code from the app; turns the method on and returns new recovery codes (shown once). */
export function confirmAppSetup(payload: Payload, customerId: number, code: string): Promise<EnableResult> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct || acct.method !== 'off') return { result: 'expired' as const };
    const state = acct.state;
    if (isLocked(state)) return { result: 'locked' as const };
    if (!state.pendingSecret || !state.pendingExpiresAt || state.pendingExpiresAt < Date.now()) return { result: 'expired' as const };
    const secret = decrypt(state.pendingSecret);
    const step = verifyTotp(secret, code, null);
    if (step === null) {
      const failed = recordFailure(state);
      await save(payload, customerId, { state: failed });
      return { result: isLocked(failed) ? ('locked' as const) : ('wrong' as const) };
    }
    const { codes, hashes } = newRecoveryCodes(serverSecret());
    await save(payload, customerId, {
      method: 'app',
      state: { secret: state.pendingSecret, lastStep: step, recovery: hashes, failures: 0, lockedUntil: null, emailCode: null, enabledAt: new Date().toISOString() },
    });
    return { result: 'ok' as const, recoveryCodes: codes };
  });
}

/** Finishes email-code setup with the code we emailed; turns the method on and returns new recovery codes. */
export function confirmEmailSetup(payload: Payload, customerId: number, code: string): Promise<EnableResult> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct || acct.method !== 'off') return { result: 'expired' as const };
    if (isLocked(acct.state)) return { result: 'locked' as const };
    const r = checkEmailCode(serverSecret(), acct.state, 'setup', code);
    if (r.result !== 'ok') {
      const failed = recordFailure(r.state);
      await save(payload, customerId, { state: failed });
      return { result: isLocked(failed) ? ('locked' as const) : r.result === 'wrong' ? ('wrong' as const) : ('expired' as const) };
    }
    const { codes, hashes } = newRecoveryCodes(serverSecret());
    await save(payload, customerId, {
      method: 'email',
      state: { recovery: hashes, failures: 0, lockedUntil: null, emailCode: null, enabledAt: new Date().toISOString() },
    });
    return { result: 'ok' as const, recoveryCodes: codes };
  });
}

/** New recovery codes (the old ones stop working). Call only after checkSecondFactor(…, 'manage') said ok. */
export function replaceRecoveryCodes(payload: Payload, customerId: number): Promise<string[] | null> {
  return withCustomerLock(customerId, async () => {
    const acct = await loadTwoFactor(payload, customerId);
    if (!acct || acct.method === 'off') return null;
    const { codes, hashes } = newRecoveryCodes(serverSecret());
    await save(payload, customerId, { state: { ...acct.state, recovery: hashes } });
    return codes;
  });
}

/** Turns two-step sign-in off and forgets every secret. Call only after a code checked out. */
export function turnOff(payload: Payload, customerId: number) {
  return withCustomerLock(customerId, () => save(payload, customerId, { method: 'off', state: null }));
}

/** Signs out every other browser (used when two-step sign-in is turned on, so nobody already signed in stays in). */
export async function keepOnlySession(payload: Payload, customerId: number, sid: string | undefined) {
  if (!sid) return;
  const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as Raw | null;
  if (!raw?.sessions) return;
  await payload.db.updateOne({ collection: 'customers', id: customerId, data: { sessions: raw.sessions.filter((x) => x.id === sid) }, returning: false });
}

/** Removes the session a token belongs to (a token we issued but won't hand out). */
export async function revokeTokenSession(payload: Payload, customerId: number, token: string | undefined) {
  try {
    const sid = token ? (JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sid?: string }).sid : undefined;
    if (!sid) return;
    const raw = (await payload.db.findOne({ collection: 'customers', where: { id: { equals: customerId } } })) as Raw | null;
    if (!raw?.sessions) return;
    await payload.db.updateOne({ collection: 'customers', id: customerId, data: { sessions: raw.sessions.filter((x) => x.id !== sid) }, returning: false });
  } catch { /* nothing to revoke */ }
}
