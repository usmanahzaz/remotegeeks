import { getPayload } from 'payload';
import config from '@payload-config';
import type { LaunchpadApp, LaunchpadDatabase } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { decrypt, encrypt } from '@/lib/crypto';
import { getProvider, ProviderError, type DatabaseConnection, type DatabaseEngine } from './provider';
import { getEntitlements } from './entitlements';
import { specOf, slugify } from './service';
import { oneAtATime, isGone } from '@/lib/db-lock';

/**
 * Variables, app settings and databases. Callers have already checked the customer may change this app.
 * Secret values are only ever decrypted here, on the server, and never logged.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
export const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const RESERVED = new Set(['PORT']);

type Actor = { customerId?: number; via?: string };
const who = (a: Actor) => ({ actorType: a.customerId ? ('customer' as const) : ('system' as const), actorId: a.customerId ? String(a.customerId) : undefined });

/* ---------------- Variables ---------------- */

export type EnvRow = { id: number; key: string; isBuildTime: boolean; source: string; updatedAt: string };

export async function listEnv(appId: number): Promise<EnvRow[]> {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-env-vars', where: { app: { equals: appId } }, sort: 'key', limit: 500, depth: 0, overrideAccess: true });
  return docs.map((d) => ({ id: d.id, key: d.key, isBuildTime: !!d.isBuildTime, source: d.source ?? 'user', updatedAt: d.updatedAt }));
}

export async function revealEnv(appId: number, key: string, actor: Actor): Promise<string> {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: appId } }, { key: { equals: key } }] }, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  if (!docs[0]?.valueEncrypted) throw new ProviderError('That variable doesn’t exist.');
  await audit(payload, { action: 'launchpad.env_revealed', ...who(actor), entity: 'launchpad-env-vars', entityId: String(docs[0].id), meta: { key } });
  return decrypt(docs[0].valueEncrypted);
}

/** Parses KEY=value lines (.env format). Comments and blank lines are ignored; quotes are stripped. */
export function parseDotEnv(text: string): { vars: { key: string; value: string }[]; errors: string[] } {
  const vars: { key: string; value: string }[] = [];
  const errors: string[] = [];
  // Plain string handling, no backtracking patterns: a crafted line can't make this slow (it runs on untrusted files)
  text.split(/\r?\n/).forEach((raw, i) => {
    if (raw.length > 33_000) return errors.push(`Line ${i + 1}: too long (32 KB maximum)`);
    let line = raw.trim();
    if (!line || line.startsWith('#')) return;
    if (line.startsWith('export ') || line.startsWith('export\t')) line = line.slice(7).trimStart();
    const eq = line.indexOf('=');
    if (eq <= 0) return errors.push(`Line ${i + 1}: expected NAME=value`);
    const key = line.slice(0, eq).trim();
    if (!ENV_KEY.test(key)) return errors.push(`Line ${i + 1}: “${key.slice(0, 60)}” isn’t a valid name`);
    let v = line.slice(eq + 1).trim();
    const m = [key, key, v] as const;
    if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1).split('\\n').join('\n').split('\\"').join('"');
    else if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1);
    else { const hash = v.search(/\s#/); if (hash >= 0) v = v.slice(0, hash).trimEnd(); }
    const existing = vars.findIndex((x) => x.key === m[1]);
    if (existing >= 0) vars.splice(existing, 1);
    vars.push({ key: m[1], value: v });
  });
  return { vars, errors };
}

/**
 * Sets variables (adds or replaces) and optionally deletes others. Saved in our database (encrypted)
 * and pushed to the engine. Takes effect on the next deploy.
 */
export async function setEnv(app: LaunchpadApp, set: { key: string; value: string; isBuildTime?: boolean }[], remove: string[], actor: Actor) {
  const payload = await getPayloadClient();
  for (const v of set) {
    if (!ENV_KEY.test(v.key)) throw new ProviderError(`“${v.key}” isn’t a valid variable name. Use letters, numbers and underscores, not starting with a number.`);
    if (RESERVED.has(v.key)) throw new ProviderError(`${v.key} is set by Launchpad from the app’s port (Networking).`);
    if (v.value.length > 32_000) throw new ProviderError(`The value for ${v.key} is too long (32 KB maximum).`);
  }
  const total = await payload.count({ collection: 'launchpad-env-vars', where: { app: { equals: app.id } }, overrideAccess: true });
  if (total.totalDocs + set.length > 300) throw new ProviderError('An app can have up to 300 variables.');

  for (const v of set) {
    const existing = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { equals: v.key } }] }, limit: 1, depth: 0, overrideAccess: true });
    const data = { valueEncrypted: encrypt(v.value), isBuildTime: !!v.isBuildTime, updatedBy: actor.customerId };
    if (existing.docs[0]) await payload.update({ collection: 'launchpad-env-vars', id: existing.docs[0].id, overrideAccess: true, data: { ...data, source: 'user' } });
    else await payload.create({ collection: 'launchpad-env-vars', overrideAccess: true, data: { organisation: idOf(app.organisation), app: app.id, key: v.key, source: 'user', ...data } });
  }
  if (remove.length) await payload.delete({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { in: remove } }] }, overrideAccess: true });
  if (remove.length && app.providerRef) await getProvider().deleteEnvironmentVariables(app.providerRef, remove);
  if (app.providerRef && set.length) await getProvider().setEnvironmentVariables(app.providerRef, set.map((v) => ({ key: v.key, value: v.value, isBuildTime: !!v.isBuildTime })));
  await audit(payload, { action: 'launchpad.env_changed', ...who(actor), entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref, set: set.map((v) => v.key), removed: remove, via: actor.via ?? 'user' } });
}

/** True when variables or settings changed after the live deployment started (shows "Redeploy to apply"). */
export async function needsRedeploy(app: LaunchpadApp): Promise<boolean> {
  const payload = await getPayloadClient();
  // Compare with the live deployment, or (never live yet) the latest attempt
  const dep = app.currentDeployment
    ? typeof app.currentDeployment === 'object' ? app.currentDeployment : await payload.findByID({ collection: 'launchpad-deployments', id: app.currentDeployment, depth: 0, overrideAccess: true }).catch(() => null)
    : (await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true })).docs[0];
  if (!dep?.startedAt) return false;
  const since = dep.startedAt;
  const changed = await payload.count({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { updatedAt: { greater_than: since } }] }, overrideAccess: true });
  const settingsChanged = !!app.settingsChangedAt && app.settingsChangedAt > since;
  return changed.totalDocs > 0 || settingsChanged;
}

/* ---------------- Settings ---------------- */

export type SettingsInput = {
  branch?: string; installCommand?: string; buildCommand?: string; startCommand?: string; rootDirectory?: string; dockerfilePath?: string;
  publishDirectory?: string; autoDeploy?: boolean; previews?: boolean; port?: number; healthCheckPath?: string;
};

export async function updateSettings(app: LaunchpadApp, input: SettingsInput, actor: Actor) {
  const payload = await getPayloadClient();
  const ent = await getEntitlements(idOf(app.organisation));
  const clip = (s: string | undefined, n = 500) => (s === undefined ? undefined : s.trim().slice(0, n) || null);
  if (input.port !== undefined && !(Number.isInteger(input.port) && input.port >= 1 && input.port <= 65535)) throw new ProviderError('Enter a port between 1 and 65535.');
  if (input.rootDirectory !== undefined && (!/^\/?[\w./-]*$/.test(input.rootDirectory) || input.rootDirectory.includes('..'))) throw new ProviderError('The root directory should look like / or /apps/web.');
  if (input.healthCheckPath !== undefined && !/^\/[\w./?=&%-]*$/.test(input.healthCheckPath.trim() || '/')) throw new ProviderError('The health check path should start with /, like /health.');
  if (input.previews && !ent.previewDeploys) throw new ProviderError('Preview deployments are included on higher plans.');
  if (input.branch !== undefined && !/^[\w./-]{1,200}$/.test(input.branch)) throw new ProviderError('That branch name isn’t valid.');
  for (const v of [input.dockerfilePath, input.publishDirectory]) {
    if (v && v.trim() && (!/^\/?[\w./-]{1,200}$/.test(v.trim()) || v.includes('..'))) throw new ProviderError('Paths can only contain letters, numbers, dots, dashes, underscores and slashes.');
  }
  if (input.installCommand !== undefined || input.buildCommand !== undefined || input.startCommand !== undefined) {
    const { checkAbuse } = await import('./abuse');
    const abuse = await checkAbuse({ organisationId: idOf(app.organisation), repo: app.source?.repo, where: 'settings', texts: [input.installCommand, input.buildCommand, input.startCommand] });
    if (abuse) throw new ProviderError(abuse);
  }

  const data = {
    source: input.branch !== undefined ? { ...app.source, branch: input.branch } : undefined,
    build: {
      ...app.build,
      ...(input.installCommand !== undefined && { installCommand: clip(input.installCommand) }),
      ...(input.buildCommand !== undefined && { buildCommand: clip(input.buildCommand) }),
      ...(input.startCommand !== undefined && { startCommand: clip(input.startCommand) }),
      ...(input.rootDirectory !== undefined && { rootDirectory: input.rootDirectory.startsWith('/') ? input.rootDirectory : `/${input.rootDirectory}` }),
      ...(input.dockerfilePath !== undefined && { dockerfilePath: clip(input.dockerfilePath, 200) }),
      ...(input.publishDirectory !== undefined && { publishDirectory: clip(input.publishDirectory, 200) }),
    },
    network: {
      ...app.network,
      ...(input.port !== undefined && { port: input.port }),
      ...(input.healthCheckPath !== undefined && { healthCheckPath: input.healthCheckPath.trim() || '/' }),
    },
    ...(input.autoDeploy !== undefined && { autoDeploy: input.autoDeploy }),
    ...(input.previews !== undefined && { previews: input.previews }),
    settingsChangedAt: new Date().toISOString(),
  };
  const updated = await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) });
  if (updated.providerRef) await getProvider().updateApplication(updated.providerRef, specOf(updated));
  await audit(payload, { action: 'launchpad.settings_changed', ...who(actor), entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref, changed: Object.keys(input), via: actor.via ?? 'user' } });
  return updated;
}

/* ---------------- Databases ---------------- */

const ENV_FOR: Record<DatabaseEngine, string> = { postgresql: 'DATABASE_URL', mysql: 'DATABASE_URL', redis: 'REDIS_URL' };

export async function createDatabase(projectId: number, engine: DatabaseEngine, name: string, actor: Actor) {
  const payload = await getPayloadClient();
  const project = await payload.findByID({ collection: 'launchpad-projects', id: projectId, depth: 0, overrideAccess: true });
  const orgId = idOf(project.organisation);
  const ent = await getEntitlements(orgId);
  if (!['postgresql', 'mysql', 'redis'].includes(engine)) throw new ProviderError('Choose PostgreSQL, MySQL or Redis.');
  const clean = slugify(name || engine).slice(0, 40);
  // Limit checked and row created one request at a time per account (parallel requests can't both get "the last one")
  const db = await oneAtATime(payload, `lp-dbs:${orgId}`, async () => {
    const count = await payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: orgId } }, overrideAccess: true });
    if (count.totalDocs >= ent.maxDatabases) throw new ProviderError(`Your plan includes ${ent.maxDatabases} database${ent.maxDatabases === 1 ? '' : 's'}. Delete one or upgrade to add more.`);
    return payload.create({ collection: 'launchpad-databases', overrideAccess: true, data: { organisation: orgId, project: projectId, name: clean, engine, status: 'creating' } });
  });
  try {
    const settings = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }).catch(() => null);
    const { ref } = await getProvider().createDatabase(project.providerRef ?? '', { engine, name: clean, serverRef: settings?.defaultServerRef || null });
    // Recorded straight away, so a failure below never leaves a database on the server that we don't know about
    await payload.update({ collection: 'launchpad-databases', id: db.id, overrideAccess: true, data: { providerRef: ref } });
    const conn = await getProvider().getDatabaseConnectionInfo(ref);
    await payload.update({ collection: 'launchpad-databases', id: db.id, overrideAccess: true, data: { providerRef: ref, status: 'running', connectionEncrypted: encrypt(JSON.stringify(conn)) } });
  } catch (err) {
    await payload.update({ collection: 'launchpad-databases', id: db.id, overrideAccess: true, data: { status: 'failed' } });
    throw err;
  }
  await audit(payload, { action: 'launchpad.database_created', ...who(actor), entity: 'launchpad-databases', entityId: String(db.id), meta: { engine, name: clean, project: project.name } });
  return db;
}

export async function connectionInfo(db: LaunchpadDatabase): Promise<DatabaseConnection | null> {
  const payload = await getPayloadClient();
  const full = await payload.findByID({ collection: 'launchpad-databases', id: db.id, depth: 0, overrideAccess: true, showHiddenFields: true });
  return full.connectionEncrypted ? (JSON.parse(decrypt(full.connectionEncrypted)) as DatabaseConnection) : null;
}

/** Connects a database to an app: its connection string is added as DATABASE_URL / REDIS_URL. */
export async function linkDatabase(db: LaunchpadDatabase, app: LaunchpadApp, link: boolean, actor: Actor) {
  const payload = await getPayloadClient();
  if (idOf(db.project) !== idOf(app.project)) throw new ProviderError('A database can only be connected to apps in the same project.');
  const key = ENV_FOR[db.engine as DatabaseEngine];
  const linked = new Set((db.linkedApps ?? []).map(idOf));
  if (link) {
    const conn = await connectionInfo(db);
    if (!conn) throw new ProviderError('The database isn’t ready yet.');
    const existing = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { equals: key } }] }, limit: 1, depth: 0, overrideAccess: true });
    if (existing.docs[0] && existing.docs[0].source !== 'database') throw new ProviderError(`This app already has its own ${key}. Remove it in Variables first, so we don’t overwrite it.`);
    const data = { valueEncrypted: encrypt(conn.internalUrl), source: 'database' as const, updatedBy: actor.customerId };
    if (existing.docs[0]) await payload.update({ collection: 'launchpad-env-vars', id: existing.docs[0].id, overrideAccess: true, data });
    else await payload.create({ collection: 'launchpad-env-vars', overrideAccess: true, data: { organisation: idOf(app.organisation), app: app.id, key, isBuildTime: false, ...data } });
    if (app.providerRef) await getProvider().setEnvironmentVariables(app.providerRef, [{ key, value: conn.internalUrl, isBuildTime: false }]);
    linked.add(app.id);
  } else {
    await payload.delete({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { equals: key } }, { source: { equals: 'database' } }] }, overrideAccess: true });
    if (app.providerRef) await getProvider().deleteEnvironmentVariables(app.providerRef, [key]);
    linked.delete(app.id);
  }
  await payload.update({ collection: 'launchpad-databases', id: db.id, overrideAccess: true, data: { linkedApps: [...linked] } });
  await audit(payload, { action: link ? 'launchpad.database_linked' : 'launchpad.database_unlinked', ...who(actor), entity: 'launchpad-databases', entityId: String(db.id), meta: { app: app.ref, key } });
}

export async function deleteDatabase(db: LaunchpadDatabase, actor: Actor) {
  const payload = await getPayloadClient();
  for (const appId of (db.linkedApps ?? []).map(idOf)) {
    const app = await payload.findByID({ collection: 'launchpad-apps', id: appId, depth: 0, overrideAccess: true }).catch(() => null);
    if (app) await linkDatabase(db, app, false, actor);
  }
  if (db.providerRef) await getProvider().deleteDatabase(db.providerRef).catch((err) => { if (!isGone(err)) throw err; }); // already gone is fine
  await payload.delete({ collection: 'launchpad-databases', id: db.id, overrideAccess: true });
  await audit(payload, { action: 'launchpad.database_deleted', ...who(actor), entity: 'launchpad-databases', entityId: String(db.id), meta: { name: db.name, engine: db.engine } });
}
