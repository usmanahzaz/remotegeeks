import 'server-only';
import crypto from 'crypto';
import type { Payload } from 'payload';
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { isOwnOrigin } from '@/lib/panel/next';

/**
 * Passkeys (WebAuthn): sign in with a fingerprint, face or screen lock. A passkey with user verification is itself two
 * factors (the device, plus the fingerprint/face/PIN that unlocks it), so it signs in without a password or code, and it
 * also works as the second step after a password.
 *
 *  - Challenges are random, kept on this server for 5 minutes and usable once (one Railway instance, like the rate limits).
 *  - The relying party is the site's own domain (remotegeeks.com, so passkeys work on www., portal. and the main site);
 *    on any other own address (staging, local, portal.localhost) it is that host. Requests from other origins are refused.
 *  - User verification is required. Signature counters that go backwards are refused (a copied authenticator).
 */

export const RP_NAME = 'RemoteGeeks';
export const CHALLENGE_TTL_MS = 5 * 60_000;
export const MAX_PASSKEYS = 10;

export type Rp = { rpID: string; origin: string };

/** The relying party for a request from `origin`, or null when the origin isn't one of ours. */
export function rpFor(origin: string | null | undefined, siteUrl = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000'): Rp | null {
  if (!origin || !isOwnOrigin(origin, siteUrl)) return null;
  const host = new URL(origin).hostname;
  const base = new URL(siteUrl).hostname.replace(/^www\./, '');
  // Browsers don't accept "localhost" for portal.localhost, so local addresses use their own host
  return { rpID: base !== 'localhost' && (host === base || host.endsWith(`.${base}`)) ? base : host, origin };
}

/* ---------------- one-time challenges ---------------- */

export type Purpose = 'register' | 'login' | 'second-step';
type Pending = { challenge: string; purpose: Purpose; customerId?: number; rp: Rp; expiresAt: number };
const g = globalThis as { __rgPasskeyChallenges?: Map<string, Pending> };
const challenges: Map<string, Pending> = (g.__rgPasskeyChallenges ??= new Map());

function putChallenge(p: Omit<Pending, 'expiresAt'>, now = Date.now()) {
  for (const [k, v] of challenges) if (v.expiresAt < now) challenges.delete(k);
  const id = crypto.randomBytes(24).toString('base64url');
  challenges.set(id, { ...p, expiresAt: now + CHALLENGE_TTL_MS });
  return id;
}

/** Takes a challenge out of the store (so it can't be used twice). Null if unknown, expired or for something else. */
function takeChallenge(id: string | undefined | null, purpose: Purpose, now = Date.now()) {
  if (!id) return null;
  const p = challenges.get(id);
  challenges.delete(id);
  if (!p || p.purpose !== purpose || p.expiresAt < now) return null;
  return p;
}

/* ---------------- helpers ---------------- */

/** The WebAuthn user handle for a customer: stable, opaque (doesn't reveal the account number). */
export function userHandle(customerId: number, secret = process.env.PAYLOAD_SECRET ?? '') {
  return new Uint8Array(crypto.createHmac('sha256', `passkey-user:${secret}`).update(String(customerId)).digest());
}

/** A readable name from the browser that added it: "Passkey on iPhone". */
export function passkeyName(userAgent: string | null | undefined) {
  const ua = userAgent ?? '';
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  return device ? `Passkey on ${device}` : 'Passkey';
}

export type StoredPasskey = { id: number; customer: number | { id: number }; name: string; credentialId: string; publicKey: string; counter?: number | null; transports?: unknown; synced?: boolean | null; lastUsedAt?: string | null; createdAt?: string };
const customerOf = (p: StoredPasskey) => (typeof p.customer === 'object' ? p.customer.id : p.customer);
const transportsOf = (p: StoredPasskey) => (Array.isArray(p.transports) ? (p.transports as string[]) : undefined);

export async function listPasskeys(payload: Payload, customerId: number) {
  const { docs } = await payload.find({ collection: 'passkeys', where: { customer: { equals: customerId } }, depth: 0, limit: 50, sort: 'createdAt', overrideAccess: true });
  return docs as unknown as StoredPasskey[];
}

async function byCredentialId(payload: Payload, credentialId: string) {
  const { docs } = await payload.find({ collection: 'passkeys', where: { credentialId: { equals: credentialId } }, depth: 0, limit: 1, overrideAccess: true });
  return (docs[0] as unknown as StoredPasskey | undefined) ?? null;
}

/* ---------------- adding a passkey ---------------- */

export async function startRegistration(payload: Payload, customer: { id: number; email: string; name?: string | null }, rp: Rp): Promise<{ options: PublicKeyCredentialCreationOptionsJSON; challengeId: string } | { error: string }> {
  const existing = await listPasskeys(payload, customer.id);
  if (existing.length >= MAX_PASSKEYS) return { error: `You can have up to ${MAX_PASSKEYS} passkeys. Remove one first.` };
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rp.rpID,
    userName: customer.email,
    userDisplayName: customer.name || customer.email,
    userID: userHandle(customer.id),
    attestationType: 'none',
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, transports: transportsOf(p) })), // no second passkey on the same device
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  return { options, challengeId: putChallenge({ challenge: options.challenge, purpose: 'register', customerId: customer.id, rp }) };
}

export async function finishRegistration(payload: Payload, customerId: number, challengeId: string | undefined, response: RegistrationResponseJSON, userAgent?: string | null): Promise<{ ok: true; passkey: StoredPasskey } | { error: string }> {
  const pending = takeChallenge(challengeId, 'register');
  if (!pending || pending.customerId !== customerId) return { error: 'This took too long. Please try again.' };
  let result;
  try {
    result = await verifyRegistrationResponse({ response, expectedChallenge: pending.challenge, expectedOrigin: pending.rp.origin, expectedRPID: pending.rp.rpID, requireUserVerification: true });
  } catch {
    return { error: 'We couldn’t add this passkey. Please try again.' };
  }
  if (!result.verified) return { error: 'We couldn’t add this passkey. Please try again.' };
  const { credential, credentialDeviceType, credentialBackedUp } = result.registrationInfo;
  if (await byCredentialId(payload, credential.id)) return { error: 'This passkey is already added.' };
  const doc = await payload.create({
    collection: 'passkeys',
    overrideAccess: true,
    context: { skipAudit: true },
    data: {
      customer: customerId,
      name: passkeyName(userAgent),
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter,
      transports: credential.transports ?? [],
      synced: credentialDeviceType === 'multiDevice' && credentialBackedUp,
    },
  });
  return { ok: true, passkey: doc as unknown as StoredPasskey };
}

/* ---------------- signing in with a passkey ---------------- */

/**
 * Options for the browser's passkey prompt. Without a customer: any passkey for this site (sign-in without a password).
 * With one (the second step after a password): only that customer's passkeys.
 */
export async function startAuthentication(payload: Payload, rp: Rp, customerId?: number): Promise<{ options: PublicKeyCredentialRequestOptionsJSON; challengeId: string } | { error: string }> {
  let allowCredentials: { id: string; transports?: string[] }[] | undefined;
  if (customerId) {
    const mine = await listPasskeys(payload, customerId);
    if (!mine.length) return { error: 'There’s no passkey on this account.' };
    allowCredentials = mine.map((p) => ({ id: p.credentialId, transports: transportsOf(p) }));
  }
  const options = await generateAuthenticationOptions({ rpID: rp.rpID, userVerification: 'required', allowCredentials });
  return { options, challengeId: putChallenge({ challenge: options.challenge, purpose: customerId ? 'second-step' : 'login', customerId, rp }) };
}

const FAILED = 'That passkey didn’t work. Try again, or sign in with your password.';

/** Checks the browser's answer; returns the customer it belongs to. Updates the counter and "last used". */
export async function finishAuthentication(payload: Payload, challengeId: string | undefined, response: AuthenticationResponseJSON, purpose: 'login' | 'second-step'): Promise<{ ok: true; customerId: number; passkeyId: number } | { error: string }> {
  const pending = takeChallenge(challengeId, purpose);
  if (!pending) return { error: 'This took too long. Please try again.' };
  const stored = typeof response?.id === 'string' ? await byCredentialId(payload, response.id) : null;
  if (!stored) return { error: 'This passkey isn’t linked to an account here. It may have been removed.' };
  const customerId = customerOf(stored);
  if (purpose === 'second-step' && customerId !== pending.customerId) return { error: FAILED };
  // A passkey made for an account names that account; it must be the one the passkey is stored for
  const handle = response.response?.userHandle;
  if (handle && handle !== Buffer.from(userHandle(customerId)).toString('base64url')) return { error: FAILED };
  let result;
  try {
    result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: pending.rp.origin,
      expectedRPID: pending.rp.rpID,
      requireUserVerification: true,
      credential: { id: stored.credentialId, publicKey: new Uint8Array(Buffer.from(stored.publicKey, 'base64url')), counter: stored.counter ?? 0, transports: transportsOf(stored) },
    });
  } catch {
    return { error: FAILED };
  }
  if (!result.verified) return { error: FAILED };
  await payload.update({ collection: 'passkeys', id: stored.id, overrideAccess: true, context: { skipAudit: true }, data: { counter: result.authenticationInfo.newCounter, lastUsedAt: new Date().toISOString() } });
  return { ok: true, customerId, passkeyId: stored.id };
}

export async function removePasskey(payload: Payload, customerId: number, passkeyId: number) {
  const { docs } = await payload.find({ collection: 'passkeys', where: { and: [{ id: { equals: passkeyId } }, { customer: { equals: customerId } }] }, depth: 0, limit: 1, overrideAccess: true });
  const doc = docs[0] as unknown as StoredPasskey | undefined;
  if (!doc) return null;
  await payload.delete({ collection: 'passkeys', id: doc.id, overrideAccess: true, context: { skipAudit: true } });
  return doc;
}
