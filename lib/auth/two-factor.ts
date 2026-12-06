import crypto from 'crypto';

/**
 * Two-step sign-in for customer accounts: the pure parts (no database, no Next.js), so they can be tested directly.
 *
 *  - Authenticator app: TOTP (RFC 6238, SHA-1, 6 digits, 30 seconds), as used by Google Authenticator, 1Password,
 *    Authy and Microsoft Authenticator. A code is accepted for one step either side of now (clock drift) and never twice:
 *    the step of the last accepted code is stored and older or equal steps are refused.
 *  - Email codes: 6 digits, valid for 10 minutes, 5 tries, single use. Only a keyed hash is stored.
 *  - Recovery codes: 10 one-time codes shown once; only keyed hashes are stored and a used one is removed.
 *  - Wrong codes: 5 in a row lock the second step for 15 minutes (on top of the per-IP limit).
 *
 * The app secret itself is encrypted at rest by the caller (lib/crypto.ts). Nothing here logs codes or secrets.
 */

export type TwoFactorMethod = 'off' | 'app' | 'email';
export type CodePurpose = 'signin' | 'setup' | 'manage';

export type EmailCode = { hash: string; purpose: CodePurpose; expiresAt: number; attempts: number; sentAt: number };

/** What's stored (hidden JSON field on the customer). The app secrets are encrypted strings. */
export type TwoFactorState = {
  secret?: string | null; // encrypted TOTP secret (base32) while the app method is on
  pendingSecret?: string | null; // encrypted TOTP secret during setup, until the first code confirms it
  pendingExpiresAt?: number | null;
  lastStep?: number | null; // TOTP step of the last accepted code (replay guard)
  recovery?: string[]; // keyed hashes of unused recovery codes
  emailCode?: EmailCode | null;
  failures?: number;
  lockedUntil?: number | null;
  enabledAt?: string | null;
};

export const TOTP_STEP_S = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1;
export const EMAIL_CODE_TTL_MS = 10 * 60_000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
export const EMAIL_CODE_RESEND_MS = 30_000;
export const SETUP_TTL_MS = 15 * 60_000;
export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60_000;
export const RECOVERY_COUNT = 10;
export const ISSUER = 'RemoteGeeks';

/* ---------------- base32 (RFC 4648, no padding) ---------------- */

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string) {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Invalid base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/* ---------------- TOTP ---------------- */

/** A new random app secret (160 bits, base32). */
export const newTotpSecret = () => base32Encode(crypto.randomBytes(20));

export const totpStep = (now = Date.now()) => Math.floor(now / 1000 / TOTP_STEP_S);

/** The code for one time step (HOTP, RFC 4226). */
export function totpAt(secret: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

const eq = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Only the digits people typed ("123 456" → "123456"). */
export const cleanCode = (code: string) => String(code ?? '').replace(/[\s-]/g, '');

/**
 * The step a code matches (now ±1 step), or null. Codes for `lastStep` or earlier are refused, so a code that was
 * already used (or an older one) can't be replayed.
 */
export function verifyTotp(secret: string, code: string, lastStep: number | null | undefined, now = Date.now()): number | null {
  const c = cleanCode(code);
  if (!/^\d{6}$/.test(c)) return null;
  const current = totpStep(now);
  let match: number | null = null;
  for (let d = -TOTP_WINDOW; d <= TOTP_WINDOW; d++) {
    const step = current + d;
    if (eq(totpAt(secret, step), c)) match = step; // check all steps: same time whatever matches
  }
  if (match === null) return null;
  if (lastStep != null && match <= lastStep) return null;
  return match;
}

/** The address an authenticator app reads from the QR code. */
export function otpauthUri(secret: string, account: string) {
  const label = encodeURIComponent(`${ISSUER}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_S}`;
}

/** The secret in groups of four, easier to type by hand. */
export const groupKey = (secret: string) => secret.replace(/(.{4})(?=.)/g, '$1 ');

/* ---------------- keyed hashes (email and recovery codes) ---------------- */

const hashKey = (secret: string) => crypto.createHash('sha256').update(`two-factor:${secret}`).digest();
export const codeHash = (serverSecret: string, kind: string, code: string) =>
  crypto.createHmac('sha256', hashKey(serverSecret)).update(`${kind}:${code}`).digest('base64url');

/* ---------------- email codes ---------------- */

export function newEmailCode(serverSecret: string, purpose: CodePurpose, now = Date.now()) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const stored: EmailCode = { hash: codeHash(serverSecret, `email:${purpose}`, code), purpose, expiresAt: now + EMAIL_CODE_TTL_MS, attempts: 0, sentAt: now };
  return { code, stored };
}

/** Whether a new email code can be sent yet (one every 30 seconds). */
export const canResendEmail = (state: TwoFactorState, now = Date.now()) => !state.emailCode || now - state.emailCode.sentAt >= EMAIL_CODE_RESEND_MS;

export type EmailCheck = 'ok' | 'wrong' | 'expired' | 'none';

/**
 * Checks an email code and returns the state to save: a correct code is removed (single use); a wrong one counts an
 * attempt and the code is dropped after the fifth.
 */
export function checkEmailCode(serverSecret: string, state: TwoFactorState, purpose: CodePurpose, code: string, now = Date.now()): { result: EmailCheck; state: TwoFactorState } {
  const ec = state.emailCode;
  if (!ec || ec.purpose !== purpose) return { result: 'none', state };
  if (now > ec.expiresAt || ec.attempts >= EMAIL_CODE_MAX_ATTEMPTS) return { result: 'expired', state: { ...state, emailCode: null } };
  const c = cleanCode(code);
  if (/^\d{6}$/.test(c) && eq(codeHash(serverSecret, `email:${purpose}`, c), ec.hash)) return { result: 'ok', state: { ...state, emailCode: null } };
  const attempts = ec.attempts + 1;
  return { result: 'wrong', state: { ...state, emailCode: attempts >= EMAIL_CODE_MAX_ATTEMPTS ? null : { ...ec, attempts } } };
}

/* ---------------- recovery codes ---------------- */

// No 0/o, 1/l/i: easy to read back from paper
const RC_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Recovery codes look like "k7mf-q2xt-9b": 10 characters (about 50 bits) each. */
export function newRecoveryCodes(serverSecret: string, count = RECOVERY_COUNT) {
  const codes: string[] = [];
  while (codes.length < count) {
    let raw = '';
    for (let i = 0; i < 10; i++) raw += RC_ALPHABET[crypto.randomInt(0, RC_ALPHABET.length)];
    const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
    if (!codes.includes(code)) codes.push(code);
  }
  return { codes, hashes: codes.map((c) => codeHash(serverSecret, 'recovery', normaliseRecovery(c))) };
}

export const normaliseRecovery = (code: string) => String(code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Uses a recovery code: returns the state without it, or null if it isn't one of the unused codes. */
export function useRecoveryCode(serverSecret: string, state: TwoFactorState, code: string): TwoFactorState | null {
  const n = normaliseRecovery(code);
  if (n.length !== 10) return null;
  const h = codeHash(serverSecret, 'recovery', n);
  const list = state.recovery ?? [];
  const i = list.findIndex((x) => eq(x, h));
  if (i < 0) return null;
  return { ...state, recovery: [...list.slice(0, i), ...list.slice(i + 1)] };
}

/* ---------------- wrong-code lockout ---------------- */

export const isLocked = (state: TwoFactorState, now = Date.now()) => !!state.lockedUntil && state.lockedUntil > now;

export function recordFailure(state: TwoFactorState, now = Date.now()): TwoFactorState {
  const failures = (state.failures ?? 0) + 1;
  return failures >= MAX_FAILURES ? { ...state, failures: 0, lockedUntil: now + LOCK_MS } : { ...state, failures };
}

export const recordSuccess = (state: TwoFactorState): TwoFactorState => ({ ...state, failures: 0, lockedUntil: null });

/* ---------------- the half-signed-in cookie ---------------- */

/**
 * After the right password, a customer with two-step sign-in gets this short-lived signed cookie instead of a session.
 * It only lets them reach the code screen for that one account; the session is created once the code checks out.
 */
export const PENDING_COOKIE = 'rg-2fa';
export const PENDING_TTL_MS = 10 * 60_000;

const pendingKey = (secret: string) => crypto.createHash('sha256').update(`two-factor-pending:${secret}`).digest();
const pendingSig = (secret: string, body: string) => crypto.createHmac('sha256', pendingKey(secret)).update(body).digest('base64url');

export function makePending(serverSecret: string, customerId: number, now = Date.now()) {
  const body = `${customerId}.${now + PENDING_TTL_MS}.${crypto.randomBytes(9).toString('base64url')}`;
  return `${body}.${pendingSig(serverSecret, body)}`;
}

/** The customer id the cookie was made for, or null (missing, tampered with, expired). */
export function readPending(serverSecret: string, value: string | undefined | null, now = Date.now()): number | null {
  if (!serverSecret || !value) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [id, exp, nonce, sig] = parts;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(exp)) return null;
  if (!eq(sig, pendingSig(serverSecret, `${id}.${exp}.${nonce}`))) return null;
  if (!(Number(exp) > now)) return null;
  return Number(id);
}

/** "sam@example.com" → "s••@example.com", for "we sent a code to …". */
export function maskEmail(email: string) {
  const [user, domain] = email.split('@');
  if (!domain) return email;
  return `${user.slice(0, 1)}${'•'.repeat(Math.max(2, Math.min(6, user.length - 1)))}@${domain}`;
}
