'use server';

import { revalidatePath } from 'next/cache';
import type { LaunchpadApp } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { detectFramework, type Detection } from './detect';
import { getGithub, githubConfigured, repoFiles, type Commit, type Repo } from './github';
import { ProviderError } from './provider';
import { cancelDeployment, createApp, deleteApp, setAppRunning, startDeployment, type Actor } from './service';
import { getEntitlements } from './entitlements';
import { addAppDomain, autoConfigure, checkAppDomain, removeAppDomain } from './domains';
import { connectionInfo, createDatabase, deleteDatabase, linkDatabase, parseDotEnv, revealEnv, setEnv, updateSettings, type SettingsInput } from './manage';

/* Server actions behind the Launchpad portal. Each one checks the customer's role and that the record belongs to their organisation. */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const MANAGE = ['owner', 'developer'];
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

async function ctx(manage = true) {
  const c = await requirePanel();
  if (manage && !MANAGE.includes(c.role)) throw new ProviderError('Only account owners and developers can change apps.');
  return { ...c, actor: { customerId: c.customer.id, via: 'user' } as Actor };
}

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof ProviderError) return { ok: false, error: err.userMessage };
  console.error('[launchpad] action failed', err);
  return { ok: false, error: 'Something went wrong on our side. Please try again in a moment.' };
}

async function ownApp(ref: string, organisationId: number): Promise<LaunchpadApp> {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { equals: organisationId } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new ProviderError('That app doesn’t exist, or belongs to another account.');
  return docs[0];
}

async function ownInstallation(id: number, organisationId: number) {
  const payload = await getPayloadClient();
  const inst = await payload.findByID({ collection: 'launchpad-github-installations', id, depth: 0, overrideAccess: true }).catch(() => null);
  if (!inst || idOf(inst.organisation) !== organisationId || inst.suspendedAt) throw new ProviderError('That GitHub connection isn’t available. Connect GitHub again.');
  return inst;
}

/* ---------------- GitHub ---------------- */

/** Demo mode (no GitHub App yet): connects the demo repositories. With a GitHub App this redirects to GitHub instead. */
export async function connectGithub(): Promise<Result<{ installationId: number }>> {
  try {
    const { organisation, actor } = await ctx();
    if (githubConfigured()) throw new ProviderError('GitHub sign-in opens with the GitHub App setup.');
    const payload = await getPayloadClient();
    const existing = await payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { mock: { equals: true } }] }, limit: 1, depth: 0, overrideAccess: true });
    const inst = existing.docs[0] ?? await payload.create({ collection: 'launchpad-github-installations', overrideAccess: true, data: { organisation: organisation.id, installationId: `demo-${organisation.id}`, accountLogin: 'acme', accountType: 'Organization', repositorySelection: 'all', mock: true } });
    if (!existing.docs[0]) await audit(payload, { action: 'launchpad.github_connected', actorType: 'customer', actorId: String(actor.customerId), entity: 'launchpad-github-installations', entityId: String(inst.id), meta: { mock: true } });
    revalidatePath('/panel/launchpad/new/github');
    return { ok: true, installationId: inst.id };
  } catch (err) { return fail(err); }
}

export async function listRepos(installationId: number): Promise<Result<{ repos: Repo[] }>> {
  try {
    const { organisation } = await ctx();
    const inst = await ownInstallation(installationId, organisation.id);
    return { ok: true, repos: await getGithub().listRepos(inst.installationId) };
  } catch (err) { return fail(err); }
}

export async function listBranches(installationId: number, repo: string): Promise<Result<{ branches: string[] }>> {
  try {
    const { organisation } = await ctx();
    const inst = await ownInstallation(installationId, organisation.id);
    return { ok: true, branches: await getGithub().listBranches(inst.installationId, repo) };
  } catch (err) { return fail(err); }
}

export async function detectRepo(installationId: number, repo: string, branch: string, root = '/'): Promise<Result<{ detection: Detection; commit: Commit | null }>> {
  try {
    const { organisation } = await ctx();
    if (!(await allowed('search', `lpdetect:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const inst = await ownInstallation(installationId, organisation.id);
    const gh = getGithub();
    const [files, commit] = await Promise.all([repoFiles(gh, inst.installationId, repo, branch, root), gh.latestCommit(inst.installationId, repo, branch)]);
    return { ok: true, detection: detectFramework(files), commit };
  } catch (err) { return fail(err); }
}

/* ---------------- Create + deploy ---------------- */

export type NewAppForm = {
  installationId: number;
  repo: string;
  branch: string;
  name: string;
  projectId?: number | null;
  projectName?: string;
  framework: string;
  buildPack: 'nixpacks' | 'dockerfile' | 'static';
  packageManager?: string | null;
  runtimeVersion?: string | null;
  installCommand?: string;
  buildCommand?: string;
  startCommand?: string;
  rootDirectory?: string;
  dockerfilePath?: string | null;
  publishDirectory?: string | null;
  port: number;
  healthCheckPath?: string;
  env: { key: string; value: string }[];
  detected: Record<string, string>;
};

const clip = (s: string | null | undefined, n = 500) => (s ?? '').trim().slice(0, n) || null;

export async function createAndDeploy(form: NewAppForm): Promise<Result<{ ref: string }>> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const name = form.name.trim();
    if (!/^[\w .-]{2,60}$/.test(name)) return { ok: false, error: 'Use 2–60 letters, numbers, spaces, dots or dashes for the app name.' };
    const port = Math.round(Number(form.port));
    if (!(port >= 1 && port <= 65535)) return { ok: false, error: 'Enter a port between 1 and 65535.' };
    const root = (form.rootDirectory || '/').trim();
    if (!/^\/?[\w./-]*$/.test(root) || root.includes('..')) return { ok: false, error: 'The root directory should look like / or /apps/web.' };
    const env = form.env.filter((e) => e.key.trim());
    const bad = env.find((e) => !ENV_KEY.test(e.key.trim()));
    if (bad) return { ok: false, error: `“${bad.key}” isn’t a valid variable name. Use letters, numbers and underscores, not starting with a number.` };
    if (new Set(env.map((e) => e.key.trim())).size !== env.length) return { ok: false, error: 'Each variable name can only be used once.' };
    if (env.some((e) => e.value.length > 32_000)) return { ok: false, error: 'A variable value is too long (32 KB maximum).' };

    // The repository and branch must really be reachable through this account's GitHub connection
    const inst = await ownInstallation(form.installationId, organisation.id);
    const gh = getGithub();
    const repos = await gh.listRepos(inst.installationId);
    if (!repos.some((r) => r.fullName === form.repo)) return { ok: false, error: 'That repository isn’t available through your GitHub connection.' };
    const branches = await gh.listBranches(inst.installationId, form.repo);
    if (!branches.includes(form.branch)) return { ok: false, error: 'That branch doesn’t exist any more. Pick another.' };
    const commit = await gh.latestCommit(inst.installationId, form.repo, form.branch);

    const { app } = await createApp({
      organisationId: organisation.id,
      projectId: form.projectId ?? null,
      projectName: form.projectName,
      name,
      source: { kind: 'github', repo: form.repo, branch: form.branch, installationId: inst.id },
      build: {
        framework: clip(form.framework, 40) ?? 'unknown',
        buildPack: ['nixpacks', 'dockerfile', 'static'].includes(form.buildPack) ? form.buildPack : 'nixpacks',
        packageManager: clip(form.packageManager, 20),
        runtimeVersion: clip(form.runtimeVersion, 30),
        installCommand: clip(form.installCommand),
        buildCommand: clip(form.buildCommand),
        startCommand: clip(form.startCommand),
        rootDirectory: root.startsWith('/') ? root : `/${root}`,
        dockerfilePath: clip(form.dockerfilePath, 200),
        publishDirectory: clip(form.publishDirectory, 200),
        detected: form.detected,
      },
      port,
      healthCheckPath: clip(form.healthCheckPath, 200) ?? '/',
      env: env.map((e) => ({ key: e.key.trim(), value: e.value })),
      commit,
    }, actor);
    revalidatePath('/panel/launchpad');
    return { ok: true, ref: app.ref };
  } catch (err) { return fail(err); }
}

/* ---------------- App actions ---------------- */

export async function redeployApp(ref: string): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    const inst = app.source?.installation ? await ownInstallation(idOf(app.source.installation), organisation.id) : null;
    const commit = inst && app.source?.repo ? await getGithub().latestCommit(inst.installationId, app.source.repo, app.source.branch ?? 'main') : null;
    await startDeployment(app.id, actor, { commit });
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function rollbackTo(ref: string, deploymentId: number): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    const payload = await getPayloadClient();
    const dep = await payload.findByID({ collection: 'launchpad-deployments', id: deploymentId, depth: 0, overrideAccess: true });
    if (idOf(dep.app) !== app.id) throw new ProviderError('That deployment belongs to another app.');
    if (!['live', 'superseded'].includes(dep.status)) throw new ProviderError('You can only roll back to a deployment that went live.');
    await startDeployment(app.id, actor, { rollbackOf: dep });
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function cancelDeploy(ref: string, deploymentId: number): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    const payload = await getPayloadClient();
    const dep = await payload.findByID({ collection: 'launchpad-deployments', id: deploymentId, depth: 0, overrideAccess: true });
    if (idOf(dep.app) !== app.id) throw new ProviderError('That deployment belongs to another app.');
    await cancelDeployment(dep.id, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function runApp(ref: string, action: 'start' | 'stop' | 'restart'): Promise<Result> {
  try {
    if (!['start', 'stop', 'restart'].includes(action)) return { ok: false, error: 'Unknown action.' };
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    await setAppRunning(app.id, action, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function removeApp(ref: string, typedName: string): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    if (typedName.trim() !== app.name) return { ok: false, error: `Type ${app.name} exactly to confirm.` };
    await deleteApp(app.id, actor);
    revalidatePath('/panel/launchpad');
    return { ok: true };
  } catch (err) { return fail(err); }
}

/* ---------------- Variables ---------------- */

export async function revealVariable(ref: string, key: string): Promise<Result<{ value: string }>> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    return { ok: true, value: await revealEnv(app.id, key, actor) };
  } catch (err) { return fail(err); }
}

export async function saveVariables(ref: string, set: { key: string; value: string; isBuildTime?: boolean }[], remove: string[]): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('lpedit', `env:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    await setEnv(app, set.map((v) => ({ key: v.key.trim(), value: v.value, isBuildTime: !!v.isBuildTime })), remove, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function importDotEnv(ref: string, text: string): Promise<Result<{ count: number; errors: string[] }>> {
  try {
    if (text.length > 200_000) return { ok: false, error: 'That file is too large (200 KB maximum).' };
    const { vars, errors } = parseDotEnv(text);
    const usable = vars.filter((v) => v.key !== 'PORT');
    if (!usable.length) return { ok: false, error: errors[0] ?? 'No variables found. Each line should look like NAME=value.' };
    const r = await saveVariables(ref, usable, []);
    return r.ok ? { ok: true, count: usable.length, errors } : r;
  } catch (err) { return fail(err); }
}

/* ---------------- Settings ---------------- */

export async function saveSettings(ref: string, input: SettingsInput): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    if (input.branch !== undefined && input.branch !== app.source?.branch && app.source?.installation) {
      const inst = await ownInstallation(idOf(app.source.installation), organisation.id);
      const branches = await getGithub().listBranches(inst.installationId, app.source.repo ?? '');
      if (!branches.includes(input.branch)) return { ok: false, error: 'That branch doesn’t exist in the repository.' };
    }
    await updateSettings(app, input, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

/* ---------------- Domains ---------------- */

async function ownDomainRec(app: LaunchpadApp, id: number) {
  const payload = await getPayloadClient();
  const rec = await payload.findByID({ collection: 'launchpad-app-domains', id, depth: 0, overrideAccess: true }).catch(() => null);
  if (!rec || idOf(rec.app) !== app.id) throw new ProviderError('That domain isn’t on this app.');
  return rec;
}

export async function addDomain(ref: string, hostname: string): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('lpedit', `domain:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    const ent = await getEntitlements(organisation.id);
    if (!ent.customDomains) return { ok: false, error: 'Custom domains are included on paid plans.' };
    await addAppDomain(app, hostname, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}/domains`);
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function checkDomainNow(ref: string, id: number): Promise<Result> {
  try {
    const { organisation } = await ctx(false);
    if (!(await allowed('dnsscan', `lpdns:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    await checkAppDomain(await ownDomainRec(app, id), app);
    revalidatePath(`/panel/launchpad/apps/${ref}/domains`);
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function configureDomainDns(ref: string, id: number): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('dnsfix', `lpdnsfix:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    const rec = await ownDomainRec(app, id);
    await autoConfigure(rec, app, actor);
    await checkAppDomain(rec, app);
    revalidatePath(`/panel/launchpad/apps/${ref}/domains`);
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function deleteDomain(ref: string, id: number): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    await removeAppDomain(await ownDomainRec(app, id), app, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}/domains`);
    return { ok: true };
  } catch (err) { return fail(err); }
}

/* ---------------- Databases ---------------- */

async function ownDb(organisationId: number, id: number) {
  const payload = await getPayloadClient();
  const db = await payload.findByID({ collection: 'launchpad-databases', id, depth: 0, overrideAccess: true }).catch(() => null);
  if (!db || idOf(db.organisation) !== organisationId) throw new ProviderError('That database doesn’t exist, or belongs to another account.');
  return db;
}

export async function addDatabase(ref: string, engine: 'postgresql' | 'mysql' | 'redis', name: string, connect: boolean): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('order', `lpdb:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    const db = await createDatabase(idOf(app.project), engine, name, actor);
    if (connect) {
      const payload = await getPayloadClient();
      await linkDatabase(await payload.findByID({ collection: 'launchpad-databases', id: db.id, depth: 0, overrideAccess: true }), app, true, actor);
    }
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function setDatabaseLink(ref: string, dbId: number, link: boolean): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const app = await ownApp(ref, organisation.id);
    await linkDatabase(await ownDb(organisation.id, dbId), app, link, actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function revealDatabase(dbId: number): Promise<Result<{ url: string; internalUrl: string; host: string; port: number; user?: string; password: string; database?: string }>> {
  try {
    const { organisation, actor } = await ctx();
    const db = await ownDb(organisation.id, dbId);
    const conn = await connectionInfo(db);
    if (!conn) return { ok: false, error: 'The database isn’t ready yet.' };
    const payload = await getPayloadClient();
    await audit(payload, { action: 'launchpad.database_revealed', actorType: 'customer', actorId: String(actor.customerId), entity: 'launchpad-databases', entityId: String(db.id) });
    return { ok: true, url: conn.url, internalUrl: conn.internalUrl, host: conn.host, port: conn.port, user: conn.user, password: conn.password, database: conn.database };
  } catch (err) { return fail(err); }
}

export async function removeDatabase(dbId: number, typedName: string): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    const db = await ownDb(organisation.id, dbId);
    if (typedName.trim() !== db.name) return { ok: false, error: `Type ${db.name} exactly to confirm.` };
    await deleteDatabase(db, actor);
    revalidatePath('/panel/launchpad', 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}
