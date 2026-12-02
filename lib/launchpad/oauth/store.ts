import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import type { LaunchpadOauthClient, LaunchpadOauthGrant } from '@/cms/payload-types';
import {
  ACCESS_PREFIX, ACCESS_TTL_S, CODE_TTL_MS, OAuthError, OAUTH_SCOPES, REFRESH_PREFIX, REFRESH_TTL_MS, ROTATION_GRACE_MS,
  pkceMatches, randomSecret, safeEqual, sha256, validRedirectUri, type OAuthScope,
} from './core';

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
const AUTH_METHODS = ['none', 'client_secret_post', 'client_secret_basic'] as const;

/* ---------------- Registration (RFC 7591) ---------------- */

export async function registerClient(meta: Record<string, unknown>, ip: string) {
  const uris = meta.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(validRedirectUri)) {
    throw new OAuthError(400, 'invalid_redirect_uri', 'redirect_uris must be 1–10 HTTPS addresses (or http://localhost / 127.0.0.1 for desktop apps).');
  }
  const method = (meta.token_endpoint_auth_method as string | undefined) ?? 'none';
  if (!(AUTH_METHODS as readonly string[]).includes(method)) throw new OAuthError(400, 'invalid_client_metadata', `token_endpoint_auth_method must be one of ${AUTH_METHODS.join(', ')}.`);
  const grants = (meta.grant_types as string[] | undefined) ?? ['authorization_code', 'refresh_token'];
  if (!Array.isArray(grants) || grants.some((g) => g !== 'authorization_code' && g !== 'refresh_token')) throw new OAuthError(400, 'invalid_client_metadata', 'Only the authorization_code and refresh_token grants are supported.');
  const responses = (meta.response_types as string[] | undefined) ?? ['code'];
  if (!Array.isArray(responses) || responses.some((r) => r !== 'code')) throw new OAuthError(400, 'invalid_client_metadata', 'Only response_type code is supported.');
  const name = String(meta.client_name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80) || 'An AI app';
  const clientUri = typeof meta.client_uri === 'string' && /^https:\/\//.test(meta.client_uri) ? meta.client_uri.slice(0, 300) : undefined;

  const clientId = randomSecret('lpc_', 18);
  const secret = method === 'none' ? undefined : randomSecret('lps_');
  const payload = await getPayloadClient();
  await payload.create({ collection: 'launchpad-oauth-clients', overrideAccess: true, data: { name, clientId, secretHash: secret ? sha256(secret) : undefined, redirectUris: uris, clientUri, registeredFromIp: ip } });
  return {
    client_id: clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    client_name: name,
    redirect_uris: uris,
    grant_types: grants,
    response_types: ['code'],
    token_endpoint_auth_method: method,
    ...(clientUri ? { client_uri: clientUri } : {}),
  };
}

export async function findClient(clientId: string | null | undefined): Promise<(LaunchpadOauthClient & { redirectUris: string[] }) | null> {
  if (!clientId || clientId.length > 100) return null;
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-oauth-clients', where: { clientId: { equals: clientId } }, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  const c = docs[0];
  return c ? { ...c, redirectUris: (Array.isArray(c.redirectUris) ? c.redirectUris : []) as string[] } : null;
}

/** Public clients (Claude) send no secret; clients registered with a secret must send it. */
async function authenticateClient(clientId: string | undefined, secret: string | undefined) {
  const client = await findClient(clientId);
  if (!client) throw new OAuthError(401, 'invalid_client', 'Unknown client. Register again.');
  if (client.secretHash ? !secret || !safeEqual(sha256(secret), client.secretHash) : false) throw new OAuthError(401, 'invalid_client', 'Wrong client secret.');
  return client;
}

/* ---------------- Approval → sign-in code ---------------- */

export async function canUseLaunchpad(customerId: number, organisationId: number) {
  const payload = await getPayloadClient();
  const m = await payload.count({ collection: 'memberships', where: { and: [{ customer: { equals: customerId } }, { organisation: { equals: organisationId } }, { role: { in: ['owner', 'developer'] } }] }, overrideAccess: true });
  return m.totalDocs > 0;
}

export async function createAuthorization(a: { clientId: string; customerId: number; organisationId: number; scopes: OAuthScope[]; redirectUri: string; codeChallenge: string; resource: string }) {
  const client = await findClient(a.clientId);
  if (!client) throw new OAuthError(400, 'invalid_client', 'Unknown client.');
  if (!(await canUseLaunchpad(a.customerId, a.organisationId))) throw new OAuthError(403, 'access_denied', 'Only account owners and developers can connect apps to Launchpad.');
  const code = randomSecret('lpcode_');
  const payload = await getPayloadClient();
  const grant = await payload.create({
    collection: 'launchpad-oauth-grants',
    overrideAccess: true,
    data: {
      organisation: a.organisationId, client: client.id, clientName: client.name, customer: a.customerId,
      scopes: a.scopes.filter((s) => (OAUTH_SCOPES as readonly string[]).includes(s)), resource: a.resource, redirectUri: a.redirectUri,
      codeHash: sha256(code), codeChallenge: a.codeChallenge, codeExpiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(), approvedAt: new Date().toISOString(),
    },
  });
  await audit(payload, { action: 'launchpad.app_connected', actorType: 'customer', actorId: String(a.customerId), entity: 'launchpad-oauth-grants', entityId: String(grant.id), meta: { app: client.name, scopes: a.scopes, organisation: a.organisationId } });
  return code;
}

/* ---------------- Tokens ---------------- */

async function issue(grant: LaunchpadOauthGrant, extra: Partial<LaunchpadOauthGrant> = {}) {
  const access = randomSecret(ACCESS_PREFIX);
  const refresh = randomSecret(REFRESH_PREFIX, 36);
  const payload = await getPayloadClient();
  await payload.update({
    collection: 'launchpad-oauth-grants', id: grant.id, overrideAccess: true,
    data: { ...extra, accessHash: sha256(access), accessExpiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000).toISOString(), refreshHash: sha256(refresh), refreshExpiresAt: new Date(Date.now() + REFRESH_TTL_MS).toISOString(), lastUsedAt: new Date().toISOString() },
  });
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: (grant.scopes ?? []).join(' ') };
}

async function findGrant(field: 'codeHash' | 'accessHash' | 'refreshHash' | 'previousRefreshHash', hash: string) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-oauth-grants', where: { [field]: { equals: hash } }, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  return docs[0] ?? null;
}

async function revoke(grant: LaunchpadOauthGrant, why: string, actorId?: number) {
  const payload = await getPayloadClient();
  await payload.update({ collection: 'launchpad-oauth-grants', id: grant.id, overrideAccess: true, data: { revokedAt: new Date().toISOString(), accessHash: null, refreshHash: null, previousRefreshHash: null, codeHash: null } });
  await audit(payload, { action: 'launchpad.app_disconnected', actorType: actorId ? 'customer' : 'system', actorId: actorId ? String(actorId) : undefined, entity: 'launchpad-oauth-grants', entityId: String(grant.id), meta: { app: grant.clientName, why } });
}

const invalidGrant = (msg = 'The code or refresh token is invalid, expired or already used. Connect again.') => new OAuthError(400, 'invalid_grant', msg);

export async function exchangeCode(p: { clientId?: string; clientSecret?: string; code: string | null; redirectUri: string | null; codeVerifier: string | null; resource: string | null }) {
  const client = await authenticateClient(p.clientId, p.clientSecret);
  if (!p.code) throw new OAuthError(400, 'invalid_request', 'code is required.');
  const grant = await findGrant('codeHash', sha256(p.code));
  if (!grant || idOf(grant.client) !== client.id || grant.revokedAt) throw invalidGrant();
  // A code that already produced tokens is being replayed: stop the whole connection (RFC 6749 §4.1.2)
  if (grant.accessHash || grant.refreshHash) { await revoke(grant, 'code reused'); throw invalidGrant(); }
  if (!grant.codeExpiresAt || new Date(grant.codeExpiresAt) < new Date()) throw invalidGrant('The sign-in code expired. Connect again.');
  if (grant.redirectUri && p.redirectUri !== grant.redirectUri) throw invalidGrant('redirect_uri doesn’t match the one used to sign in.');
  if (!pkceMatches(p.codeVerifier, grant.codeChallenge ?? '')) throw invalidGrant('code_verifier doesn’t match (PKCE).');
  if (p.resource && p.resource.replace(/\/$/, '') !== grant.resource) throw new OAuthError(400, 'invalid_target', `Tokens are only issued for ${grant.resource}.`);
  if (!(await canUseLaunchpad(idOf(grant.customer), idOf(grant.organisation)))) throw invalidGrant('You’re no longer an owner or developer of that account.');
  // The code's hash stays (marked used by the tokens now existing), so a replay is recognised and stops the connection
  return issue(grant, { codeChallenge: null, codeExpiresAt: null });
}

export async function refreshTokens(p: { clientId?: string; clientSecret?: string; refreshToken: string | null; resource: string | null }) {
  const client = await authenticateClient(p.clientId, p.clientSecret);
  if (!p.refreshToken?.startsWith(REFRESH_PREFIX)) throw invalidGrant();
  const hash = sha256(p.refreshToken);
  let grant = await findGrant('refreshHash', hash);
  if (!grant) {
    // Just replaced by a refresh that raced this one: still fine for a moment
    const prev = await findGrant('previousRefreshHash', hash);
    if (prev?.rotatedAt && Date.now() - new Date(prev.rotatedAt).getTime() < ROTATION_GRACE_MS) grant = prev;
  }
  if (!grant || idOf(grant.client) !== client.id || grant.revokedAt) throw invalidGrant();
  if (!grant.refreshExpiresAt || new Date(grant.refreshExpiresAt) < new Date()) throw invalidGrant('The connection expired. Connect again.');
  if (p.resource && p.resource.replace(/\/$/, '') !== grant.resource) throw new OAuthError(400, 'invalid_target', `Tokens are only issued for ${grant.resource}.`);
  if (!(await canUseLaunchpad(idOf(grant.customer), idOf(grant.organisation)))) { await revoke(grant, 'no longer a member'); throw invalidGrant('You’re no longer an owner or developer of that account.'); }
  // The token being replaced stays usable for the grace period; anything older stops working
  return issue(grant, { previousRefreshHash: grant.refreshHash, rotatedAt: new Date().toISOString() });
}

/** For the MCP server: who an access token belongs to, if it's valid and was issued for this MCP address. */
export async function verifyAccessToken(raw: string, resource: string) {
  if (!raw.startsWith(ACCESS_PREFIX) || raw.length > 100) return null;
  const grant = await findGrant('accessHash', sha256(raw));
  if (!grant || grant.revokedAt || !grant.accessExpiresAt || new Date(grant.accessExpiresAt) < new Date() || grant.resource !== resource) return null;
  const organisationId = idOf(grant.organisation);
  const customerId = idOf(grant.customer);
  if (!(await canUseLaunchpad(customerId, organisationId))) return null;
  if (!grant.lastUsedAt || Date.now() - new Date(grant.lastUsedAt).getTime() > 60_000) {
    const payload = await getPayloadClient();
    await payload.update({ collection: 'launchpad-oauth-grants', id: grant.id, overrideAccess: true, data: { lastUsedAt: new Date().toISOString() } }).catch(() => undefined);
  }
  // Negative id keeps rate limits separate from API tokens (lib/launchpad/api/ops.ts keys on tokenId)
  return { organisationId, customerId, scopes: (grant.scopes ?? []) as OAuthScope[], tokenId: -grant.id, name: `${grant.clientName ?? 'Connected app'} (connected app)` };
}

/** RFC 7009: an app signing out. Unknown tokens are not an error. */
export async function revokeToken(token: string | null, clientId?: string, clientSecret?: string) {
  if (!token) return;
  const client = await authenticateClient(clientId, clientSecret);
  const h = sha256(token);
  const grant = token.startsWith(REFRESH_PREFIX) ? await findGrant('refreshHash', h) : token.startsWith(ACCESS_PREFIX) ? await findGrant('accessHash', h) : null;
  if (grant && idOf(grant.client) === client.id && !grant.revokedAt) await revoke(grant, 'signed out by the app');
}

/* ---------------- For the AI tools page ---------------- */

export async function listConnectedApps(organisationId: number) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({
    collection: 'launchpad-oauth-grants',
    where: { and: [{ organisation: { equals: organisationId } }, { revokedAt: { exists: false } }, { refreshExpiresAt: { greater_than: new Date().toISOString() } }] },
    sort: '-approvedAt', limit: 50, depth: 1, overrideAccess: true,
  });
  return docs.map((g) => ({
    id: g.id,
    name: g.clientName ?? 'Connected app',
    scopes: (g.scopes ?? []) as OAuthScope[],
    approvedAt: g.approvedAt ?? g.createdAt,
    lastUsedAt: g.lastUsedAt ?? null,
    by: typeof g.customer === 'object' && g.customer ? (g.customer as { name?: string | null; email?: string }).name || (g.customer as { email?: string }).email || '' : '',
  }));
}

export async function disconnectApp(organisationId: number, customerId: number, grantId: number) {
  const payload = await getPayloadClient();
  const grant = await payload.findByID({ collection: 'launchpad-oauth-grants', id: grantId, depth: 0, overrideAccess: true }).catch(() => null);
  if (!grant || idOf(grant.organisation) !== organisationId) throw new OAuthError(404, 'not_found', 'That connection doesn’t exist.');
  if (!grant.revokedAt) await revoke(grant, 'disconnected by the customer', customerId);
}
