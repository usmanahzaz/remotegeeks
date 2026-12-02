import crypto from 'crypto';

/**
 * Proof that this browser is the one that created an account (set as a cookie at sign-up). When the confirmation
 * link is then opened in the same browser, the customer is signed in straight away and continues where they left off.
 * Opened anywhere else (another device, someone else's inbox) the link only confirms the email and asks to sign in:
 * a link alone never signs anyone in.
 */
export const SIGNUP_PROOF_COOKIE = 'rg-signup';
export const SIGNUP_PROOF_TTL_MS = 2 * 24 * 60 * 60 * 1000;

const key = (secret: string) => crypto.createHash('sha256').update(`signup-proof:${secret}`).digest();
const sign = (secret: string, body: string) => crypto.createHmac('sha256', key(secret)).update(body).digest('base64url');

export function makeSignupProof(secret: string, customerId: number, now = Date.now()) {
  const body = `${customerId}.${now + SIGNUP_PROOF_TTL_MS}`;
  return `${body}.${sign(secret, body)}`;
}

/** The customer id the proof was made for, or null (missing, tampered, expired). */
export function readSignupProof(secret: string, value: string | undefined | null, now = Date.now()): number | null {
  if (!secret || !value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  const expected = sign(secret, `${id}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!(Number(exp) > now) || !/^\d+$/.test(id)) return null;
  return Number(id);
}
