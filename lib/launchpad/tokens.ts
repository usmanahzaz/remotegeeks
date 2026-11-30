import crypto from 'crypto';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { ProviderError } from './provider';

/**
 * Personal Launchpad API tokens for AI tools, the CLI and the REST API.
 * Format: rglp_<40 random chars>. Only a SHA-256 hash is stored; the token is shown once.
 */

export const TOKEN_SCOPES = ['read', 'deploy', 'configure', 'domains'] as const;
export type TokenScope = (typeof TOKEN_SCOPES)[number];

const getPayloadClient = () => getPayload({ config });
const hash = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function newToken() {
  const bytes = crypto.randomBytes(40);
  return `rglp_${Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')}`;
}

export async function createToken(organisationId: number, customerId: number, name: string, scopes: string[], expiresInDays: number | null) {
  const payload = await getPayloadClient();
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new ProviderError('Give the token a name, e.g. “Claude Code on my laptop”.');
  const valid = scopes.filter((s): s is TokenScope => (TOKEN_SCOPES as readonly string[]).includes(s));
  if (!valid.length) throw new ProviderError('Choose at least one permission.');
  if (!valid.includes('read')) valid.unshift('read');
  const active = await payload.count({ collection: 'launchpad-api-tokens', where: { and: [{ organisation: { equals: organisationId } }, { revokedAt: { exists: false } }] }, overrideAccess: true });
  if (active.totalDocs >= 20) throw new ProviderError('You have 20 active tokens. Revoke one you no longer use.');
  const token = newToken();
  const days = expiresInDays && [7, 30, 90, 365].includes(expiresInDays) ? expiresInDays : null;
  const doc = await payload.create({
    collection: 'launchpad-api-tokens',
    overrideAccess: true,
    data: { organisation: organisationId, name: clean, prefix: token.slice(0, 12), tokenHash: hash(token), scopes: valid, expiresAt: days ? new Date(Date.now() + days * 86_400_000).toISOString() : undefined, createdBy: customerId },
  });
  await audit(payload, { action: 'launchpad.token_created', actorType: 'customer', actorId: String(customerId), entity: 'launchpad-api-tokens', entityId: String(doc.id), meta: { name: clean, scopes: valid, expiresInDays: days } });
  return { token, id: doc.id };
}

export async function revokeToken(organisationId: number, customerId: number, id: number) {
  const payload = await getPayloadClient();
  const doc = await payload.findByID({ collection: 'launchpad-api-tokens', id, depth: 0, overrideAccess: true }).catch(() => null);
  const org = doc ? (typeof doc.organisation === 'object' ? doc.organisation.id : doc.organisation) : null;
  if (!doc || org !== organisationId) throw new ProviderError('That token doesn’t exist.');
  if (!doc.revokedAt) await payload.update({ collection: 'launchpad-api-tokens', id, overrideAccess: true, data: { revokedAt: new Date().toISOString() } });
  await audit(payload, { action: 'launchpad.token_revoked', actorType: 'customer', actorId: String(customerId), entity: 'launchpad-api-tokens', entityId: String(id), meta: { name: doc.name } });
}

/** For the REST API / MCP server (milestone 6): the token's organisation and scopes, or null. */
export async function verifyToken(raw: string): Promise<{ organisationId: number; scopes: TokenScope[]; tokenId: number; customerId: number | null; name: string } | null> {
  if (!/^rglp_[A-Za-z0-9]{40}$/.test(raw)) return null;
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-api-tokens', where: { tokenHash: { equals: hash(raw) } }, limit: 1, depth: 0, overrideAccess: true });
  const t = docs[0];
  if (!t || t.revokedAt || (t.expiresAt && new Date(t.expiresAt) < new Date())) return null;
  const organisationId = typeof t.organisation === 'object' ? t.organisation.id : t.organisation;
  const customerId = t.createdBy ? (typeof t.createdBy === 'object' ? t.createdBy.id : t.createdBy) : null;
  // A token only works while the person who made it is still an owner or developer of the account
  if (!customerId) return null;
  const member = await payload.count({ collection: 'memberships', where: { and: [{ organisation: { equals: organisationId } }, { customer: { equals: customerId } }, { role: { in: ['owner', 'developer'] } }] }, overrideAccess: true });
  if (!member.totalDocs) return null;
  // Record use at most once a minute
  if (!t.lastUsedAt || Date.now() - new Date(t.lastUsedAt).getTime() > 60_000) {
    await payload.update({ collection: 'launchpad-api-tokens', id: t.id, overrideAccess: true, data: { lastUsedAt: new Date().toISOString() } }).catch(() => undefined);
  }
  return { organisationId, scopes: (t.scopes ?? []) as TokenScope[], tokenId: t.id, customerId, name: t.name };
}
