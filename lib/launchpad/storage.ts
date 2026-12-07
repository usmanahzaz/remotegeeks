import crypto from 'crypto';
import type { Payload } from 'payload';
import { getEntitlements } from './entitlements';

/**
 * Disk limits for Launchpad accounts.
 *
 * Every app gets a persistent /data volume; databases keep their own volumes. On each app server a small agent
 * (ops/launchpad-storage-agent) puts every customer volume into its account's XFS project quota the moment Docker
 * creates it, so an account can never write more than its plan allows (Starter 5 GB, Pro 50 GB…), whatever its apps
 * do. Everything else a container writes is capped at 1 GB by Docker (overlay2.size) and reset on each deploy.
 * The agent only calls out to Launchpad (no open ports): it reads the desired quotas here and reports usage back.
 */

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/* ---------------- Agent authentication ----------------
 * The agent proves which server it runs on with a Google-signed identity token from the Compute Engine metadata
 * server (no shared secret to create, copy or leak). We check Google's signature, that the token was issued for
 * this site, and that it comes from an allowed server in our Google Cloud project. A shared secret
 * (LAUNCHPAD_STORAGE_AGENT_SECRET) is still accepted for app servers outside Google Cloud.
 */

type Jwk = { kid: string; n: string; e: string; kty: string; alg?: string };
type GceClaims = { iss?: string; aud?: string; exp?: number; iat?: number; google?: { compute_engine?: { project_id?: string; instance_name?: string; zone?: string } } };

let jwks: { at: number; keys: Jwk[] } | null = null;
async function googleKeys(): Promise<Jwk[]> {
  if (jwks && Date.now() - jwks.at < 60 * 60_000) return jwks.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Google certs ${r.status}`);
  jwks = { at: Date.now(), keys: ((await r.json()) as { keys: Jwk[] }).keys };
  return jwks.keys;
}

export const agentProject = () => process.env.LAUNCHPAD_AGENT_GCP_PROJECT || 'remotegeeks-launchpad';
export const agentInstances = () => (process.env.LAUNCHPAD_AGENT_INSTANCES || 'lp-app-1').split(',').map((x) => x.trim()).filter(Boolean);

/** Verifies a Compute Engine identity token (format=full). Returns the server name, or null. */
export async function verifyServerIdentity(token: string, audience: string | string[], opts: { now?: number; keys?: () => Promise<Jwk[]> } = {}): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header: { alg?: string; kid?: string }, claims: GceClaims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch { return null; }
  if (header.alg !== 'RS256' || !header.kid) return null;
  const jwk = (await (opts.keys ?? googleKeys)()).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = crypto.createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' });
  if (!crypto.createVerify('RSA-SHA256').update(`${parts[0]}.${parts[1]}`).verify(key, Buffer.from(parts[2], 'base64url'))) return null;
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss ?? '')) return null;
  if (!claims.aud || !(Array.isArray(audience) ? audience : [audience]).includes(claims.aud)) return null;
  if (!claims.exp || claims.exp < now - 30 || (claims.iat ?? 0) > now + 300) return null;
  const ce = claims.google?.compute_engine;
  if (!ce || ce.project_id !== agentProject() || !ce.instance_name || !agentInstances().includes(ce.instance_name)) return null;
  return ce.instance_name;
}

/** Constant-time compare of two strings as bytes (never throws on a length or encoding mismatch). */
export function sameSecret(got: string, expected: string): boolean {
  const a = Buffer.from(got, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * The addresses an agent's identity token may be issued for: this site and its portal and www addresses, taken from
 * our own configuration. Never from the request's Host or X-Forwarded-Host, which a caller controls.
 */
export function agentAudiences(): string[] {
  const site = (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '');
  const out = new Set<string>([site]);
  try {
    const u = new URL(site);
    const bare = u.hostname.replace(/^www\./, '');
    for (const h of [bare, `www.${bare}`, `portal.${bare}`]) out.add(`${u.protocol}//${h}${u.port ? `:${u.port}` : ''}`);
  } catch { /* keep the site address only */ }
  if (process.env.PORTAL_URL) out.add(process.env.PORTAL_URL.replace(/\/$/, ''));
  return [...out];
}

/**
 * The agent's Authorization header: a Google identity token for this site, or the optional shared secret.
 *
 * The identity token proves "a process on our app server" only while customer containers cannot reach the server's
 * metadata service: ops/launchpad-metadata-guard blocks that and must be installed on every app server. Setting
 * LAUNCHPAD_AGENT_REQUIRE_SECRET=true refuses identity tokens and accepts only the shared secret.
 */
export async function agentAuthorised(header: string | null, audience: string | string[] = agentAudiences()): Promise<boolean> {
  const got = (header ?? '').replace(/^Bearer\s+/i, '');
  if (!got) return false;
  const expected = process.env.LAUNCHPAD_STORAGE_AGENT_SECRET ?? '';
  if (expected.length >= 32 && sameSecret(got, expected)) return true;
  if (process.env.LAUNCHPAD_AGENT_REQUIRE_SECRET === 'true') return false;
  if (got.split('.').length !== 3) return false;
  try {
    return !!(await verifyServerIdentity(got, audience));
  } catch (err) {
    console.error('[launchpad] agent identity check failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

export type StorageAccount = { org: number; quotaGb: number; resources: string[] };

/** Desired state for the agent: every account with apps or databases, its quota and its engine resource IDs. */
export async function desiredStorage(payload: Payload): Promise<{ environment: string; accounts: StorageAccount[] }> {
  const [apps, dbs] = await Promise.all([
    payload.find({ collection: 'launchpad-apps', where: { providerRef: { exists: true } }, limit: 5000, depth: 0, overrideAccess: true, select: { organisation: true, providerRef: true } }),
    payload.find({ collection: 'launchpad-databases', where: { providerRef: { exists: true } }, limit: 5000, depth: 0, overrideAccess: true, select: { organisation: true, providerRef: true } }),
  ]);
  const byOrg = new Map<number, string[]>();
  for (const r of [...apps.docs, ...dbs.docs]) {
    if (!r.providerRef) continue;
    const org = idOf(r.organisation);
    byOrg.set(org, [...(byOrg.get(org) ?? []), r.providerRef]);
  }
  const accounts: StorageAccount[] = [];
  for (const [org, resources] of byOrg) {
    const ent = await getEntitlements(org);
    accounts.push({ org, quotaGb: Math.max(0, ent.storageGb), resources });
  }
  return { environment: process.env.COOLIFY_ENVIRONMENT || 'production', accounts };
}

export type StorageReport = { org: number; quotaGb: number; usedBytes: number; volumes?: string[] };

/** Saves what the agent applied and measured. Unknown organisations are ignored. */
export async function saveStorageReport(payload: Payload, reports: StorageReport[]) {
  let saved = 0;
  for (const r of reports.slice(0, 5000)) {
    if (!Number.isInteger(r.org) || r.org <= 0) continue;
    const data = { quotaGb: Number(r.quotaGb) || 0, usedBytes: Math.max(0, Math.round(Number(r.usedBytes) || 0)), volumes: (r.volumes ?? []).slice(0, 100), reportedAt: new Date().toISOString() };
    const existing = await payload.find({ collection: 'launchpad-storage', where: { organisation: { equals: r.org } }, limit: 1, depth: 0, overrideAccess: true });
    try {
      if (existing.docs[0]) await payload.update({ collection: 'launchpad-storage', id: existing.docs[0].id, overrideAccess: true, data });
      else await payload.create({ collection: 'launchpad-storage', overrideAccess: true, data: { organisation: r.org, ...data } });
      saved++;
    } catch { /* organisation deleted meanwhile */ }
  }
  return saved;
}

/** Disk used / allowed for one account, for the portal (null until the agent has reported). */
export async function storageFor(payload: Payload, org: number) {
  const { docs } = await payload.find({ collection: 'launchpad-storage', where: { organisation: { equals: org } }, limit: 1, depth: 0, overrideAccess: true });
  const d = docs[0];
  return d ? { usedBytes: d.usedBytes ?? 0, quotaGb: d.quotaGb ?? 0, reportedAt: d.reportedAt ?? null } : null;
}
