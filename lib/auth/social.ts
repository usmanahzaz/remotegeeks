import crypto from 'crypto';

/**
 * One-click sign-in with Google, GitHub and LinkedIn (OAuth 2.0 authorization-code flow, done on the server).
 * This file has no database or Next.js code, so it can be tested on its own (tests/auth/social.test.ts);
 * lib/auth/social-server.ts does the account work and app/(frontend)/api/auth/[provider]/ the two routes.
 *
 *  - start:    POST /api/auth/<provider>/start from our own sign-in, sign-up or Settings page (Origin checked). A random
 *              `state`, PKCE verifier and OIDC nonce go into a signed, httpOnly cookie for this address only; the browser
 *              is sent to the provider.
 *  - callback: GET /api/auth/<provider>/callback on the same address (each address has its own redirect URL, so the
 *              cookie is there). `state` must match the cookie, the code is exchanged together with the PKCE verifier
 *              and the client secret, and the profile is read from the provider over TLS.
 *  - Only an email address the provider says is verified is used to find or create an account.
 *
 * LinkedIn's web sign-in doesn't take PKCE (LinkedIn offers it only to native apps), so there `state`, the client
 * secret and the per-address redirect URL do that job. Each provider stays hidden until its keys are set.
 */

export const PROVIDERS = ['google', 'github', 'linkedin'] as const;
export type Provider = (typeof PROVIDERS)[number];
export const PROVIDER_LABEL: Record<Provider, string> = { google: 'Google', github: 'GitHub', linkedin: 'LinkedIn' };
export const isProvider = (v: unknown): v is Provider => typeof v === 'string' && (PROVIDERS as readonly string[]).includes(v);

export type Mode = 'signin' | 'link' | 'reauth';
export const STATE_TTL_MS = 10 * 60_000;
export const stateCookie = (p: Provider) => `rg-oauth-${p}`;

type Env = Record<string, string | undefined>;
export type ProviderConfig = {
  provider: Provider;
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  pkce: boolean;
  /** LinkedIn's userinfo URL, or GitHub's API base. */
  apiUrl: string;
  /** GitHub only: signing in through the Launchpad GitHub App instead of a separate OAuth app. */
  viaGithubApp?: boolean;
};

const yes = (v: string | undefined) => /^(1|true|yes|on)$/i.test(v?.trim() ?? '');
const pair = (env: Env, id: string, secret: string) => {
  const clientId = env[id]?.trim();
  const clientSecret = env[secret]?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
};

/** The provider's settings, or null while its keys aren't set (the button is then hidden). */
export function providerConfig(p: Provider, env: Env = process.env): ProviderConfig | null {
  const cfg = realConfig(p, env);
  // Local development only: a stand-in provider (scripts/dev/mock-oauth.ts) to click through the whole flow without keys
  const mock = env.NODE_ENV !== 'production' && env.SOCIAL_SIGNIN_MOCK_URL?.trim();
  if (!mock) return cfg;
  const base = `${mock.replace(/\/$/, '')}/${p}`;
  return { ...(cfg ?? realConfig(p, { GOOGLE_CLIENT_ID: 'mock', GOOGLE_CLIENT_SECRET: 'mock', LINKEDIN_CLIENT_ID: 'mock', LINKEDIN_CLIENT_SECRET: 'mock', GITHUB_OAUTH_CLIENT_ID: 'mock', GITHUB_OAUTH_CLIENT_SECRET: 'mock' })!), authorizeUrl: `${base}/authorize`, tokenUrl: `${base}/token`, apiUrl: p === 'linkedin' ? `${base}/userinfo` : `${base}/api` };
}

function realConfig(p: Provider, env: Env): ProviderConfig | null {
  if (p === 'google') {
    const k = pair(env, 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET');
    return k && { provider: p, ...k, authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token', scope: 'openid email profile', pkce: true, apiUrl: '' };
  }
  if (p === 'linkedin') {
    const k = pair(env, 'LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET');
    return k && { provider: p, ...k, authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization', tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken', scope: 'openid profile email', pkce: false, apiUrl: 'https://api.linkedin.com/v2/userinfo' };
  }
  // GitHub: its own OAuth app if one is set up, else (when switched on) the Launchpad GitHub App's user sign-in
  const own = pair(env, 'GITHUB_OAUTH_CLIENT_ID', 'GITHUB_OAUTH_CLIENT_SECRET');
  const app = yes(env.GITHUB_SIGNIN_USE_APP) ? pair(env, 'GITHUB_APP_CLIENT_ID', 'GITHUB_APP_CLIENT_SECRET') : null;
  const k = own ?? app;
  return k && { provider: p, ...k, authorizeUrl: 'https://github.com/login/oauth/authorize', tokenUrl: 'https://github.com/login/oauth/access_token', scope: 'read:user user:email', pkce: true, viaGithubApp: !own, apiUrl: 'https://api.github.com' };
}

export const enabledProviders = (env: Env = process.env) => PROVIDERS.filter((p) => providerConfig(p, env));

/** The redirect URL for `origin` (each of our addresses has its own, registered at the provider). */
export const callbackUrl = (origin: string, p: Provider) => `${origin.replace(/\/$/, '')}/api/auth/${p}/callback`;

/* ---------------- state, PKCE, nonce ---------------- */

export type OAuthState = {
  p: Provider;
  state: string;
  verifier: string;
  nonce: string;
  mode: Mode;
  /** Where to go afterwards (a /panel path, checked with isSafeNext). */
  next: string;
  /** The page the button was on, for error messages: 'login' | 'signup' | 'settings'. */
  from: 'login' | 'signup' | 'settings';
  /** The signed-in customer (link and reauth only). */
  cid?: number;
  origin: string;
  exp: number;
};

const b64u = (b: Buffer) => b.toString('base64url');
const key = (secret: string) => crypto.createHash('sha256').update(`oauth-state:${secret}`).digest();
const mac = (secret: string, body: string) => crypto.createHmac('sha256', key(secret)).update(body).digest('base64url');

export function newFlow(now = Date.now()) {
  const verifier = b64u(crypto.randomBytes(32));
  return {
    state: b64u(crypto.randomBytes(24)),
    verifier,
    challenge: b64u(crypto.createHash('sha256').update(verifier).digest()),
    nonce: b64u(crypto.randomBytes(16)),
    exp: now + STATE_TTL_MS,
  };
}

export function sealState(secret: string, s: OAuthState) {
  if (!secret) throw new Error('PAYLOAD_SECRET is not set');
  const body = b64u(Buffer.from(JSON.stringify(s)));
  return `${body}.${mac(secret, body)}`;
}

/** The flow stored in the cookie, or null when missing, tampered with or expired. */
export function openState(secret: string, value: string | undefined | null, now = Date.now()): OAuthState | null {
  if (!secret || !value) return null;
  const [body, sig, extra] = value.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const expected = mac(secret, body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as OAuthState;
    if (!isProvider(s.p) || !(s.exp > now) || typeof s.state !== 'string') return null;
    return s;
  } catch {
    return null;
  }
}

/** Constant-time comparison of the `state` GitHub/Google/LinkedIn sent back with ours. */
export function sameState(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Where to send the browser to sign in at the provider. */
export function authorizeUrl(cfg: ProviderConfig, f: { redirectUri: string; state: string; challenge: string; nonce: string }) {
  const u = new URL(cfg.authorizeUrl);
  const q = u.searchParams;
  q.set('client_id', cfg.clientId);
  q.set('redirect_uri', f.redirectUri);
  q.set('state', f.state);
  if (cfg.provider !== 'github' || !cfg.viaGithubApp) q.set('scope', cfg.scope); // a GitHub App's permissions come from its settings
  if (cfg.provider !== 'github') q.set('response_type', 'code');
  if (cfg.provider === 'google') { q.set('nonce', f.nonce); q.set('prompt', 'select_account'); }
  if (cfg.provider === 'github') q.set('allow_signup', 'true');
  if (cfg.pkce) { q.set('code_challenge', f.challenge); q.set('code_challenge_method', 'S256'); }
  return u.toString();
}

/* ---------------- after the provider sends the customer back ---------------- */

export type Profile = { subject: string; email?: string; emailVerified: boolean; name?: string };
type Fetch = typeof fetch;
const UA = 'RemoteGeeks-SignIn';
export class SocialError extends Error {
  constructor(public code: 'exchange' | 'profile' | 'id_token', message: string) { super(message); }
}

/** Exchanges the code (with the PKCE verifier and the client secret) for tokens. */
export async function exchangeCode(cfg: ProviderConfig, code: string, redirectUri: string, verifier: string, fetchFn: Fetch = fetch) {
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: cfg.clientId, client_secret: cfg.clientSecret });
  if (cfg.pkce) body.set('code_verifier', verifier);
  const res = await fetchFn(cfg.tokenUrl, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string; id_token?: string; error?: string } | null;
  if (!res.ok || !data?.access_token) throw new SocialError('exchange', `token exchange failed (${res.status}${data?.error ? ` ${data.error}` : ''})`);
  return { accessToken: data.access_token, idToken: data.id_token };
}

const verified = (v: unknown) => v === true || v === 'true';

/**
 * Google's ID token. It comes straight from Google's token endpoint over TLS in exchange for our client secret, so
 * (OpenID Connect Core 3.1.3.7) its signature needn't be checked again; issuer, audience, expiry and our nonce are.
 */
export function googleProfile(idToken: string | undefined, cfg: ProviderConfig, nonce: string, now = Date.now()): Profile {
  if (!idToken) throw new SocialError('id_token', 'no id_token');
  let c: Record<string, unknown>;
  try { c = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as Record<string, unknown>; } catch { throw new SocialError('id_token', 'unreadable id_token'); }
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (c.iss !== 'https://accounts.google.com' && c.iss !== 'accounts.google.com') throw new SocialError('id_token', 'wrong issuer');
  if (!aud.includes(cfg.clientId)) throw new SocialError('id_token', 'wrong audience');
  if (!(typeof c.exp === 'number' && c.exp * 1000 > now - 60_000)) throw new SocialError('id_token', 'expired');
  if (c.nonce !== nonce) throw new SocialError('id_token', 'wrong nonce');
  if (typeof c.sub !== 'string' || !c.sub) throw new SocialError('id_token', 'no subject');
  return { subject: c.sub, email: typeof c.email === 'string' ? c.email.toLowerCase() : undefined, emailVerified: verified(c.email_verified), name: typeof c.name === 'string' ? c.name : undefined };
}

export async function linkedinProfile(accessToken: string, fetchFn: Fetch = fetch, url = 'https://api.linkedin.com/v2/userinfo'): Promise<Profile> {
  const res = await fetchFn(url, { headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new SocialError('profile', `LinkedIn userinfo ${res.status}`);
  const c = (await res.json()) as Record<string, unknown>;
  if (typeof c.sub !== 'string' || !c.sub) throw new SocialError('profile', 'no subject');
  const name = typeof c.name === 'string' ? c.name : [c.given_name, c.family_name].filter((x) => typeof x === 'string').join(' ') || undefined;
  return { subject: c.sub, email: typeof c.email === 'string' ? c.email.toLowerCase() : undefined, emailVerified: verified(c.email_verified), name };
}

/** GitHub's primary address, only if it is verified (GitHub lets people add addresses they don't own). */
export function pickGithubEmail(list: unknown): string | undefined {
  if (!Array.isArray(list)) return undefined;
  const primary = list.find((e) => e && typeof e === 'object' && (e as { primary?: unknown }).primary === true) as { email?: unknown; verified?: unknown } | undefined;
  return primary && primary.verified === true && typeof primary.email === 'string' ? primary.email.toLowerCase() : undefined;
}

export async function githubProfile(accessToken: string, fetchFn: Fetch = fetch, api = 'https://api.github.com'): Promise<Profile> {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': UA, 'X-GitHub-Api-Version': '2022-11-28' };
  const res = await fetchFn(`${api}/user`, { headers, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new SocialError('profile', `GitHub /user ${res.status}`);
  const u = (await res.json()) as { id?: number; login?: string; name?: string | null };
  if (typeof u.id !== 'number') throw new SocialError('profile', 'no id');
  // Needs the "Email addresses: read" account permission on a GitHub App (scope user:email on an OAuth app)
  const er = await fetchFn(`${api}/user/emails`, { headers, signal: AbortSignal.timeout(15_000) });
  const email = er.ok ? pickGithubEmail(await er.json().catch(() => null)) : undefined;
  return { subject: String(u.id), email, emailVerified: !!email, name: u.name || u.login || undefined };
}

export async function fetchProfile(cfg: ProviderConfig, tokens: { accessToken: string; idToken?: string }, nonce: string, fetchFn: Fetch = fetch): Promise<Profile> {
  if (cfg.provider === 'google') return googleProfile(tokens.idToken, cfg, nonce);
  if (cfg.provider === 'linkedin') return linkedinProfile(tokens.accessToken, fetchFn, cfg.apiUrl);
  return githubProfile(tokens.accessToken, fetchFn, cfg.apiUrl);
}

/* ---------------- which account ---------------- */

export type Linked = { provider: Provider; subject: string; email?: string | null };
export type Candidate = { id: number; verified: boolean; linked: Linked[] };

export type Decision =
  | { kind: 'signin'; customerId: number } // this provider account is already linked
  | { kind: 'link-signin'; customerId: number; unverified: boolean } // same verified email: link it, then sign in
  | { kind: 'create' } // nobody has this email yet: new account
  | { kind: 'link'; customerId: number } // Settings → Connect
  | { kind: 'already-linked'; customerId: number }
  | { kind: 'reauth'; customerId: number } // confirming it's you (e.g. before adding a passkey)
  | { kind: 'refuse'; reason: Refusal };
export type Refusal = 'no-verified-email' | 'taken' | 'other-identity' | 'not-linked';

/**
 * Who this provider account signs in as.
 *  - Sign-in: an account already linked to it; else the account with the same email if the provider has verified that
 *    email; else a new account. An account that already has a *different* account of this provider is not linked again.
 *  - Link (signed in, from Settings): any provider account the customer controls, unless another customer has it.
 *  - Reauth: must be a provider account already linked to the signed-in customer.
 */
export function decide(mode: Mode, profile: Profile, provider: Provider, bySubject: Candidate | null, byEmail: Candidate | null, currentId?: number): Decision {
  const hasOther = (c: Candidate) => c.linked.some((l) => l.provider === provider && l.subject !== profile.subject);
  if (mode === 'reauth') return bySubject && bySubject.id === currentId ? { kind: 'reauth', customerId: bySubject.id } : { kind: 'refuse', reason: 'not-linked' };
  if (mode === 'link') {
    if (!currentId) return { kind: 'refuse', reason: 'not-linked' };
    if (bySubject) return bySubject.id === currentId ? { kind: 'already-linked', customerId: currentId } : { kind: 'refuse', reason: 'taken' };
    return { kind: 'link', customerId: currentId };
  }
  if (bySubject) return { kind: 'signin', customerId: bySubject.id };
  if (!profile.email || !profile.emailVerified) return { kind: 'refuse', reason: 'no-verified-email' };
  if (byEmail) return hasOther(byEmail) ? { kind: 'refuse', reason: 'other-identity' } : { kind: 'link-signin', customerId: byEmail.id, unverified: !byEmail.verified };
  return { kind: 'create' };
}

/* ---------------- never remove the last way in ---------------- */

export type SignInMethods = { password: boolean; passkeys: number; providers: Linked[] };
export const methodCount = (m: SignInMethods) => (m.password ? 1 : 0) + m.passkeys + m.providers.length;
/** May this method be removed? At least one other way to sign in must remain. */
export function canRemove(m: SignInMethods, what: { provider: Provider } | { passkey: true }) {
  const left = methodCount(m) - 1;
  if ('provider' in what && !m.providers.some((l) => l.provider === what.provider)) return false;
  return left >= 1;
}

/** The name for a new account, from the provider profile or the email address. */
export function displayName(profile: Profile) {
  const n = profile.name?.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (n) return n;
  const local = profile.email?.split('@')[0] ?? 'there';
  return local.slice(0, 120);
}

/* ---------------- what to tell the customer ---------------- */

export type SocialErrorCode = Refusal | 'cancelled' | 'expired' | 'failed' | 'unavailable' | 'busy' | 'signed-out';

/** The message for ?social-error=<code>&provider=<p> on the sign-in, sign-up and Settings pages. */
export function socialMessage(code: string | undefined, provider: string | undefined): string | undefined {
  if (!code) return undefined;
  const p = isProvider(provider) ? PROVIDER_LABEL[provider] : 'that provider';
  switch (code) {
    case 'cancelled': return `Signing in with ${p} was cancelled. Try again, or use your email.`;
    case 'expired': return 'That took too long or was opened in another browser. Please try again.';
    case 'unavailable': return `Signing in with ${p} isn’t available right now. Please use your email.`;
    case 'busy': return 'Too many attempts. Please wait a few minutes and try again.';
    case 'no-verified-email': return `Your ${p} account has no verified email address we can use. Verify it at ${p}, or sign up with your email.`;
    case 'other-identity': return `The RemoteGeeks account for this email is connected to a different ${p} account. Sign in with that one, or with your password.`;
    case 'taken': return `That ${p} account is already connected to another RemoteGeeks account.`;
    case 'not-linked': return `Please use the ${p} account that’s connected to your RemoteGeeks account.`;
    case 'signed-out': return 'Please sign in again.';
    default: return `We couldn’t sign you in with ${p}. Please try again, or use your email.`;
  }
}
