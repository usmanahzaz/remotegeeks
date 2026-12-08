import crypto from 'crypto';
import type { Payload } from 'payload';
import type { LaunchpadApp, LaunchpadDeployment } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { decrypt, encrypt } from '@/lib/crypto';
import { getPayload } from 'payload';
import config from '@payload-config';
import { getProvider, ProviderError, type AppSpec, type BuildPack, type DeployStatus } from './provider';
import { oneAtATime, isGone } from '@/lib/db-lock';
import { getEntitlements } from './entitlements';
import { findTemplate } from './templates';
import { BUILD_SITE, BUILD_SITE_LIMITS, isBuildSite, launchpadAppsOf } from './build-sites';

/**
 * Launchpad business logic. Every infrastructure action goes through the DeploymentProvider; our
 * database records the result. Callers (server actions, API, AI tools) check permissions first.
 */

export const appDomain = () => (process.env.LAUNCHPAD_APP_DOMAIN || 'remotegeeks.online').toLowerCase();
const TERMINAL: DeployStatus[] = ['live', 'failed', 'cancelled'];
export const isTerminal = (s: string) => TERMINAL.includes(s as DeployStatus) || s === 'superseded';

/** The database a ready-made app gets is named after the app, so it can be found again when the app is deleted. */
export const templateDbName = (appRef: string) => `${appRef}-db`.slice(0, 40);

export const slugify = (s: string) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'app';
// 5 evenly spread base-36 characters (60 million combinations): a new app practically never gets an address that a
// deleted app (and its visitors, links and webhooks) used before
const shortId = () => Array.from(crypto.randomBytes(5), (b) => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');

// No 'server-only' here: the background worker (instrumentation) imports this module too.
const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export type Actor = { customerId?: number; via: 'user' | 'ai' | 'api' | 'push' | 'system' };

async function log(payload: Payload, actor: Actor, action: string, entity: string, entityId: string | number, meta?: Record<string, unknown>) {
  await audit(payload, { action: `launchpad.${action}`, actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity, entityId: String(entityId), meta: { via: actor.via, ...meta } });
}

export function specOf(app: LaunchpadApp, installationId = '', dockerfile = ''): AppSpec {
  return {
    name: app.ref,
    source: app.source?.kind === 'image' ? { kind: 'image', image: app.source.image ?? '' }
      // Built from a recipe of ours (uploaded files, or a ready-made app). Empty: the recipe stays as it is.
      : app.source?.kind === 'upload' || app.source?.kind === 'template' ? { kind: 'upload', dockerfile }
        : { kind: 'github', repo: app.source?.repo ?? '', branch: app.source?.branch ?? 'main', installationId },
    buildPack: (app.build?.buildPack ?? 'nixpacks') as BuildPack,
    installCommand: app.build?.installCommand,
    buildCommand: app.build?.buildCommand,
    startCommand: app.build?.startCommand,
    rootDirectory: app.build?.rootDirectory,
    dockerfilePath: app.build?.dockerfilePath,
    publishDirectory: app.build?.publishDirectory,
    port: app.network?.port ?? 3000,
    healthCheckPath: app.network?.healthCheckPath,
    autoDeploy: !!app.autoDeploy,
    previews: !!app.previews,
    limits: { cpus: app.limits?.cpus ?? 0.5, memoryMb: app.limits?.memoryMb ?? 512 },
    domains: app.network?.defaultHost ? [app.network.defaultHost] : [],
  };
}

export type CreateAppInput = {
  organisationId: number;
  projectId?: number | null;
  projectName?: string | null;
  name: string;
  source: { kind: 'github'; repo: string; branch: string; installationId: number } | { kind: 'upload'; bundleId: number; template?: string } | { kind: 'template'; template: string };
  build: { framework: string; buildPack: BuildPack; packageManager?: string | null; runtimeVersion?: string | null; installCommand?: string | null; buildCommand?: string | null; startCommand?: string | null; rootDirectory?: string | null; dockerfilePath?: string | null; publishDirectory?: string | null; detected?: Record<string, string> };
  port: number;
  healthCheckPath?: string | null;
  env: { key: string; value: string }[];
  commit?: { sha: string; message: string; author: string } | null;
  /** Runs once the app exists on the server and before its first deployment starts. */
  beforeFirstDeploy?: (app: LaunchpadApp) => Promise<void>;
};

/** Creates the project (if new) and the app, saves variables, then starts the first deployment. */
export async function createApp(input: CreateAppInput, actor: Actor) {
  const payload = await getPayloadClient();
  const provider = getProvider();
  const ent = await getEntitlements(input.organisationId);
  // A Build site is paid for by the Build plan, which checks its own live-site allowance before calling this
  const buildSite = input.source.kind === 'upload' && input.source.template === BUILD_SITE;
  const count = await payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(input.organisationId), overrideAccess: true });
  if (!buildSite && count.totalDocs >= ent.maxApps) throw new ProviderError(`Your plan allows ${ent.maxApps} app${ent.maxApps === 1 ? '' : 's'}. Delete an app or upgrade to add more.`);

  let project = input.projectId
    ? await payload.findByID({ collection: 'launchpad-projects', id: input.projectId, depth: 0, overrideAccess: true })
    : null;
  if (project && idOf(project.organisation) !== input.organisationId) throw new ProviderError('That project belongs to another account.');
  if (!project) {
    const name = (input.projectName || input.name).trim().slice(0, 60) || 'My project';
    const { ref } = await provider.createProject(name);
    project = await payload.create({ collection: 'launchpad-projects', overrideAccess: true, data: { organisation: input.organisationId, name, slug: slugify(name), providerRef: ref, createdBy: actor.customerId } });
    await log(payload, actor, 'project_created', 'launchpad-projects', project.id, { name });
  }

  const base = slugify(input.name);
  let ref = `${base}-${shortId()}`;
  for (let i = 0; i < 5 && (await payload.count({ collection: 'launchpad-apps', where: { ref: { equals: ref } }, overrideAccess: true })).totalDocs; i++) ref = `${base}-${shortId()}`;

  // The limit is checked again and the app row created one request at a time per account, so parallel requests can't
  // both see room for "one more"
  const app = await oneAtATime(payload, `lp-apps:${input.organisationId}`, async () => {
    const now = await payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(input.organisationId), overrideAccess: true });
    if (!buildSite && now.totalDocs >= ent.maxApps) throw new ProviderError(`Your plan allows ${ent.maxApps} app${ent.maxApps === 1 ? '' : 's'}. Delete an app or upgrade to add more.`);
    return payload.create({
    collection: 'launchpad-apps',
    overrideAccess: true,
    data: {
      organisation: input.organisationId,
      project: project.id,
      name: input.name.trim().slice(0, 60),
      ref,
      status: 'created',
      source: input.source.kind === 'upload'
        ? { kind: 'upload', bundle: input.source.bundleId, template: input.source.template }
        : input.source.kind === 'template' ? { kind: 'template', template: input.source.template }
        : { kind: 'github', repo: input.source.repo, branch: input.source.branch, installation: input.source.installationId },
      build: { ...input.build, detected: input.build.detected ?? {} },
      network: { port: input.port, healthCheckPath: input.healthCheckPath || '/', defaultHost: `${ref}.${appDomain()}` },
      autoDeploy: input.source.kind === 'github', // uploads have no "push": a new version is a new upload
      previews: false,
      limits: buildSite ? BUILD_SITE_LIMITS : { cpus: ent.cpus, memoryMb: ent.memoryMb },
      createdBy: actor.customerId,
    },
  });
  });

  // Saved first, so a failed setup can be finished later by Redeploy with the same variables
  for (const v of input.env) await upsertEnv(payload, app, v.key, v.value, actor, false);
  try {
    await provisionApp(payload, app);
  } catch (err) {
    await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: { status: 'failed' } });
    throw err;
  }
  if (input.source.kind === 'upload') await payload.update({ collection: 'launchpad-bundles', id: input.source.bundleId, overrideAccess: true, data: { app: app.id } });
  await log(payload, actor, 'app_created', 'launchpad-apps', app.id, input.source.kind === 'upload' ? { ref, source: 'uploaded files' } : input.source.kind === 'template' ? { ref, source: `template ${input.source.template}` } : { ref, repo: input.source.repo, branch: input.source.branch });
  // A ready-made app first gets what it needs to start (its database, its variables); see template-deploy.ts
  if (input.beforeFirstDeploy) {
    try {
      await input.beforeFirstDeploy(app);
    } catch (err) {
      // Half a ready-made app is no use and would hold the plan's app slot: take it away again, so the next try starts clean
      await deleteApp(app.id, { via: 'system' }).catch((e) => console.error('[launchpad] cleanup after a failed template setup', e));
      throw err;
    }
  }
  const deployment = await startDeployment(app.id, actor, { commit: input.commit ?? null });
  return { app, deployment };
}

/** Creates the app on the deployment server and pushes its saved variables. Sets app.providerRef. */
async function provisionApp(payload: Payload, app: LaunchpadApp) {
  const provider = getProvider();
  const project = await payload.findByID({ collection: 'launchpad-projects', id: idOf(app.project), depth: 0, overrideAccess: true });
  const settings = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }).catch(() => null);
  // The engine needs GitHub's own installation number (not our record id) to pull the repository
  const instId = app.source?.installation ? idOf(app.source.installation) : null;
  const inst = instId ? await payload.findByID({ collection: 'launchpad-github-installations', id: instId, depth: 0, overrideAccess: true }).catch(() => null) : null;
  const recipe = app.source?.kind === 'upload' ? (await (await import('./upload-source')).uploadRecipe(payload, app)).dockerfile : app.source?.kind === 'template' ? templateRecipe(app) : '';
  const { ref: providerRef } = await provider.createApplication(project.providerRef ?? '', { ...specOf(app, inst?.installationId ?? '', recipe), serverRef: settings?.defaultServerRef || null });
  await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: { providerRef } });
  app.providerRef = providerRef;
  const vars = await payload.find({ collection: 'launchpad-env-vars', where: { app: { equals: app.id } }, limit: 500, depth: 0, overrideAccess: true });
  if (vars.docs.length) await provider.setEnvironmentVariables(providerRef, vars.docs.filter((v) => v.valueEncrypted).map((v) => ({ key: v.key, value: decrypt(v.valueEncrypted as string), isBuildTime: !!v.isBuildTime })));
}

/** The build recipe of a ready-made app. */
function templateRecipe(app: LaunchpadApp): string {
  const t = findTemplate(app.source?.template ?? '');
  if (t?.kind !== 'app') throw new ProviderError('This app’s template is no longer available. Contact support and we’ll sort it out.', `unknown template ${app.source?.template} on ${app.ref}`);
  return t.recipe();
}

async function upsertEnv(payload: Payload, app: LaunchpadApp, key: string, value: string, actor: Actor, push = true) {
  const existing = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { equals: key } }] }, limit: 1, depth: 0, overrideAccess: true });
  const data = { organisation: idOf(app.organisation), app: app.id, key, valueEncrypted: encrypt(value), updatedBy: actor.customerId };
  if (existing.docs[0]) await payload.update({ collection: 'launchpad-env-vars', id: existing.docs[0].id, overrideAccess: true, data });
  else await payload.create({ collection: 'launchpad-env-vars', overrideAccess: true, data: { ...data, isBuildTime: false, source: 'user' } });
  if (push && app.providerRef) await getProvider().setEnvironmentVariables(app.providerRef, [{ key, value, isBuildTime: false }]);
}

/** Starts a deployment of the app's branch head (or a rollback) and records it. */
export async function startDeployment(appId: number, actor: Actor, opts: { commit?: { sha: string; message: string; author: string } | null; rollbackOf?: LaunchpadDeployment | null } = {}) {
  const payload = await getPayloadClient();
  const provider = getProvider();
  const app = await payload.findByID({ collection: 'launchpad-apps', id: appId, depth: 0, overrideAccess: true });
  if (!app.providerRef) {
    // The first setup failed before the app existed on the server (e.g. a server error): finish it now
    if (app.status !== 'failed') throw new ProviderError('This app isn’t set up yet. Try again in a moment.');
    await provisionApp(payload, app);
  }
  const appRef = app.providerRef as string;
  if (app.status === 'suspended') throw new ProviderError('This app is suspended. Resolve the billing issue to deploy again.');
  if (!opts.rollbackOf && !isBuildSite(app)) {
    // Builds use build minutes: stop at the allowance unless the plan bills overage (Build sites: the Build plan's)
    const { canBuild } = await import('./metering');
    const can = await canBuild(payload, idOf(app.organisation));
    if (!can.ok) throw new ProviderError(can.reason);
  }

  // A newer deployment replaces any that are still running for this app
  const running = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: app.id } }, { status: { in: ['queued', 'building', 'deploying'] } }] }, limit: 20, depth: 0, overrideAccess: true });
  for (const d of running.docs) {
    if (d.providerRef) await provider.cancelDeployment(d.providerRef).catch(() => undefined);
    await payload.update({ collection: 'launchpad-deployments', id: d.id, overrideAccess: true, data: { status: 'superseded', finishedAt: new Date().toISOString() } });
  }

  const rollback = opts.rollbackOf;
  // Uploaded files: the build recipe gets a fresh download link for the current version (links are short-lived),
  // and reflects the current settings (commands, port). Always a full build: the content is what changed.
  let upload: { version: number; sha256: string } | null = null;
  if (app.source?.kind === 'upload' && !rollback) {
    const r = await (await import('./upload-source')).uploadRecipe(payload, app);
    await provider.updateApplication(appRef, { source: { kind: 'upload', dockerfile: r.dockerfile }, port: app.network?.port ?? r.port });
    upload = r.bundle;
    opts = { ...opts, commit: opts.commit ?? { sha: r.bundle.sha256.slice(0, 12), message: `Uploaded files, version ${r.bundle.version}`, author: '' } };
  }
  // Ready-made apps: the recipe is ours, so a deployment always uses the current one (that is how updates reach them)
  if (app.source?.kind === 'template' && !rollback) {
    await provider.updateApplication(appRef, { source: { kind: 'upload', dockerfile: templateRecipe(app) }, port: app.network?.port ?? 80 });
    opts = { ...opts, commit: opts.commit ?? { sha: '', message: `${app.build?.framework ?? 'App'} from the RemoteGeeks template`, author: '' } };
  }
  // Build settings (commands, root directory, …) changed since the last attempt: build from scratch, because the
  // engine otherwise reuses the previous image for the same commit
  const last = (await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true })).docs[0];
  const force = !!upload || (!!app.settingsChangedAt && (!last?.startedAt || app.settingsChangedAt > last.startedAt));
  const { deploymentRef } = rollback?.providerRef ? await provider.rollback(appRef, rollback.providerRef) : await provider.deploy(appRef, { commitSha: opts.commit?.sha, force });
  const trigger = rollback ? 'rollback' : actor.via === 'ai' ? 'ai' : actor.via === 'api' ? 'api' : actor.via === 'push' ? 'push' : 'user';
  const dep = await payload.create({
    collection: 'launchpad-deployments',
    overrideAccess: true,
    data: {
      organisation: idOf(app.organisation),
      app: app.id,
      status: 'queued',
      kind: 'production',
      trigger,
      branch: app.source?.branch,
      commitSha: rollback?.commitSha ?? opts.commit?.sha,
      commitMessage: rollback ? `Rollback to ${rollback.commitSha ?? 'an earlier version'}${rollback.commitMessage ? `: ${rollback.commitMessage}` : ''}` : opts.commit?.message,
      commitAuthor: rollback?.commitAuthor ?? opts.commit?.author,
      triggeredBy: actor.customerId,
      rollbackOf: rollback?.id,
      providerRef: deploymentRef,
      startedAt: new Date().toISOString(),
    },
  });
  if (!app.currentDeployment) await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: { status: 'building' } });
  await log(payload, actor, rollback ? 'rollback_started' : 'deploy_started', 'launchpad-deployments', dep.id, { app: app.ref });
  return dep;
}

/** Brings one deployment (and its app) in line with the engine. Safe to call often. */
export async function syncDeployment(dep: LaunchpadDeployment) {
  if (isTerminal(dep.status) || !dep.providerRef) return dep;
  const payload = await getPayloadClient();
  const info = await getProvider().getDeploymentStatus(dep.providerRef);
  if (info.status === dep.status) return dep;
  const appId = idOf(dep.app);
  const finished = TERMINAL.includes(info.status);
  const durationSec = finished && dep.startedAt ? Math.max(1, Math.round((new Date(info.finishedAt ?? Date.now()).getTime() - new Date(dep.startedAt).getTime()) / 1000)) : undefined;
  const updated = await payload.update({
    collection: 'launchpad-deployments', id: dep.id, overrideAccess: true,
    data: { status: info.status, finishedAt: finished ? info.finishedAt ?? new Date().toISOString() : undefined, durationSec, errorSummary: info.error?.summary, errorHint: info.error?.hint },
  });
  const app = await payload.findByID({ collection: 'launchpad-apps', id: appId, depth: 0, overrideAccess: true });
  if (info.status === 'live') {
    const prevLive = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: appId } }, { status: { equals: 'live' } }, { id: { not_equals: dep.id } }] }, limit: 50, depth: 0, overrideAccess: true });
    for (const p of prevLive.docs) await payload.update({ collection: 'launchpad-deployments', id: p.id, overrideAccess: true, data: { status: 'superseded' } });
    await payload.update({ collection: 'launchpad-apps', id: appId, overrideAccess: true, data: { status: app.status === 'suspended' ? 'suspended' : 'live', currentDeployment: dep.id, lastDeployedAt: new Date().toISOString() } });
  } else if (!app.currentDeployment && app.status !== 'suspended' && app.status !== 'stopped') {
    // Never been live: the app's status follows this deployment. Once live, a failed deploy leaves the old version running.
    const status = info.status === 'queued' ? 'building' : info.status === 'cancelled' ? 'failed' : info.status;
    await payload.update({ collection: 'launchpad-apps', id: appId, overrideAccess: true, data: { status } });
  }
  return updated;
}

/** Refresh an organisation's in-progress deployments (pages showing their status call this before rendering). */
export async function syncOrgDeployments(organisationId: number) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ organisation: { equals: organisationId } }, { status: { in: ['queued', 'building', 'deploying'] } }] }, limit: 50, depth: 0, overrideAccess: true });
  await Promise.all(docs.map((d) => syncDeployment(d).catch((err) => console.error('[launchpad] sync failed', d.id, err))));
}

/** Background: keep deployments nobody is watching up to date (called from the worker tick). */
export async function syncActiveDeployments() {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { status: { in: ['queued', 'building', 'deploying'] } }, limit: 100, depth: 0, overrideAccess: true });
  for (const d of docs) await syncDeployment(d).catch((err) => console.error('[launchpad] sync failed', d.id, err));
}

export async function setAppRunning(appId: number, action: 'start' | 'stop' | 'restart', actor: Actor) {
  const payload = await getPayloadClient();
  const app = await payload.findByID({ collection: 'launchpad-apps', id: appId, depth: 0, overrideAccess: true });
  if (!app.providerRef) throw new ProviderError('This app isn’t set up yet.');
  if (app.status === 'suspended') throw new ProviderError('This app is suspended.');
  if (action !== 'stop' && !app.currentDeployment) throw new ProviderError('Deploy the app first.');
  await getProvider()[action](app.providerRef);
  if (action === 'stop') await payload.update({ collection: 'launchpad-apps', id: appId, overrideAccess: true, data: { status: 'stopped' } });
  if (action === 'start') await payload.update({ collection: 'launchpad-apps', id: appId, overrideAccess: true, data: { status: 'live' } });
  await log(payload, actor, `app_${action}`, 'launchpad-apps', appId, { app: app.ref });
}

export async function cancelDeployment(depId: number, actor: Actor) {
  const payload = await getPayloadClient();
  const dep = await payload.findByID({ collection: 'launchpad-deployments', id: depId, depth: 0, overrideAccess: true });
  if (isTerminal(dep.status)) return dep;
  if (dep.providerRef) await getProvider().cancelDeployment(dep.providerRef);
  const updated = await payload.update({ collection: 'launchpad-deployments', id: depId, overrideAccess: true, data: { status: 'cancelled', finishedAt: new Date().toISOString() } });
  const app = await payload.findByID({ collection: 'launchpad-apps', id: idOf(dep.app), depth: 0, overrideAccess: true });
  if (!app.currentDeployment) await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: { status: 'failed' } });
  await log(payload, actor, 'deploy_cancelled', 'launchpad-deployments', depId, { app: app.ref });
  return updated;
}

export async function deleteApp(appId: number, actor: Actor) {
  const payload = await getPayloadClient();
  const app = await payload.findByID({ collection: 'launchpad-apps', id: appId, depth: 0, overrideAccess: true });
  // Already gone from the engine (removed by hand, or a half-finished setup): deleting it here is still fine
  if (app.providerRef) await getProvider().deleteApplication(app.providerRef).catch((err) => { if (!isGone(err)) throw err; });
  // This month's build time stays counted after the app (and its deployment history) is deleted
  await (await import('./metering')).carryBuildMinutes(payload, app).catch((err) => console.error('[launchpad] carrying build minutes failed', err));
  for (const c of ['launchpad-env-vars', 'launchpad-app-domains', 'launchpad-deployments'] as const) {
    await payload.delete({ collection: c, where: { app: { equals: appId } }, overrideAccess: true });
  }
  // Before the app row goes: the files' records point at it, and lose that link when it is deleted
  if (app.source?.kind === 'upload') await (await import('./upload-source')).deleteBundles(payload, appId).catch((err) => console.error('[launchpad] bundle cleanup failed', err));
  // Its backup list goes; the copies in storage are removed by the backup agent after the plan's number of days
  await (await import('./backups')).forgetAppBackups(payload, appId).catch((err) => console.error('[launchpad] backup records cleanup failed', err));
  // A ready-made app's own database (made with it, named after it) goes with it; other databases are never touched
  if (app.source?.kind === 'template') {
    const own = await payload.find({ collection: 'launchpad-databases', where: { and: [{ organisation: { equals: idOf(app.organisation) } }, { name: { equals: templateDbName(app.ref) } }] }, limit: 5, depth: 0, overrideAccess: true });
    for (const db of own.docs) {
      if (db.providerRef) await getProvider().deleteDatabase(db.providerRef).catch((err) => console.error('[launchpad] template database cleanup failed', err));
      await payload.delete({ collection: 'launchpad-databases', id: db.id, overrideAccess: true });
    }
  }
  await payload.delete({ collection: 'launchpad-apps', id: appId, overrideAccess: true });
  await log(payload, actor, 'app_deleted', 'launchpad-apps', appId, { app: app.ref, repo: app.source?.repo });
}

export { upsertEnv };
