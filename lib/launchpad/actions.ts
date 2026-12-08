'use server';

import { revalidatePath } from 'next/cache';
import type { LaunchpadApp } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { detectFramework, type Detection } from './detect';
import { getGithub, githubConfigured, repoFiles, type Commit, type Repo } from './github';
import { authorizeUrl, githubAppConfig, installUrl, isOwnOrigin, signState, stateSecret } from './github/app';
import { currentOrigin } from '@/lib/panel/url';
import { ProviderError } from './provider';
import { cancelDeployment, createApp, deleteApp, setAppRunning, startDeployment, type Actor } from './service';
import { getEntitlements } from './entitlements';
import { addAppDomain, autoConfigure, checkAppDomain, removeAppDomain } from './domains';
import { checkAbuse } from './abuse';
import { launchpadAppsOf } from './build-sites';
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
  if (!inst || idOf(inst.organisation) !== organisationId || inst.suspendedAt || (inst.mock && githubConfigured())) throw new ProviderError('That GitHub connection isn’t available. Connect GitHub again.');
  return inst;
}

/* ---------------- GitHub ---------------- */

/**
 * With a GitHub App: returns where to send the customer on GitHub. First connection: GitHub sign-in, so an install the
 * customer already made on GitHub is linked straight away (otherwise the callback continues to the install page).
 * `add` (another account or more repositories): GitHub's install page. Either way GitHub returns to
 * /api/launchpad/github/callback. Without a GitHub App: connects the demo repositories.
 */
export async function connectGithub(intent: 'connect' | 'add' = 'connect'): Promise<Result<{ installationId?: number; redirect?: string }>> {
  try {
    const { organisation, actor } = await ctx();
    const cfg = githubAppConfig();
    if (cfg) {
      if (!cfg.slug || !cfg.clientId || !cfg.clientSecret) throw new ProviderError('GitHub sign-in isn’t fully set up yet. Please contact support.', 'GITHUB_APP_SLUG / CLIENT_ID / CLIENT_SECRET missing');
      const origin = await currentOrigin();
      const state = signState(stateSecret(), organisation.id, actor.customerId!, Date.now(), isOwnOrigin(origin) ? origin : undefined);
      return { ok: true, redirect: intent === 'add' ? installUrl(cfg.slug, state) : authorizeUrl(cfg.clientId, state) };
    }
    const payload = await getPayloadClient();
    const existing = await payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { mock: { equals: true } }] }, limit: 1, depth: 0, overrideAccess: true });
    const inst = existing.docs[0] ?? await payload.create({ collection: 'launchpad-github-installations', overrideAccess: true, data: { organisation: organisation.id, installationId: `demo-${organisation.id}`, accountLogin: 'kitefield', accountType: 'Organization', repositorySelection: 'all', mock: true } });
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

/* ---------------- One-click deploy (the board's "+ New → GitHub repository") ---------------- */

/**
 * Pick a repository and it deploys: the default branch, with the settings we detect from the code (framework,
 * commands, port). Variables that have an example value are filled in; ones that need a real value are left for the
 * customer to add afterwards (the app's Variables tab), exactly as if they had left them empty in the step-by-step setup.
 */
export async function quickDeploy(installationId: number, repo: string): Promise<Result<{ ref: string; missingEnv: string[] }>> {
  try {
    const { organisation } = await ctx();
    const inst = await ownInstallation(installationId, organisation.id);
    const gh = getGithub();
    const found = (await gh.listRepos(inst.installationId)).find((r) => r.fullName === repo);
    if (!found) return { ok: false, error: 'That repository isn’t available through your GitHub connection.' };
    const branches = await gh.listBranches(inst.installationId, repo);
    const branch = branches.includes(found.defaultBranch) ? found.defaultBranch : branches[0];
    if (!branch) return { ok: false, error: 'That repository has no branches yet. Push some code first.' };
    const d = detectFramework(await repoFiles(gh, inst.installationId, repo, branch, '/'));
    const short = (repo.split('/')[1] ?? repo).replace(/[^\w .-]/g, '-').slice(0, 60);
    const name = short.length >= 2 ? short : `app-${short}`;
    // Deploying the same repository again adds to its project rather than making a second one with the same name
    const payload = await getPayloadClient();
    const same = await payload.find({ collection: 'launchpad-projects', where: { and: [{ organisation: { equals: organisation.id } }, { name: { equals: name } }] }, limit: 1, depth: 0, overrideAccess: true });
    const r = await createAndDeploy({
      installationId, repo, branch, name, projectId: same.docs[0]?.id ?? null, projectName: same.docs[0] ? undefined : name,
      framework: d.frameworkLabel, buildPack: d.buildPack, packageManager: d.packageManager, runtimeVersion: d.runtimeVersion,
      installCommand: d.installCommand ?? '', buildCommand: d.buildCommand ?? '', startCommand: d.startCommand ?? '',
      rootDirectory: '/', dockerfilePath: d.dockerfilePath, publishDirectory: d.publishDirectory ?? '', port: d.port,
      env: d.env.filter((e) => !e.required && e.example).map((e) => ({ key: e.key, value: e.example })),
      detected: Object.fromEntries(Object.entries(d.origin).filter(([, v]) => v)) as Record<string, string>,
    });
    if (!r.ok) return r;
    return { ok: true, ref: r.ref, missingEnv: d.env.filter((e) => e.required).map((e) => e.key) };
  } catch (err) { return fail(err); }
}

/* ---------------- Deploy from uploaded files (no GitHub) ---------------- */

async function zipFrom(fd: FormData) {
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size) throw new ProviderError('Choose a .zip file of your project.');
  const { LIMITS, readZip, BundleError } = await import('./bundle');
  if (file.size > LIMITS.zipBytes) throw new ProviderError(`The zip is larger than ${Math.round(LIMITS.zipBytes / 1048576)} MB. Leave out node_modules and build output.`);
  try {
    return { name: file.name, files: readZip(Buffer.from(await file.arrayBuffer())) };
  } catch (err) {
    if (err instanceof BundleError) throw new ProviderError(err.message);
    throw err;
  }
}

/** "+ New → Upload files": a zip of the project becomes an app, built with the settings we detect. */
export async function uploadDeploy(fd: FormData): Promise<Result<{ ref: string; missingEnv: string[]; secrets: string[]; builtAs: string | null }>> {
  try {
    const { organisation, actor, customer } = await ctx();
    if (!customer._verified) return { ok: false, error: 'Please confirm your email address before your first deployment (check your inbox for the link).' };
    if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const { name, files } = await zipFrom(fd);
    const { createUploadApp } = await import('./uploads');
    const r = await createUploadApp({ organisationId: organisation.id, name: String(fd.get('name') ?? '').trim() || name, files, via: 'upload' }, actor);
    revalidatePath('/panel/launchpad');
    return { ok: true, ref: r.ref, missingEnv: r.missingEnv, secrets: r.left.secrets, builtAs: r.left.dockerfile ? r.framework : null };
  } catch (err) { return fail(err); }
}

/** "+ New → Start from a template": one click, no form. The app is named after the template. */
export async function templateDeploy(slug: string): Promise<Result<{ ref: string }>> {
  try {
    const { organisation, actor, customer } = await ctx();
    if (!customer._verified) return { ok: false, error: 'Please confirm your email address before your first deployment (check your inbox for the link).' };
    if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const { deployTemplate } = await import('./template-deploy');
    const r = await deployTemplate({ organisationId: organisation.id, slug: String(slug).slice(0, 60) }, actor);
    revalidatePath('/panel/launchpad');
    return { ok: true, ref: r.ref };
  } catch (err) { return fail(err); }
}

/** Restore an app's files and databases from one of its backups. The current state is backed up first. */
export async function restoreBackup(ref: string, backupId: number): Promise<Result> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('order', `lprestore:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    const { requestRestore } = await import('./backups');
    await requestRestore(app, Number(backupId), actor);
    revalidatePath(`/panel/launchpad/apps/${ref}/backups`);
    return { ok: true };
  } catch (err) { return fail(err); }
}

/** A new zip for an app that was deployed from files: replaces its code and redeploys. */
export async function uploadNewVersion(ref: string, fd: FormData): Promise<Result<{ version: number; secrets: string[]; builtAs: string | null }>> {
  try {
    const { organisation, actor } = await ctx();
    if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const app = await ownApp(ref, organisation.id);
    const { files } = await zipFrom(fd);
    const { deployNewVersion } = await import('./uploads');
    const r = await deployNewVersion(app, files, 'upload', actor);
    revalidatePath(`/panel/launchpad/apps/${ref}`, 'layout');
    return { ok: true, version: r.version, secrets: r.left.secrets, builtAs: r.left.dockerfile ? r.framework : null };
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
    const { organisation, actor, customer } = await ctx();
    if (!customer._verified) return { ok: false, error: 'Please confirm your email address before your first deployment (check your inbox for the link).' };
    if (!(await allowed('order', `lpcreate:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const name = form.name.trim();
    if (!/^[\w .-]{2,60}$/.test(name)) return { ok: false, error: 'Use 2–60 letters, numbers, spaces, dots or dashes for the app name.' };
    const port = Math.round(Number(form.port));
    if (!(port >= 1 && port <= 65535)) return { ok: false, error: 'Enter a port between 1 and 65535.' };
    const root = (form.rootDirectory || '/').trim();
    if (!/^\/?[\w./-]*$/.test(root) || root.includes('..')) return { ok: false, error: 'The root directory should look like / or /apps/web.' };
    // Everything below ends up in the build server's configuration: allow plain path and branch characters only
    if (!/^[\w./-]{1,200}$/.test(form.branch ?? '')) return { ok: false, error: 'That branch name isn’t valid.' };
    for (const [label, v] of [['Dockerfile path', form.dockerfilePath], ['publish directory', form.publishDirectory]] as const) {
      if (v && v.trim() && (!/^\/?[\w./-]{1,200}$/.test(v.trim()) || v.includes('..'))) return { ok: false, error: `The ${label} can only contain letters, numbers, dots, dashes, underscores and slashes.` };
    }
    if (form.healthCheckPath && !/^\/[\w./?=&%-]{0,199}$/.test(form.healthCheckPath.trim())) return { ok: false, error: 'The health check path should start with /, like /health.' };
    // Variables left empty (e.g. required ones from .env.example) aren't saved: an empty value isn't a value
    const env = form.env.filter((e) => e.key.trim() && e.value !== '');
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

    // Abuse checks on what will run: the repository's manifests and the commands
    const files = await repoFiles(gh, inst.installationId, form.repo, form.branch, root);
    const abuse = await checkAbuse({ organisationId: organisation.id, repo: form.repo, where: 'create', texts: [files.read('package.json'), files.read('Dockerfile'), files.read('Procfile'), form.installCommand, form.buildCommand, form.startCommand] });
    if (abuse) return { ok: false, error: abuse };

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
    // A replaced deployment counts only if it finished and went live first (one replaced mid-build has no duration)
    if (!(dep.status === 'live' || (dep.status === 'superseded' && dep.durationSec))) throw new ProviderError('You can only roll back to a deployment that went live.');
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
    // Signed in and allowed to edit this app before the file is even read
    const { organisation } = await ctx();
    await ownApp(ref, organisation.id);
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

/* ---------------- Deploy with a prompt ---------------- */

export type PromptPlan = {
  prompt: string;
  note: string;
  engine: string;
  repo: string | null;
  branch: string;
  appName: string;
  detection: Detection | null;
  commit: Commit | null;
  database: 'postgresql' | 'mysql' | 'redis' | null;
  installationId: number | null;
  limits: { apps: string; databases: string; resources: string; ok: boolean; problem?: string };
};

/** Makes a plan from a plain-language request. Nothing is created until confirmPlan. */
export async function planFromPrompt(prompt: string): Promise<Result<{ plan: PromptPlan }>> {
  try {
    const { organisation, customer } = await ctx();
    const text = prompt.trim().slice(0, 1000);
    if (text.length < 5) return { ok: false, error: 'Describe what you want to deploy, e.g. “Deploy kitefield/store with a Postgres database”.' };
    if (!(await allowed('lpedit', `plan:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const ent = await getEntitlements(organisation.id);
    const { aiUsage } = await import('./ai-actions');
    if ((await aiUsage(organisation.id)) >= ent.aiRequestsPerMonth) return { ok: false, error: `You’ve used this month’s ${ent.aiRequestsPerMonth} assistant requests.` };
    const payload = await getPayloadClient();
    const inst = (await payload.find({ collection: 'launchpad-github-installations', where: { and: [{ organisation: { equals: organisation.id } }, { suspendedAt: { exists: false } }] }, limit: 1, depth: 0, overrideAccess: true })).docs[0];
    if (!inst) return { ok: false, error: 'Connect GitHub first (New deployment → Deploy from GitHub), then try again.' };
    const gh = getGithub();
    const repos = await gh.listRepos(inst.installationId);
    const { choosePlan } = await import('./ai/planner');
    const choice = await choosePlan(text, repos);
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, thread: 'plan', role: 'user', text, author: customer.id } });

    let detection: Detection | null = null;
    let commit: Commit | null = null;
    let branch = choice.branch ?? '';
    if (choice.repo) {
      const repo = repos.find((r) => r.fullName === choice.repo)!;
      const branches = await gh.listBranches(inst.installationId, repo.fullName);
      if (!branch || !branches.includes(branch)) branch = branches.includes(repo.defaultBranch) ? repo.defaultBranch : branches[0] ?? 'main';
      const files = await repoFiles(gh, inst.installationId, repo.fullName, branch);
      detection = detectFramework(files);
      commit = await gh.latestCommit(inst.installationId, repo.fullName, branch);
    }
    const [appsUsed, dbsUsed] = await Promise.all([
      payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(organisation.id), overrideAccess: true }),
      payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisation.id } }, overrideAccess: true }),
    ]);
    const appsOk = appsUsed.totalDocs < ent.maxApps;
    const dbOk = !choice.database || dbsUsed.totalDocs < ent.maxDatabases;
    const plan: PromptPlan = {
      prompt: text,
      note: choice.note,
      engine: choice.engine,
      repo: choice.repo,
      branch,
      appName: (choice.appName || choice.repo?.split('/')[1] || 'app').replace(/[^\w .-]/g, '').slice(0, 60),
      detection,
      commit,
      database: choice.database,
      installationId: inst.id,
      limits: {
        apps: `${appsUsed.totalDocs + 1} of ${ent.maxApps} apps`,
        databases: choice.database ? `${dbsUsed.totalDocs + 1} of ${ent.maxDatabases} databases` : `${dbsUsed.totalDocs} of ${ent.maxDatabases} databases`,
        resources: `${ent.cpus} vCPU · ${ent.memoryMb} MB for the app`,
        ok: appsOk && dbOk,
        problem: !appsOk ? `Your plan allows ${ent.maxApps} apps. Delete one first.` : !dbOk ? `Your plan includes ${ent.maxDatabases} database${ent.maxDatabases === 1 ? '' : 's'}. Delete one or deploy without a new database.` : undefined,
      },
    };
    await payload.create({ collection: 'launchpad-ai-messages', overrideAccess: true, data: { organisation: organisation.id, thread: 'plan', role: 'assistant', text: `${choice.note}${choice.repo ? ` Plan: ${plan.appName} from ${choice.repo}@${branch}${choice.database ? ` + ${choice.database}` : ''}.` : ''}`, engine: choice.engine } });
    return { ok: true, plan };
  } catch (err) { return fail(err); }
}

/** Runs a reviewed plan: creates the app (and database), then deploys. */
export async function confirmPlan(plan: PromptPlan, values: { appName: string; env: { key: string; value: string }[] }): Promise<Result<{ ref: string }>> {
  try {
    if (!plan.repo || !plan.detection || !plan.installationId) return { ok: false, error: 'This plan has no repository to deploy.' };
    const d = plan.detection;
    const r = await createAndDeploy({
      installationId: plan.installationId,
      repo: plan.repo,
      branch: plan.branch,
      name: values.appName || plan.appName,
      projectId: null,
      projectName: values.appName || plan.appName,
      framework: d.frameworkLabel,
      buildPack: d.buildPack,
      packageManager: d.packageManager,
      runtimeVersion: d.runtimeVersion,
      installCommand: d.installCommand ?? '',
      buildCommand: d.buildCommand ?? '',
      startCommand: d.startCommand ?? '',
      rootDirectory: '/',
      dockerfilePath: d.dockerfilePath,
      publishDirectory: d.publishDirectory,
      port: d.port,
      healthCheckPath: '/',
      env: values.env.filter((e) => e.key && !(plan.database && ['DATABASE_URL', 'REDIS_URL'].includes(e.key))),
      detected: Object.fromEntries(Object.entries(d.origin).filter(([, v]) => v)) as Record<string, string>,
    });
    if (!r.ok) return r;
    if (plan.database) {
      const db = await addDatabase(r.ref, plan.database, plan.database === 'redis' ? 'cache' : 'main', true);
      if (!db.ok) return { ok: false, error: `The app was created and is deploying, but the database couldn’t be added: ${db.error}` };
      // The first deploy started before the database existed; redeploy so it picks up the connection
      await redeployApp(r.ref);
    }
    return { ok: true, ref: r.ref };
  } catch (err) { return fail(err); }
}

/* ---------------- API tokens ---------------- */

export async function createApiToken(name: string, scopes: string[], expiresInDays: number | null): Promise<Result<{ token: string }>> {
  try {
    const { organisation, customer } = await ctx();
    if (!(await allowed('lpedit', `token:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const { createToken } = await import('./tokens');
    const { token } = await createToken(organisation.id, customer.id, name, scopes, expiresInDays);
    revalidatePath('/panel/launchpad/ai-tools');
    return { ok: true, token };
  } catch (err) { return fail(err); }
}

export async function revokeApiToken(id: number): Promise<Result> {
  try {
    const { organisation, customer } = await ctx();
    const { revokeToken } = await import('./tokens');
    await revokeToken(organisation.id, customer.id, id);
    revalidatePath('/panel/launchpad/ai-tools');
    return { ok: true };
  } catch (err) { return fail(err); }
}
