import crypto from 'crypto';

/**
 * "Sign in with RemoteGeeks" for Launchpad's MCP server, so AI apps that only connect through OAuth (Claude on the web,
 * desktop and mobile; Claude Code without a token) can use it. OAuth 2.1 as the MCP authorization spec asks:
 * protected-resource and authorization-server metadata, dynamic client registration, authorization code + PKCE (S256),
 * short-lived access tokens bound to the MCP address, rotating refresh tokens.
 *
 * This file holds the rules (no database), lib/launchpad/oauth/store.ts the storage.
 */

/** Same permissions as Launchpad API tokens (lib/launchpad/tokens.ts). */
export const OAUTH_SCOPES = ['read', 'deploy', 'configure', 'domains'] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];

export const MCP_PATH = '/api/launchpad/mcp';
export const ACCESS_TTL_S = 60 * 60;
export const REFRESH_TTL_MS = 60 * 86_400_000;
export const CODE_TTL_MS = 10 * 60_000;
/** A refresh token just replaced still works this long (two refreshes racing must not sign the customer out). */
export const ROTATION_GRACE_MS = 2 * 60_000;

export const ACCESS_PREFIX = 'rglpa_';
export const REFRESH_PREFIX = 'rglpr_';

export class OAuthError extends Error {
  constructor(public status: number, public error: string, description: string) { super(description); }
  body() { return { error: this.error, error_description: this.message }; }
}

export const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
export const randomSecret = (prefix: string, bytes = 32) => `${prefix}${crypto.randomBytes(bytes).toString('base64url')}`;
export const safeEqual = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const resourceFor = (origin: string) => `${origin}${MCP_PATH}`;
export const resourceMetadataUrl = (origin: string) => `${origin}/.well-known/oauth-protected-resource${MCP_PATH}`;

/** RFC 9728: tells the AI app which sign-in server protects the MCP address. */
export function protectedResourceMetadata(origin: string) {
  return {
    resource: resourceFor(origin),
    authorization_servers: [origin],
    scopes_supported: [...OAUTH_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'RemoteGeeks Launchpad',
    resource_documentation: 'https://remotegeeks.com/docs/use-claude-with-launchpad',
  };
}

/** RFC 8414: where to register, sign in and get tokens. */
export function authorizationServerMetadata(origin: string) {
  const authMethods = ['none', 'client_secret_post', 'client_secret_basic'];
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/api/launchpad/oauth/authorize`,
    token_endpoint: `${origin}/api/launchpad/oauth/token`,
    registration_endpoint: `${origin}/api/launchpad/oauth/register`,
    revocation_endpoint: `${origin}/api/launchpad/oauth/revoke`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: authMethods,
    revocation_endpoint_auth_methods_supported: authMethods,
    scopes_supported: [...OAUTH_SCOPES, 'offline_access'],
    authorization_response_iss_parameter_supported: true,
    service_documentation: `${origin}/docs`,
  };
}

/** The WWW-Authenticate header on a 401 from the MCP server: how an AI app finds out it has to sign in. */
export function bearerChallenge(origin: string, error?: 'invalid_token' | 'insufficient_scope') {
  return `Bearer resource_metadata="${resourceMetadataUrl(origin)}", scope="${OAUTH_SCOPES.join(' ')}"${error ? `, error="${error}"` : ''}`;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Redirect addresses an app may register: HTTPS, or http on this computer (Claude Code, other desktop tools). */
export function validRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > 500) return false;
  let u: URL;
  try { u = new URL(raw); } catch { return false; }
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === 'https:') return true;
  return u.protocol === 'http:' && LOOPBACK.has(u.hostname);
}

/** Exact match, except that a loopback address may use any port (RFC 8252 §7.3; desktop apps pick a free port). */
export function redirectMatches(registered: string[], given: string) {
  if (registered.includes(given)) return true;
  let g: URL;
  try { g = new URL(given); } catch { return false; }
  if (g.protocol !== 'http:' || !LOOPBACK.has(g.hostname)) return false;
  return registered.some((r) => {
    try {
      const u = new URL(r);
      return u.protocol === 'http:' && u.hostname === g.hostname && u.pathname === g.pathname && u.search === g.search;
    } catch { return false; }
  });
}

/** PKCE S256: the verifier the app sends with the code must hash to the challenge it sent when signing in. */
export function pkceMatches(verifier: unknown, challenge: string) {
  if (typeof verifier !== 'string' || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  return safeEqual(crypto.createHash('sha256').update(verifier).digest('base64url'), challenge);
}

/** Requested permissions → Launchpad permissions (unknown ones ignored; none asked = all; always at least read). */
export function parseScopes(scope?: string | null): OAuthScope[] {
  const asked = (scope ?? '').split(/\s+/).filter(Boolean);
  const known = OAUTH_SCOPES.filter((s) => asked.includes(s));
  const out: OAuthScope[] = known.length ? [...known] : [...OAUTH_SCOPES];
  if (!out.includes('read')) out.unshift('read');
  return out;
}

export type AuthorizeParams = Partial<Record<'response_type' | 'client_id' | 'redirect_uri' | 'state' | 'scope' | 'code_challenge' | 'code_challenge_method' | 'resource', string>>;
export type AuthorizeCheck =
  | { ok: true; redirectUri: string; state?: string; scopes: OAuthScope[]; codeChallenge: string; resource: string }
  | { ok: false; show: string }
  | { ok: false; redirect: string };

/** Adds an OAuth result (code or error) to the app's redirect address. */
export function withParams(redirectUri: string, params: Record<string, string | undefined>) {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

/**
 * Checks a sign-in request. Problems with the app or its redirect address are shown on our page (never redirect to an
 * address we can't trust); other problems go back to the app as OAuth errors.
 */
export function checkAuthorize(p: AuthorizeParams, client: { redirectUris: string[] } | null, origin: string): AuthorizeCheck {
  if (!client) return { ok: false, show: 'This app isn’t registered with RemoteGeeks (or its registration expired). Start the connection again from the app.' };
  let redirectUri = p.redirect_uri;
  if (!redirectUri) {
    if (client.redirectUris.length !== 1) return { ok: false, show: 'The app didn’t say where to return after sign-in. Start the connection again from the app.' };
    redirectUri = client.redirectUris[0];
  } else if (!redirectMatches(client.redirectUris, redirectUri)) {
    return { ok: false, show: 'The app asked to return to an address it didn’t register. For your safety the connection was stopped.' };
  }
  const fail = (error: string, description: string) => ({ ok: false as const, redirect: withParams(redirectUri!, { error, error_description: description, state: p.state, iss: origin }) });
  if (p.response_type !== 'code') return fail('unsupported_response_type', 'Only response_type=code is supported.');
  if (!p.code_challenge || p.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) return fail('invalid_request', 'PKCE with code_challenge_method=S256 is required.');
  const resource = resourceFor(origin);
  if (p.resource && p.resource.replace(/\/$/, '') !== resource) return fail('invalid_target', `This server only issues tokens for ${resource}.`);
  return { ok: true, redirectUri, state: p.state, scopes: parseScopes(p.scope), codeChallenge: p.code_challenge, resource };
}

/** Client id/secret from the token request: HTTP Basic (RFC 6749 §2.3.1) or form fields. */
export function clientCredentials(form: URLSearchParams, authorization: string | null): { clientId?: string; clientSecret?: string; basic: boolean } {
  const m = /^Basic\s+(.+)$/i.exec(authorization ?? '');
  if (m) {
    const decoded = Buffer.from(m[1], 'base64').toString();
    const i = decoded.indexOf(':');
    if (i > 0) return { clientId: decodeURIComponent(decoded.slice(0, i)), clientSecret: decodeURIComponent(decoded.slice(i + 1)), basic: true };
  }
  return { clientId: form.get('client_id') ?? undefined, clientSecret: form.get('client_secret') ?? undefined, basic: false };
}

/** Token responses must never be cached (RFC 6749 §5.1). */
export const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };
/** Metadata, registration and token endpoints are called by apps, not pages with our cookies: any origin may read them. */
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, MCP-Protocol-Version' };

/** Reads a token request: form-encoded as RFC 6749 says, JSON accepted too. */
export async function readForm(req: Request) {
  const type = req.headers.get('content-type') ?? '';
  const text = await req.text().catch(() => '');
  if (text.length > 20_000) return new URLSearchParams();
  if (type.includes('application/json')) {
    try {
      const o = JSON.parse(text) as Record<string, unknown>;
      return new URLSearchParams(Object.entries(o).filter(([, v]) => typeof v === 'string') as [string, string][]);
    } catch { return new URLSearchParams(); }
  }
  return new URLSearchParams(text);
}
