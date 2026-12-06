/**
 * Passkeys, server side (lib/auth/passkeys.ts), with a software authenticator and an in-memory stand-in for Payload.
 * Run with `--conditions=react-server` (package.json "test:auth").
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Payload } from 'payload';
import { softCreate, softGet } from './soft-authenticator';

process.env.PAYLOAD_SECRET = crypto.randomBytes(24).toString('hex');
process.env.NEXT_PUBLIC_SERVER_URL = 'https://remotegeeks.com';

type Doc = Record<string, unknown> & { id: number };
type Where = Record<string, { equals: unknown }> | { and: Where[] };
function fakePayload() {
  const rows: Doc[] = [];
  let next = 1;
  const match = (d: Doc, w: Where): boolean => ('and' in w ? (w.and as Where[]).every((x) => match(d, x)) : Object.entries(w).every(([k, v]) => d[k] === (v as { equals: unknown }).equals));
  const payload = {
    find: async ({ where }: { where: Where }) => ({ docs: structuredClone(rows.filter((d) => match(d, where))) }),
    create: async ({ data }: { data: Record<string, unknown> }) => { const d = { ...structuredClone(data), id: next++, createdAt: new Date().toISOString() }; rows.push(d); return structuredClone(d); },
    update: async ({ id, data }: { id: number; data: Record<string, unknown> }) => { const d = rows.find((r) => r.id === id)!; Object.assign(d, data); return structuredClone(d); },
    delete: async ({ id }: { id: number }) => { rows.splice(rows.findIndex((r) => r.id === id), 1); },
  } as unknown as Payload;
  return { payload, rows };
}

let pk: typeof import('../../lib/auth/passkeys');
before(async () => { pk = await import('../../lib/auth/passkeys'); });

const ORIGIN = 'https://portal.remotegeeks.com';
const customer = { id: 7, email: 'sam@example.com', name: 'Sam' };

async function register(payload: Payload, c = customer, origin = ORIGIN) {
  const rp = pk.rpFor(origin)!;
  const start = await pk.startRegistration(payload, c, rp);
  assert.ok(!('error' in start));
  const { response, passkey } = await softCreate(start.options, origin);
  const done = await pk.finishRegistration(payload, c.id, start.challengeId, response as never, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  return { start, response, passkey, done };
}

test('relying party: the site’s own domain on its addresses, the host itself elsewhere, nothing for other sites', () => {
  assert.deepEqual(pk.rpFor('https://portal.remotegeeks.com'), { rpID: 'remotegeeks.com', origin: 'https://portal.remotegeeks.com' });
  assert.equal(pk.rpFor('https://www.remotegeeks.com')?.rpID, 'remotegeeks.com');
  assert.equal(pk.rpFor('https://remotegeeks.com')?.rpID, 'remotegeeks.com');
  assert.equal(pk.rpFor('https://remotegeeks-staging.up.railway.app', 'https://remotegeeks-staging.up.railway.app')?.rpID, 'remotegeeks-staging.up.railway.app');
  assert.equal(pk.rpFor('http://portal.localhost:3000', 'http://localhost:3000')?.rpID, 'portal.localhost', 'browsers refuse "localhost" there');
  assert.equal(pk.rpFor('http://localhost:3000', 'http://localhost:3000')?.rpID, 'localhost');
  for (const bad of ['https://evil.com', 'https://remotegeeks.com.evil.com', 'http://portal.remotegeeks.com', null, '']) assert.equal(pk.rpFor(bad), null, String(bad));
});

test('adding a passkey: stored with its public key and a readable name, one per device', async () => {
  const { payload, rows } = fakePayload();
  const { done, start, passkey } = await register(payload);
  assert.ok('ok' in done && done.ok);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].customer, 7);
  assert.equal(rows[0].name, 'Passkey on iPhone');
  assert.equal(rows[0].credentialId, passkey.credentialId);
  assert.equal(start.options.authenticatorSelection?.userVerification, 'required');
  assert.equal(start.options.authenticatorSelection?.residentKey, 'required');
  assert.equal(start.options.rp.id, 'remotegeeks.com');
  const again = await pk.startRegistration(payload, customer, pk.rpFor(ORIGIN)!);
  assert.ok(!('error' in again) && again.options.excludeCredentials?.[0]?.id === passkey.credentialId, 'the same device isn’t offered twice');
});

test('adding a passkey: the challenge works once, for that customer, and a passkey without user verification is refused', async () => {
  const { payload, rows } = fakePayload();
  const rp = pk.rpFor(ORIGIN)!;
  const start = await pk.startRegistration(payload, customer, rp);
  assert.ok(!('error' in start));
  const { response } = await softCreate(start.options, ORIGIN);
  assert.ok('error' in (await pk.finishRegistration(payload, 99, start.challengeId, response as never)), 'another customer');
  assert.ok('error' in (await pk.finishRegistration(payload, 7, start.challengeId, response as never)), 'challenge already used up');

  const s2 = await pk.startRegistration(payload, customer, rp);
  assert.ok(!('error' in s2));
  const { response: noUv } = await softCreate(s2.options, ORIGIN, { userVerified: false });
  assert.ok('error' in (await pk.finishRegistration(payload, 7, s2.challengeId, noUv as never)), 'no fingerprint/face/PIN');

  const s3 = await pk.startRegistration(payload, customer, rp);
  assert.ok(!('error' in s3));
  const { response: phish } = await softCreate(s3.options, 'https://remotegeeks-login.com');
  assert.ok('error' in (await pk.finishRegistration(payload, 7, s3.challengeId, phish as never)), 'made on another site');
  assert.equal(rows.length, 0);
});

test('signing in with a passkey: no password needed, the right customer, counter and last used updated', async () => {
  const { payload, rows } = fakePayload();
  const { passkey } = await register(payload);
  const start = await pk.startAuthentication(payload, pk.rpFor(ORIGIN)!);
  assert.ok(!('error' in start));
  assert.equal(start.options.allowCredentials, undefined, 'any passkey for this site (the browser shows the list)');
  const answer = await softGet(start.options, ORIGIN, passkey);
  const r = await pk.finishAuthentication(payload, start.challengeId, answer as never, 'login');
  assert.deepEqual(r, { ok: true, customerId: 7, passkeyId: rows[0].id });
  assert.equal(rows[0].counter, 1);
  assert.ok(rows[0].lastUsedAt);
  // Works on the main site too (same relying party)
  const s2 = await pk.startAuthentication(payload, pk.rpFor('https://remotegeeks.com')!);
  assert.ok(!('error' in s2));
  assert.ok('ok' in (await pk.finishAuthentication(payload, s2.challengeId, (await softGet(s2.options, 'https://remotegeeks.com', passkey)) as never, 'login')));
});

test('signing in with a passkey: replayed answers, other sites, copied keys and unknown passkeys are refused', async () => {
  const { payload } = fakePayload();
  const { passkey } = await register(payload);
  const rp = pk.rpFor(ORIGIN)!;

  const s1 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s1));
  const answer = await softGet(s1.options, ORIGIN, passkey);
  assert.ok('ok' in (await pk.finishAuthentication(payload, s1.challengeId, answer as never, 'login')));
  assert.ok('error' in (await pk.finishAuthentication(payload, s1.challengeId, answer as never, 'login')), 'same answer again');

  const s2 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s2));
  assert.ok('error' in (await pk.finishAuthentication(payload, s2.challengeId, answer as never, 'login')), 'old answer for a new challenge');

  const s3 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s3));
  assert.ok('error' in (await pk.finishAuthentication(payload, s3.challengeId, (await softGet(s3.options, 'https://evil.example', passkey)) as never, 'login')), 'answer made on another site');

  const s4 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s4));
  assert.ok('error' in (await pk.finishAuthentication(payload, s4.challengeId, (await softGet(s4.options, ORIGIN, passkey, { counter: 1 })) as never, 'login')), 'counter went backwards (a copied key)');

  const s5 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s5));
  assert.ok('error' in (await pk.finishAuthentication(payload, s5.challengeId, (await softGet(s5.options, ORIGIN, passkey, { userVerified: false })) as never, 'login')), 'no user verification');

  const { passkey: stranger } = await softCreate({ challenge: 'x', rp: { id: 'remotegeeks.com' }, user: { id: 'eA' } }, ORIGIN);
  const s6 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s6));
  assert.ok('error' in (await pk.finishAuthentication(payload, s6.challengeId, (await softGet(s6.options, ORIGIN, stranger)) as never, 'login')), 'passkey we never stored');

  const s7 = await pk.startAuthentication(payload, rp);
  assert.ok(!('error' in s7));
  const forged = await softGet(s7.options, ORIGIN, { ...passkey, userHandle: Buffer.from(pk.userHandle(8)).toString('base64url') });
  assert.ok('error' in (await pk.finishAuthentication(payload, s7.challengeId, forged as never, 'login')), 'names another account');
});

test('second step after a password: only that customer’s passkeys', async () => {
  const { payload } = fakePayload();
  const { passkey: mine } = await register(payload);
  const { passkey: theirs } = await register(payload, { id: 8, email: 'kim@example.com', name: 'Kim' });
  const rp = pk.rpFor(ORIGIN)!;
  const s = await pk.startAuthentication(payload, rp, 7);
  assert.ok(!('error' in s));
  assert.deepEqual(s.options.allowCredentials?.map((c) => c.id), [mine.credentialId]);
  assert.ok('error' in (await pk.finishAuthentication(payload, s.challengeId, (await softGet(s.options, ORIGIN, theirs)) as never, 'second-step')), 'someone else’s passkey');
  const s2 = await pk.startAuthentication(payload, rp, 7);
  assert.ok(!('error' in s2));
  assert.ok('error' in (await pk.finishAuthentication(payload, s2.challengeId, (await softGet(s2.options, ORIGIN, mine)) as never, 'login')), 'a second-step challenge can’t be used for a password-free sign-in');
  const s3 = await pk.startAuthentication(payload, rp, 7);
  assert.ok(!('error' in s3));
  assert.ok('ok' in (await pk.finishAuthentication(payload, s3.challengeId, (await softGet(s3.options, ORIGIN, mine)) as never, 'second-step')));
  assert.ok('error' in (await pk.startAuthentication(payload, rp, 42)), 'no passkeys on that account');
});

test('removing: only your own passkeys, and a removed passkey no longer signs in', async () => {
  const { payload, rows } = fakePayload();
  const { passkey } = await register(payload);
  const id = rows[0].id;
  assert.equal(await pk.removePasskey(payload, 8, id), null, 'someone else’s');
  assert.equal(rows.length, 1);
  assert.ok(await pk.removePasskey(payload, 7, id));
  assert.equal(rows.length, 0);
  const s = await pk.startAuthentication(payload, pk.rpFor(ORIGIN)!);
  assert.ok(!('error' in s));
  assert.ok('error' in (await pk.finishAuthentication(payload, s.challengeId, (await softGet(s.options, ORIGIN, passkey)) as never, 'login')));
});

test('passkey names', () => {
  assert.equal(pk.passkeyName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'), 'Passkey on Mac');
  assert.equal(pk.passkeyName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'Passkey on Windows');
  assert.equal(pk.passkeyName('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'Passkey on Android');
  assert.equal(pk.passkeyName(undefined), 'Passkey');
});
