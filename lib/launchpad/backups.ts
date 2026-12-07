import { sql } from '@payloadcms/db-postgres';
import crypto from 'crypto';
import type { Payload } from 'payload';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { LaunchpadApp, LaunchpadBackup } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { decrypt, encrypt } from '@/lib/crypto';
import { getEntitlements } from './entitlements';
import { ProviderError } from './provider';
import type { Actor } from './service';

/**
 * Backups (agent side: ops/launchpad-backup-agent). The agent on the app server asks what to back up, copies each
 * app's saved folder plus a dump of its databases into the account's own encrypted repository in cloud storage on the
 * plan's schedule, keeps them for the plan's number of days, and reports the list back. Restores asked for in the
 * portal are queued here and carried out by the agent, which first takes a copy of the current state so a restore can
 * be undone.
 *
 * No 'server-only': the agent API route and scripts load this.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export type BackupKind = 'scheduled' | 'before-restore' | 'manual';
export type AgentDb = { ref: string; engine: 'postgresql' | 'mysql' };
export type AgentApp = { ref: string; name: string; databases: AgentDb[] };
export type AgentAccount = { org: number; key: string; keepDays: number; everyHours: number; apps: AgentApp[] };
export type AgentJob = { id: number; org: number; app: string; snapshot: string };
export type Desired = { environment: string; accounts: AgentAccount[]; jobs: AgentJob[] };

/** The key an account's backups are encrypted with: made once, kept encrypted with our own key. */
export async function backupKey(payload: Payload, org: number): Promise<string> {
  const { docs } = await payload.find({ collection: 'launchpad-storage', where: { organisation: { equals: org } }, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  const existing = docs[0]?.backupKeyEncrypted;
  if (existing) return decrypt(existing);
  const key = crypto.randomBytes(32).toString('base64url');
  // overrideAccess: the field can't be changed through the API, only set here, once
  if (docs[0]) await payload.update({ collection: 'launchpad-storage', id: docs[0].id, overrideAccess: true, data: { backupKeyEncrypted: encrypt(key) } });
  else await payload.create({ collection: 'launchpad-storage', overrideAccess: true, data: { organisation: org, backupKeyEncrypted: encrypt(key) } });
  return key;
}

/**
 * What the agent should do now: every account with apps (or with backups from earlier), its key, how long to keep
 * backups and how often to make them, each app with the databases connected to it, and the restores waiting.
 * An account whose plan has no backups (or is suspended) gets keepDays 0: nothing new is made and nothing is removed.
 */
export async function desiredBackups(payload: Payload): Promise<Desired> {
  const [apps, dbs, keyed, queued] = await Promise.all([
    payload.find({ collection: 'launchpad-apps', where: { providerRef: { exists: true } }, limit: 5000, depth: 0, overrideAccess: true, select: { organisation: true, providerRef: true, name: true, status: true } }),
    payload.find({ collection: 'launchpad-databases', where: { and: [{ providerRef: { exists: true } }, { engine: { in: ['postgresql', 'mysql'] } }] }, limit: 5000, depth: 0, overrideAccess: true, select: { organisation: true, providerRef: true, engine: true, linkedApps: true } }),
    payload.find({ collection: 'launchpad-storage', where: { backupKeyEncrypted: { exists: true } }, limit: 5000, depth: 0, overrideAccess: true, showHiddenFields: true, select: { organisation: true } }),
    payload.find({ collection: 'launchpad-backup-jobs', where: { status: { in: ['queued', 'running'] } }, limit: 100, depth: 1, overrideAccess: true }),
  ]);
  const byOrg = new Map<number, AgentApp[]>();
  for (const a of apps.docs) {
    if (!a.providerRef) continue;
    const org = idOf(a.organisation);
    const databases = dbs.docs.filter((d) => d.providerRef && (d.linkedApps ?? []).map(idOf).includes(a.id)).map((d) => ({ ref: d.providerRef as string, engine: d.engine as AgentDb['engine'] }));
    byOrg.set(org, [...(byOrg.get(org) ?? []), { ref: a.providerRef, name: a.name, databases }]);
  }
  for (const k of keyed.docs) if (!byOrg.has(idOf(k.organisation))) byOrg.set(idOf(k.organisation), []);
  const accounts: AgentAccount[] = [];
  for (const [org, list] of byOrg) {
    const ent = await getEntitlements(org);
    const on = ent.state !== 'suspended' && ent.state !== 'none' && ent.backupDays > 0;
    accounts.push({ org, key: await backupKey(payload, org), keepDays: on ? ent.backupDays : 0, everyHours: Math.min(24, Math.max(1, ent.backupEveryHours || 24)), apps: list });
  }
  const jobs: AgentJob[] = queued.docs.flatMap((j) => {
    const app = typeof j.app === 'object' && j.app ? (j.app as LaunchpadApp) : null;
    return app?.providerRef ? [{ id: j.id, org: idOf(j.organisation), app: app.providerRef, snapshot: j.snapshotId }] : [];
  });
  return { environment: process.env.COOLIFY_ENVIRONMENT || 'production', accounts, jobs };
}

export type ReportedSnapshot = { id: string; time: string; kind?: BackupKind; sizeBytes?: number; files?: boolean; databases?: number };

/**
 * The agent's current list of backups for one app: new ones are added, ones it no longer has (past the plan's
 * number of days) are removed. Reports for apps that no longer exist, or belong to another account, are ignored.
 */
export async function saveBackupList(payload: Payload, r: { org: number; app: string; snapshots: ReportedSnapshot[] }) {
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ providerRef: { equals: String(r.app) } }, { organisation: { equals: Number(r.org) } }] }, limit: 1, depth: 0, overrideAccess: true });
  const app = docs[0];
  if (!app) return { saved: 0, removed: 0 };
  const have = await payload.find({ collection: 'launchpad-backups', where: { app: { equals: app.id } }, limit: 1000, depth: 0, overrideAccess: true });
  const known = new Map(have.docs.map((d) => [d.snapshotId, d]));
  const wanted = new Set<string>();
  let saved = 0;
  for (const s of (r.snapshots ?? []).slice(0, 1000)) {
    if (!/^[a-f0-9]{8,64}$/.test(String(s.id)) || Number.isNaN(Date.parse(s.time))) continue;
    wanted.add(s.id);
    if (known.has(s.id)) continue;
    await payload.create({
      collection: 'launchpad-backups', overrideAccess: true,
      data: {
        organisation: idOf(app.organisation), app: app.id, snapshotId: s.id, takenAt: new Date(s.time).toISOString(),
        kind: (['scheduled', 'before-restore', 'manual'] as const).includes(s.kind as BackupKind) ? s.kind : 'scheduled',
        sizeBytes: Math.max(0, Math.round(Number(s.sizeBytes) || 0)), files: s.files !== false, databases: Math.max(0, Math.round(Number(s.databases) || 0)),
      },
    });
    saved++;
  }
  let removed = 0;
  for (const [id, d] of known) {
    if (wanted.has(id)) continue;
    // A backup a restore still points at stays listed until that restore has finished
    const busy = await payload.count({ collection: 'launchpad-backup-jobs', where: { and: [{ backup: { equals: d.id } }, { status: { in: ['queued', 'running'] } }] }, overrideAccess: true });
    if (busy.totalDocs) continue;
    await payload.delete({ collection: 'launchpad-backup-jobs', where: { backup: { equals: d.id } }, overrideAccess: true });
    await payload.delete({ collection: 'launchpad-backups', id: d.id, overrideAccess: true });
    removed++;
  }
  return { saved, removed };
}

/** The agent's progress on a restore. */
export async function saveJobUpdate(payload: Payload, r: { job: number; status: 'running' | 'done' | 'failed'; error?: string }) {
  const job = await payload.findByID({ collection: 'launchpad-backup-jobs', id: Number(r.job), depth: 0, overrideAccess: true }).catch(() => null);
  if (!job || job.status === 'done' || job.status === 'failed') return false;
  const now = new Date().toISOString();
  const status = (['running', 'done', 'failed'] as const).includes(r.status) ? r.status : 'failed';
  await payload.update({
    collection: 'launchpad-backup-jobs', id: job.id, overrideAccess: true,
    data: { status, ...(status === 'running' ? { startedAt: now } : { finishedAt: now }), ...(status === 'failed' ? { error: String(r.error ?? 'The restore didn’t finish.').slice(0, 300) } : {}) },
  });
  await audit(payload, { action: `launchpad.restore_${status}`, actorType: 'system', entity: 'launchpad-backup-jobs', entityId: String(job.id), meta: { app: idOf(job.app), snapshot: job.snapshotId, ...(r.error ? { error: String(r.error).slice(0, 200) } : {}) } });
  return true;
}

/**
 * Records that the backup agent checked in. Written straight to the database at most every 5 minutes: a normal settings
 * save on every poll (every 20 seconds) added an audit entry and re-rendered the site each time.
 */
export async function agentSeen(payload: Payload) {
  const g = globalThis as { __lpAgentSeenAt?: number };
  if (g.__lpAgentSeenAt && Date.now() - g.__lpAgentSeenAt < 5 * 60_000) return;
  g.__lpAgentSeenAt = Date.now();
  const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle;
  await db.execute(sql`UPDATE launchpad_settings SET backup_agent_seen_at = now()`).catch((err) => console.error('[launchpad] agent check-in not recorded', err));
}

/** Restores never queue twice for one app, and a failed or finished one can be followed by another. */
export async function requestRestore(app: LaunchpadApp, backupId: number, actor: Actor) {
  const payload = await getPayloadClient();
  const backup = await payload.findByID({ collection: 'launchpad-backups', id: backupId, depth: 0, overrideAccess: true }).catch(() => null) as LaunchpadBackup | null;
  if (!backup || idOf(backup.app) !== app.id) throw new ProviderError('That backup isn’t available any more. Reload the page and pick another.');
  if (app.status === 'suspended') throw new ProviderError('This app is suspended. Resolve the billing issue to restore it.');
  const open = await payload.count({ collection: 'launchpad-backup-jobs', where: { and: [{ app: { equals: app.id } }, { status: { in: ['queued', 'running'] } }] }, overrideAccess: true });
  if (open.totalDocs) throw new ProviderError('A restore of this app is already in progress. Wait for it to finish.');
  const job = await payload.create({
    collection: 'launchpad-backup-jobs', overrideAccess: true,
    data: { organisation: idOf(app.organisation), app: app.id, backup: backup.id, snapshotId: backup.snapshotId, takenAt: backup.takenAt, status: 'queued', requestedBy: actor.customerId },
  });
  await audit(payload, { action: 'launchpad.restore_requested', actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref, backup: backup.snapshotId, takenAt: backup.takenAt, via: actor.via } });
  return job;
}

/** For the portal: the app's backups, newest first, and its latest restore. */
export async function backupsFor(app: LaunchpadApp) {
  const payload = await getPayloadClient();
  const [list, jobs, settings] = await Promise.all([
    payload.find({ collection: 'launchpad-backups', where: { app: { equals: app.id } }, sort: '-takenAt', limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'launchpad-backup-jobs', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true }),
    payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }).catch(() => null),
  ]);
  const seen = (settings as { backupAgentSeenAt?: string | null } | null)?.backupAgentSeenAt;
  return { backups: list.docs, lastJob: jobs.docs[0] ?? null, agentRunning: !!seen && Date.now() - new Date(seen).getTime() < 15 * 60_000 };
}

/** When an app is deleted, its backup records go; the copies in storage are removed by the agent after the plan's number of days. */
export async function forgetAppBackups(payload: Payload, appId: number) {
  await payload.delete({ collection: 'launchpad-backup-jobs', where: { app: { equals: appId } }, overrideAccess: true });
  await payload.delete({ collection: 'launchpad-backups', where: { app: { equals: appId } }, overrideAccess: true });
}
