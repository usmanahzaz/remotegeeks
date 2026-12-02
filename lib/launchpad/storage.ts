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

/** Bearer token check for the agent (LAUNCHPAD_STORAGE_AGENT_SECRET, 32+ characters). */
export function agentAuthorised(header: string | null): boolean {
  const expected = process.env.LAUNCHPAD_STORAGE_AGENT_SECRET ?? '';
  const got = (header ?? '').replace(/^Bearer\s+/i, '');
  if (expected.length < 32 || got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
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
