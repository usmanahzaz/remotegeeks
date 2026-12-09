import 'server-only';
import type { Payload } from 'payload';
import type { BuildProject, LaunchpadApp, LaunchpadDeployment } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { checkAbuse } from '@/lib/launchpad/abuse';
import { BUILD_SITE } from '@/lib/launchpad/build-sites';
import { deleteApp, syncDeployment, type Actor } from '@/lib/launchpad/service';
import { createUploadApp, deployNewVersion } from '@/lib/launchpad/uploads';
import { siteProblem } from './site-check';
import { buildEntitlements } from './plans';
import { hasBackend } from './backend';
import { withBadge } from './badge';
import type { Files } from './template';

/**
 * "Go live": the project's current files become a Launchpad app (a Build site, see lib/launchpad/build-sites.ts) at
 * <name>-<id>.remotegeeks.online, or a new version of the one it already has. Launchpad builds it (npm install, vite
 * build) and serves the static files; a site with a database (backend.ts) runs as a Node app with its data in /data.
 */

export class LiveRefusal extends Error {}

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
const isLiveEnv = () => (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() === 'live';

/**
 * How many live sites the account may have: from its Geekie plan (Infinity = unlimited, fair use). Without a plan,
 * staging and local get a test allowance so the builder can be tried; live gets none.
 */
export async function liveAllowance(payload: Payload, organisationId: number): Promise<{ sites: number; none: string }> {
  const ent = await buildEntitlements(payload, organisationId);
  if (ent.plan) return { sites: ent.liveSites, none: 'Your plan doesn’t include live sites. Upgrade to put this one live.' };
  if (!isLiveEnv()) return { sites: 3, none: '' };
  return { sites: 0, none: 'Choose a Geekie plan to put your site live.' };
}

/* ---------- Checks before a site goes online ---------- */

async function checkSite(payload: Payload, project: BuildProject, files: Files): Promise<void> {
  const asked = await payload.find({ collection: 'build-messages', where: { and: [{ project: { equals: project.id } }, { role: { equals: 'user' } }] }, limit: 200, depth: 0, overrideAccess: true, select: { text: true } });
  const organisationId = idOf(project.organisation);
  const problem = siteProblem(files, [project.idea, ...asked.docs.map((m) => m.text)]);
  if (problem) {
    await audit(payload, { action: 'build.live_blocked', actorType: 'system', entity: 'build-projects', entityId: String(project.id), meta: { organisation: organisationId, reason: problem } });
    throw new LiveRefusal(`This site can’t go live: ${problem}. If you think this is a mistake, contact support.`);
  }
  // Launchpad's own list (mining software, phishing kits, the staff blocklist); it records its own blocks
  const abuse = await checkAbuse({ organisationId, repo: `build:${project.name}`, where: 'build-live', texts: Object.values(files) });
  if (abuse) throw new LiveRefusal(abuse.replace('This app can’t be hosted on Launchpad', 'This site can’t go live'));
}

/* ---------- Publishing ---------- */

const g = globalThis as { __rgLiveLocks?: Set<number> };
const locks: Set<number> = (g.__rgLiveLocks ??= new Set<number>());

async function appOf(payload: Payload, project: BuildProject): Promise<LaunchpadApp | null> {
  if (!project.app) return null;
  return payload.findByID({ collection: 'launchpad-apps', id: idOf(project.app), depth: 0, overrideAccess: true }).catch(() => null);
}

/** Puts the project's current version online (first time: a new site; after that: a new version of it). */
const queues = new Map<number | string, Promise<unknown>>();
/** Runs fn after any earlier call for the same key has finished (one app process; enough for the live-site count). */
export function oneAtATime<T>(key: number | string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  void tail.then(() => { if (queues.get(key) === tail) queues.delete(key); });
  return run;
}

export async function publish(payload: Payload, project: BuildProject, actor: Actor): Promise<void> {
  if (!project.version) throw new LiveRefusal('Build your site first.');
  if (locks.has(project.id)) throw new LiveRefusal('Already putting this site live. One moment.');
  locks.add(project.id);
  try {
    const files = (project.files ?? {}) as Files;
    await checkSite(payload, project, files);
    const organisationId = idOf(project.organisation);
    // The live copy carries the "Built with RemoteGeeks" badge on plans that show it (the project's files don't)
    const { badge, database, plan } = await buildEntitlements(payload, organisationId);
    // A database needs a plan that includes one (the staging and local test allowance has none either)
    if (hasBackend(files) && !database) throw new LiveRefusal(plan ? 'This site saves data or has sign-in, which needs the Starter plan or higher. Upgrade to put it live.' : 'This site saves data or has sign-in, which needs the Starter plan or higher. Choose a plan to put it live.');
    const live = badge && files['index.html'] ? { ...files, 'index.html': withBadge(files['index.html']) } : files;
    const bundle = Object.entries(live).map(([path, text]) => ({ path, data: Buffer.from(text, 'utf8') }));
    const existing = await appOf(payload, project);
    if (existing) {
      if (existing.status === 'suspended') throw new LiveRefusal('This site is paused. Contact support to put it back online.');
      await deployNewVersion(existing, bundle, 'ai', actor);
    } else {
      // One new site at a time per account, so two projects going live together can't both pass the count
      await oneAtATime(organisationId, async () => {
        const { sites, none } = await liveAllowance(payload, organisationId);
        if (sites <= 0) throw new LiveRefusal(none);
        const used = await payload.count({ collection: 'launchpad-apps', where: { and: [{ organisation: { equals: organisationId } }, { 'source.template': { equals: BUILD_SITE } }] }, overrideAccess: true });
        if (used.totalDocs >= sites) throw new LiveRefusal(`Your plan includes ${sites} live site${sites === 1 ? '' : 's'}, and ${sites === 1 ? 'it is' : 'they are'} in use. Upgrade to add this one.`);
        const r = await createUploadApp({ organisationId, name: project.name, files: bundle, via: 'ai', template: BUILD_SITE }, actor);
        const made = await payload.find({ collection: 'launchpad-apps', where: { ref: { equals: r.ref } }, limit: 1, depth: 0, overrideAccess: true });
        if (made.docs[0]) await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { app: made.docs[0].id } });
      });
    }
    await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { liveVersion: project.version } });
    await audit(payload, { action: 'build.live', actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'build-projects', entityId: String(project.id), meta: { version: project.version, update: !!existing } });
  } finally {
    locks.delete(project.id);
  }
}

/**
 * Takes the site offline: its Launchpad app (and the files and history behind it) is removed and the address stops
 * working. The project stays; going live again gives it a new address. Used by "Take offline" and "Delete project".
 */
export async function takeOffline(payload: Payload, project: BuildProject, actor: Actor): Promise<boolean> {
  if (!project.app) return false;
  if (locks.has(project.id)) throw new LiveRefusal('Already putting this site live. One moment.');
  locks.add(project.id);
  try {
    const appId = idOf(project.app);
    const app = await appOf(payload, project);
    if (app) await deleteApp(appId, actor);
    await payload.update({ collection: 'build-projects', id: project.id, overrideAccess: true, data: { app: null, liveVersion: null } });
    await audit(payload, { action: 'build.offline', actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'build-projects', entityId: String(project.id), meta: { app: appId, host: app?.network?.defaultHost ?? null } });
    return true;
  } finally {
    locks.delete(project.id);
  }
}

/* ---------- Status (the builder polls this while a site is going live) ---------- */

export type LiveState = {
  /** none: never put live; working: building or starting; live: online; failed: the last attempt didn't work */
  state: 'none' | 'working' | 'live' | 'failed' | 'paused';
  url: string | null;
  /** The project version that is (or is going) live */
  version: number | null;
  /** Shown when the last attempt failed */
  problem: string | null;
  /** working: 'securing' once the site runs and its https certificate is on the way */
  step?: 'securing';
};

const WORKING = ['queued', 'building', 'deploying'];

export async function liveState(payload: Payload, project: BuildProject): Promise<LiveState> {
  let app = await appOf(payload, project);
  if (!app) return { state: 'none', url: null, version: null, problem: null };
  const url = app.network?.defaultHost ? `https://${app.network.defaultHost}` : null;
  const version = project.liveVersion ?? null;
  if (app.status === 'suspended') return { state: 'paused', url, version, problem: 'This site is paused. Contact support.' };
  const last = (await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true })).docs[0] as LaunchpadDeployment | undefined;
  const dep = last && WORKING.includes(last.status) ? await syncDeployment(last).catch(() => last) : last;
  if (dep && WORKING.includes(dep.status)) return { state: 'working', url, version, problem: null };
  // The sync above may have just finished it: read the app again for its current version
  if (dep !== last) app = (await appOf(payload, project)) ?? app;
  if (dep && dep.status === 'failed') {
    // A failed update leaves the previous version online
    return { state: app.currentDeployment ? 'live' : 'failed', url, version, problem: 'The last attempt to go live didn’t work. Try again, or ask the builder to fix any errors in the preview first.' };
  }
  if (!app.currentDeployment) return { state: 'failed', url, version, problem: 'Your site didn’t start. Try again in a moment.' };
  // A new address gets its https certificate a few minutes after the site starts; until then browsers warn. Say "live"
  // once it works (or after a while anyway, so a slow certificate never leaves the site looking stuck)
  const host = app.network?.defaultHost;
  const finished = dep?.finishedAt ? Date.parse(dep.finishedAt) : 0;
  if (host && Date.now() - finished < SECURE_WAIT_MS && !(await httpsReady(host))) return { state: 'working', step: 'securing', url, version, problem: null };
  return { state: 'live', url, version, problem: null };
}

/** How long "live" waits for the https certificate after the site started. */
const SECURE_WAIT_MS = 15 * 60_000;
const secured = new Set<string>();

/**
 * Does https://host answer with a valid certificate? Any HTTP answer counts (the site's own errors aren't ours to
 * judge here); a certificate the browser would warn about, or no answer, doesn't. Once valid, remembered.
 */
export async function httpsReady(host: string, timeoutMs = 4000): Promise<boolean> {
  if (secured.has(host)) return true;
  try {
    await fetch(`https://${host}/`, { method: 'HEAD', redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    secured.add(host);
    return true;
  } catch {
    return false;
  }
}
