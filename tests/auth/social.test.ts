/**
 * One-click sign-in with Google, GitHub and LinkedIn (lib/auth/social.ts, lib/auth/social-server.ts): which providers
 * show, the authorize URL (state, PKCE, nonce), the signed flow cookie, reading each provider's profile, which account a
 * provider account signs in as, and never removing the last way to sign in.
 * Run with `--conditions=react-server` (package.json "test:auth").
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Payload } from 'payload';

process.env.PAYLOAD_SECRET ??= crypto.randomBytes(24).toString('hex');
process.env.NEXT_PUBLIC_SERVER_URL ??= 'https://remotegeeks.com';

let so: typeof import('../../lib/auth/social');
let ss: typeof import('../../lib/auth/social-server');
before(async () => {
  so = await import('../../lib/auth/social');
  ss = await import('../../lib/auth/social-server');
});

const SECRET = 'test-secret';
const env = { GOOGLE_CLIENT_ID: 'g-id', GOOGLE_CLIENT_SECRET: 'g-secret', LINKEDIN_CLIENT_ID: 'l-id', LINKEDIN_CLIENT_SECRET: 'l-secret', GITHUB_OAUTH_CLIENT_ID: 'gh-id', GITHUB_OAUTH_CLIENT_SECRET: 'gh-secret' };
const jwt = (claims: Record<string, unknown>) => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/* ---------------- configuration ---------------- */

test('a provider is hidden until both its keys are set', () => {
  assert.deepEqual(so.enabledProviders({}), []);
  assert.deepEqual(so.enabledProviders({ GOOGLE_CLIENT_ID: 'x' }), []);
  assert.deepEqual(so.enabledProviders({ GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: ' ' }), []);
  assert.deepEqual(so.enabledProviders(env), ['google', 'github', 'linkedin']);
});

test('GitHub uses its own OAuth app, or the Launchpad GitHub App only when switched on', () => {
  const app = { GITHUB_APP_CLIENT_ID: 'app-id', GITHUB_APP_CLIENT_SECRET: 'app-secret' };
  assert.equal(so.providerConfig('github', app), null, 'the Launchpad app alone does not show the button');
  const viaApp = so.providerConfig('github', { ...app, GITHUB_SIGNIN_USE_APP: 'true' })!;
  assert.equal(viaApp.clientId, 'app-id');
  assert.equal(viaApp.viaGithubApp, true);
  const own = so.providerConfig('github', { ...app, GITHUB_SIGNIN_USE_APP: '1', GITHUB_OAUTH_CLIENT_ID: 'o', GITHUB_OAUTH_CLIENT_SECRET: 's' })!;
  assert.equal(own.clientId, 'o');
  assert.equal(own.viaGithubApp, false);
});

test('the development stand-in provider is ignored in production', () => {
  const dev = so.providerConfig('google', { NODE_ENV: 'development', SOCIAL_SIGNIN_MOCK_URL: 'http://127.0.0.1:3099' })!;
  assert.equal(dev.tokenUrl, 'http://127.0.0.1:3099/google/token');
  assert.equal(so.providerConfig('google', { NODE_ENV: 'production', SOCIAL_SIGNIN_MOCK_URL: 'http://127.0.0.1:3099' }), null);
  assert.equal(so.providerConfig('google', { ...env, NODE_ENV: 'production', SOCIAL_SIGNIN_MOCK_URL: 'http://127.0.0.1:3099' })!.tokenUrl, 'https://oauth2.googleapis.com/token');
});

test('each address has its own callback URL', () => {
  assert.equal(so.callbackUrl('https://portal.remotegeeks.com', 'google'), 'https://portal.remotegeeks.com/api/auth/google/callback');
  assert.equal(so.callbackUrl('https://remotegeeks.com/', 'linkedin'), 'https://remotegeeks.com/api/auth/linkedin/callback');
});

/* ---------------- state, PKCE, nonce ---------------- */

test('authorize URLs carry state, PKCE (S256) and, for Google, a nonce', () => {
  const f = so.newFlow();
  assert.equal(f.challenge, crypto.createHash('sha256').update(f.verifier).digest('base64url'));
  assert.ok(f.verifier.length >= 43, 'RFC 7636: at least 43 characters');
  const redirectUri = 'https://portal.remotegeeks.com/api/auth/google/callback';
  const g = new URL(so.authorizeUrl(so.providerConfig('google', env)!, { redirectUri, ...f }));
  assert.equal(g.origin + g.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(g.searchParams.get('state'), f.state);
  assert.equal(g.searchParams.get('code_challenge'), f.challenge);
  assert.equal(g.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(g.searchParams.get('nonce'), f.nonce);
  assert.equal(g.searchParams.get('redirect_uri'), redirectUri);
  assert.equal(g.searchParams.get('scope'), 'openid email profile');
  assert.equal(g.searchParams.get('response_type'), 'code');

  const gh = new URL(so.authorizeUrl(so.providerConfig('github', env)!, { redirectUri, ...f }));
  assert.equal(gh.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(gh.searchParams.get('scope'), 'read:user user:email');
  const ghApp = new URL(so.authorizeUrl(so.providerConfig('github', { GITHUB_APP_CLIENT_ID: 'a', GITHUB_APP_CLIENT_SECRET: 'b', GITHUB_SIGNIN_USE_APP: '1' })!, { redirectUri, ...f }));
  assert.equal(ghApp.searchParams.get('scope'), null, 'a GitHub App takes its permissions from its settings');

  const li = new URL(so.authorizeUrl(so.providerConfig('linkedin', env)!, { redirectUri, ...f }));
  assert.equal(li.searchParams.get('code_challenge'), null, 'LinkedIn web sign-in has no PKCE');
  assert.equal(li.searchParams.get('scope'), 'openid profile email');
  assert.equal(li.searchParams.get('state'), f.state);
});

test('the flow cookie is signed, expires and cannot be edited', () => {
  const now = Date.now();
  const st = { p: 'google' as const, state: 's1', verifier: 'v', nonce: 'n', mode: 'signin' as const, next: '/panel/launchpad/plans?plan=pro', from: 'signup' as const, origin: 'https://portal.remotegeeks.com', exp: now + 60_000 };
  const sealed = so.sealState(SECRET, st);
  assert.deepEqual(so.openState(SECRET, sealed, now), st);
  assert.equal(so.openState('other-secret', sealed, now), null);
  assert.equal(so.openState(SECRET, sealed, now + 61_000), null, 'expired');
  const [body, sig] = sealed.split('.');
  const edited = Buffer.from(JSON.stringify({ ...st, cid: 1, mode: 'link' })).toString('base64url');
  assert.equal(so.openState(SECRET, `${edited}.${sig}`, now), null);
  assert.equal(so.openState(SECRET, `${body}.${sig}.x`, now), null);
  assert.equal(so.openState(SECRET, undefined, now), null);
  assert.throws(() => so.sealState('', st));
});

test('state comparison', () => {
  assert.equal(so.sameState('abc', 'abc'), true);
  assert.equal(so.sameState('abc', 'abd'), false);
  assert.equal(so.sameState('', ''), false);
  assert.equal(so.sameState(null, 'abc'), false);
});

/* ---------------- token exchange and profiles ---------------- */

test('the code is exchanged with the PKCE verifier and the client secret', async () => {
  let sent: URLSearchParams | undefined;
  const fake = (async (_url: string, init: RequestInit) => { sent = init.body as URLSearchParams; return reply({ access_token: 'at', id_token: 'it' }); }) as typeof fetch;
  const t = await so.exchangeCode(so.providerConfig('google', env)!, 'the-code', 'https://x/cb', 'the-verifier', fake);
  assert.deepEqual(t, { accessToken: 'at', idToken: 'it' });
  assert.equal(sent!.get('code_verifier'), 'the-verifier');
  assert.equal(sent!.get('client_secret'), 'g-secret');
  assert.equal(sent!.get('redirect_uri'), 'https://x/cb');
  await so.exchangeCode(so.providerConfig('linkedin', env)!, 'c', 'https://x/cb', 'v', fake);
  assert.equal(sent!.get('code_verifier'), null);
  const bad = (async () => reply({ error: 'bad_verification_code' })) as unknown as typeof fetch;
  await assert.rejects(() => so.exchangeCode(so.providerConfig('github', env)!, 'c', 'https://x/cb', 'v', bad), /token exchange failed/);
});

test('Google ID token: issuer, audience, expiry and nonce are checked', () => {
  const cfg = so.providerConfig('google', env)!;
  const good = { iss: 'https://accounts.google.com', aud: 'g-id', sub: '1234', email: 'Sam@Gmail.com', email_verified: true, name: 'Sam', nonce: 'n1', exp: Math.floor(Date.now() / 1000) + 600 };
  assert.deepEqual(so.googleProfile(jwt(good), cfg, 'n1'), { subject: '1234', email: 'sam@gmail.com', emailVerified: true, name: 'Sam' });
  assert.equal(so.googleProfile(jwt({ ...good, email_verified: false }), cfg, 'n1').emailVerified, false);
  assert.throws(() => so.googleProfile(jwt(good), cfg, 'other-nonce'), /nonce/);
  assert.throws(() => so.googleProfile(jwt({ ...good, aud: 'someone-else' }), cfg, 'n1'), /audience/);
  assert.throws(() => so.googleProfile(jwt({ ...good, iss: 'https://evil.example' }), cfg, 'n1'), /issuer/);
  assert.throws(() => so.googleProfile(jwt({ ...good, exp: 1 }), cfg, 'n1'), /expired/);
  assert.throws(() => so.googleProfile(undefined, cfg, 'n1'));
});

test('GitHub: only the primary email, and only if verified', async () => {
  assert.equal(so.pickGithubEmail([{ email: 'a@x.com', primary: false, verified: true }, { email: 'B@x.com', primary: true, verified: true }]), 'b@x.com');
  assert.equal(so.pickGithubEmail([{ email: 'a@x.com', primary: true, verified: false }, { email: 'b@x.com', primary: false, verified: true }]), undefined);
  assert.equal(so.pickGithubEmail({ message: 'Resource not accessible by integration' }), undefined);
  const fake = (async (url: string) => (url.endsWith('/user') ? reply({ id: 99, login: 'octo', name: null }) : reply([{ email: 'octo@x.com', primary: true, verified: true }]))) as unknown as typeof fetch;
  assert.deepEqual(await so.githubProfile('t', fake), { subject: '99', email: 'octo@x.com', emailVerified: true, name: 'octo' });
  // A GitHub App without the "Email addresses" permission: no email, so no account is matched or created by email
  const noPerm = (async (url: string) => (url.endsWith('/user') ? reply({ id: 99, login: 'octo' }) : reply({ message: 'Forbidden' }, 403))) as unknown as typeof fetch;
  assert.deepEqual(await so.githubProfile('t', noPerm), { subject: '99', email: undefined, emailVerified: false, name: 'octo' });
});

test('LinkedIn userinfo', async () => {
  const fake = (async () => reply({ sub: 'li-1', given_name: 'Ada', family_name: 'L', email: 'ada@x.com', email_verified: 'true' })) as unknown as typeof fetch;
  assert.deepEqual(await so.linkedinProfile('t', fake), { subject: 'li-1', email: 'ada@x.com', emailVerified: true, name: 'Ada L' });
  await assert.rejects(() => so.linkedinProfile('t', (async () => reply({}, 401)) as unknown as typeof fetch));
});

/* ---------------- which account ---------------- */

const profile = { subject: 'g-1', email: 'sam@x.com', emailVerified: true, name: 'Sam' };
const cand = (id: number, linked: { provider: 'google' | 'github' | 'linkedin'; subject: string }[] = [], verified = true) => ({ id, verified, linked });

test('sign-in: linked account, then same verified email, then a new account', () => {
  assert.deepEqual(so.decide('signin', profile, 'google', cand(1, [{ provider: 'google', subject: 'g-1' }]), null), { kind: 'signin', customerId: 1 });
  assert.deepEqual(so.decide('signin', profile, 'google', null, cand(2)), { kind: 'link-signin', customerId: 2, unverified: false });
  assert.deepEqual(so.decide('signin', profile, 'google', null, cand(2, [], false)), { kind: 'link-signin', customerId: 2, unverified: true });
  assert.deepEqual(so.decide('signin', profile, 'google', null, null), { kind: 'create' });
});

test('sign-in: an unverified provider email never matches or creates an account', () => {
  assert.deepEqual(so.decide('signin', { ...profile, emailVerified: false }, 'github', null, cand(2)), { kind: 'refuse', reason: 'no-verified-email' });
  assert.deepEqual(so.decide('signin', { ...profile, email: undefined, emailVerified: false }, 'github', null, null), { kind: 'refuse', reason: 'no-verified-email' });
  // …but an already-linked provider account still signs in (it is matched by its id, not the email)
  assert.deepEqual(so.decide('signin', { ...profile, emailVerified: false }, 'github', cand(5, [{ provider: 'github', subject: 'g-1' }]), null), { kind: 'signin', customerId: 5 });
});

test('sign-in: an account already linked to a different account of the same provider is not linked again', () => {
  assert.deepEqual(so.decide('signin', profile, 'google', null, cand(2, [{ provider: 'google', subject: 'someone-else' }])), { kind: 'refuse', reason: 'other-identity' });
  assert.deepEqual(so.decide('signin', profile, 'google', null, cand(2, [{ provider: 'github', subject: 'x' }])), { kind: 'link-signin', customerId: 2, unverified: false });
});

test('connect from Settings and confirm-it’s-you', () => {
  assert.deepEqual(so.decide('link', profile, 'google', null, null, 7), { kind: 'link', customerId: 7 });
  assert.deepEqual(so.decide('link', { ...profile, emailVerified: false, email: 'other@x.com' }, 'google', null, null, 7), { kind: 'link', customerId: 7 });
  assert.deepEqual(so.decide('link', profile, 'google', cand(7, [{ provider: 'google', subject: 'g-1' }]), null, 7), { kind: 'already-linked', customerId: 7 });
  assert.deepEqual(so.decide('link', profile, 'google', cand(8, [{ provider: 'google', subject: 'g-1' }]), null, 7), { kind: 'refuse', reason: 'taken' });
  assert.deepEqual(so.decide('link', profile, 'google', null, null, undefined), { kind: 'refuse', reason: 'not-linked' });
  assert.deepEqual(so.decide('reauth', profile, 'google', cand(7, [{ provider: 'google', subject: 'g-1' }]), null, 7), { kind: 'reauth', customerId: 7 });
  assert.deepEqual(so.decide('reauth', profile, 'google', cand(8, [{ provider: 'google', subject: 'g-1' }]), null, 7), { kind: 'refuse', reason: 'not-linked' });
  assert.deepEqual(so.decide('reauth', profile, 'google', null, null, 7), { kind: 'refuse', reason: 'not-linked' });
});

test('the last way to sign in cannot be removed', () => {
  const google = { provider: 'google' as const, subject: 'g' };
  assert.equal(so.canRemove({ password: false, passkeys: 0, providers: [google] }, { provider: 'google' }), false);
  assert.equal(so.canRemove({ password: true, passkeys: 0, providers: [google] }, { provider: 'google' }), true);
  assert.equal(so.canRemove({ password: false, passkeys: 1, providers: [google] }, { provider: 'google' }), true);
  assert.equal(so.canRemove({ password: false, passkeys: 1, providers: [] }, { passkey: true }), false);
  assert.equal(so.canRemove({ password: false, passkeys: 2, providers: [] }, { passkey: true }), true);
  assert.equal(so.canRemove({ password: true, passkeys: 0, providers: [] }, { provider: 'github' }), false, 'not connected');
});

test('messages and names', () => {
  assert.match(so.socialMessage('cancelled', 'google')!, /Google was cancelled/);
  assert.match(so.socialMessage('no-verified-email', 'github')!, /GitHub account has no verified email/);
  assert.match(so.socialMessage('whatever', 'bogus')!, /that provider/);
  assert.equal(so.socialMessage(undefined, 'google'), undefined);
  assert.equal(so.displayName({ subject: 's', emailVerified: true, name: '  Ada   Lovelace ' }), 'Ada Lovelace');
  assert.equal(so.displayName({ subject: 's', emailVerified: true, email: 'grace@x.com' }), 'grace');
});

/* ---------------- database side (in-memory stand-in for Payload) ---------------- */

type Doc = Record<string, unknown> & { id: number };
type Where = Record<string, { equals: unknown }> | { and: Where[] };
function fakePayload() {
  const tables: Record<string, Doc[]> = { customers: [], 'social-logins': [], organisations: [], memberships: [], passkeys: [], 'audit-log': [] };
  let next = 1;
  const get = (c: string, id: number) => tables[c].find((d) => d.id === id);
  const matches = (d: Doc, w: Where): boolean => ('and' in w ? (w.and as Where[]).every((x) => matches(d, x)) : Object.entries(w).every(([k, v]) => d[k] === (v as { equals: unknown }).equals));
  const unique = (collection: string, d: Record<string, unknown>, id?: number) => {
    if (collection === 'customers' && tables.customers.some((c) => c.id !== id && c.email === d.email)) throw new Error('duplicate email');
    if (collection === 'social-logins' && tables['social-logins'].some((r) => r.id !== id && r.provider === d.provider && r.subject === d.subject)) throw new Error('unique index');
  };
  const payload = {
    find: async ({ collection, where }: { collection: string; where: Where }) => ({ docs: structuredClone(tables[collection].filter((d) => matches(d, where))) }),
    findByID: async ({ collection, id }: { collection: string; id: number }) => structuredClone(get(collection, id)),
    count: async ({ collection, where }: { collection: string; where: Where }) => ({ totalDocs: tables[collection].filter((d) => matches(d, where)).length }),
    create: async ({ collection, data }: { collection: string; data: Record<string, unknown> }) => {
      unique(collection, data);
      const d: Doc = { ...structuredClone(data), id: next++ };
      if (collection === 'customers') d._verified = false; // as Payload does when verification is on
      tables[collection].push(d);
      return structuredClone(d);
    },
    update: async ({ collection, id, data }: { collection: string; id: number; data: Record<string, unknown> }) => {
      unique(collection, { ...get(collection, id), ...data }, id);
      Object.assign(get(collection, id)!, structuredClone(data));
      return structuredClone(get(collection, id));
    },
    delete: async ({ collection, id }: { collection: string; id: number }) => {
      tables[collection] = tables[collection].filter((d) => d.id !== id);
      if (collection === 'customers') tables['social-logins'] = tables['social-logins'].filter((r) => r.customer !== id); // ON DELETE cascade
    },
    db: { updateOne: async ({ collection, id, data }: { collection: string; id: number; data: Record<string, unknown> }) => { Object.assign(get(collection, id)!, data); } },
    sendEmail: async () => undefined,
    logger: { warn: () => undefined, error: () => undefined },
  } as unknown as Payload;
  return { payload, tables };
}

test('a new account from Google: verified, no password set, organisation, owner membership, terms in the audit log', async () => {
  const { payload, tables } = fakePayload();
  const id = await ss.createSocialAccount(payload, 'google', { subject: 'g-9', email: 'New@X.com', emailVerified: true, name: 'New Person' }, { ip: '1.2.3.4' });
  const c = tables.customers.find((d) => d.id === id)!;
  assert.equal(c.email, 'new@x.com');
  assert.equal(c._verified, true);
  assert.equal(c.noPassword, true);
  assert.ok(typeof c.password === 'string' && (c.password as string).length >= 40, 'a random password nobody knows');
  assert.deepEqual(tables['social-logins'].map((l) => [l.customer, l.provider, l.subject]), [[id, 'google', 'g-9']]);
  assert.equal(tables.organisations[0].name, "New Person's account");
  assert.deepEqual([tables.memberships[0].customer, tables.memberships[0].role], [id, 'owner']);
  const signup = tables['audit-log'].find((a) => a.action === 'customer.signup')!;
  assert.equal((signup.meta as { via: string; acceptedTerms: boolean }).via, 'google');
  assert.equal((signup.meta as { acceptedTerms: boolean }).acceptedTerms, true);
  assert.deepEqual(await ss.findBySubject(payload, 'google', 'g-9'), { id, verified: true, linked: [{ provider: 'google', subject: 'g-9', email: 'new@x.com' }] });
  assert.equal(await ss.findBySubject(payload, 'github', 'g-9'), null, 'same id at another provider is someone else');
});

test('link, unlink and the sign-in methods count; one provider account belongs to one customer', async () => {
  const { payload, tables } = fakePayload();
  tables.customers.push({ id: 50, email: 'a@x.com', _verified: true }, { id: 51, email: 'b@x.com', _verified: true });
  tables.passkeys.push({ id: 1, customer: 50 });
  await ss.linkIdentity(payload, 50, 'github', { subject: '77', email: 'a@x.com', emailVerified: true });
  await ss.linkIdentity(payload, 50, 'github', { subject: '77', email: 'a@x.com', emailVerified: true }); // again: no duplicate
  const m = await ss.signInMethods(payload, 50);
  assert.equal(m.password, true);
  assert.equal(m.passkeys, 1);
  assert.deepEqual(m.providers.map((p) => p.provider), ['github']);
  assert.equal(tables['social-logins'].length, 1);
  await assert.rejects(() => ss.linkIdentity(payload, 51, 'github', { subject: '77', emailVerified: false }), /another customer/);
  assert.equal((await ss.unlinkIdentity(payload, 50, 'github'))?.subject, '77');
  assert.equal(await ss.unlinkIdentity(payload, 50, 'github'), null);
  await ss.linkIdentity(payload, 50, 'google', { subject: 'g', emailVerified: true });
  assert.deepEqual(await ss.unlinkAllProviders(payload, 50), ['google']);
  assert.deepEqual((await ss.signInMethods(payload, 50)).providers, []);
});

test('claiming an unconfirmed account replaces the password someone else may have set', async () => {
  const { payload, tables } = fakePayload();
  tables.customers.push({ id: 60, email: 'victim@x.com', _verified: false, password: 'set-by-someone-else', sessions: [{ id: 's' }] });
  await ss.claimUnverified(payload, 60);
  const c = tables.customers[0];
  assert.notEqual(c.password, 'set-by-someone-else');
  assert.equal(c._verified, true);
  assert.equal(c.noPassword, true);
  assert.deepEqual(c.sessions, []);
});
