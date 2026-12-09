import type { LaunchpadApp } from '@/cms/payload-types';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { BundleError, LIMITS, cleanFiles, filesView, type BundleFile } from './bundle';
import { isBuildSite } from './build-sites';
import { detectFramework } from './detect';
import { uploadSupport } from './recipe';
import { ProviderError } from './provider';
import { checkAbuse } from './abuse';
import { createApp, startDeployment, type Actor } from './service';
import { discardBundle, pruneBundles, saveBundle } from './upload-source';

/**
 * Deploying without GitHub: files from a zip (portal) or sent by an AI tool become an app, or a new version of one.
 * Callers have already checked who is asking and that the app belongs to their account.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
export type UploadResult = { ref: string; missingEnv: string[]; left: { secrets: string[]; dockerfile: boolean }; framework: string; version: number };

function prepare(raw: BundleFile[], via: 'upload' | 'ai') {
  let cleaned;
  try {
    cleaned = cleanFiles(raw, via === 'ai' ? { totalBytes: LIMITS.aiTotalBytes, fileBytes: LIMITS.aiTotalBytes, files: LIMITS.aiFiles } : LIMITS);
  } catch (err) {
    if (err instanceof BundleError) throw new ProviderError(err.message);
    throw err;
  }
  const view = filesView(cleaned.files);
  let d = detectFramework(view);
  let ownDockerfile = false;
  if (d.framework === 'docker') {
    // The project brings its own Dockerfile, which an upload can't be built with. If we recognise the project without
    // it (a Node or Python app, a static site), build it our way and say so; only refuse when there is nothing else to go on.
    const isDf = (p: string) => p.replace(/^\//, '') === 'Dockerfile';
    const alt = detectFramework({ has: (p) => !isDf(p) && view.has(p), read: (p) => (isDf(p) ? null : view.read(p)) });
    if (!uploadSupport(alt)) {
      // The Dockerfile still tells us the port when the code doesn't
      if (alt.origin.port !== 'detected' && d.origin.port === 'detected' && alt.buildPack !== 'static') { alt.port = d.port; alt.origin.port = 'detected'; }
      d = alt;
      ownDockerfile = true;
    }
  }
  const no = uploadSupport(d);
  if (no) throw new ProviderError(no);
  return { cleaned, view, d, ownDockerfile };
}

const appName = (name: string) => {
  const n = name.replace(/\.zip$/i, '').replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return n.length >= 2 ? n : 'my-app';
};

/** New app from files: detected like a repository, then built and deployed. */
export async function createUploadApp(a: { organisationId: number; name: string; files: BundleFile[]; via: 'upload' | 'ai'; template?: string }, actor: Actor): Promise<UploadResult> {
  const payload = await getPayloadClient();
  const { cleaned, view, d, ownDockerfile } = prepare(a.files, a.via);
  const name = appName(a.name);
  const abuse = await checkAbuse({ organisationId: a.organisationId, repo: `upload:${name}`, where: 'create', texts: [view.read('package.json'), view.read('Procfile'), d.installCommand, d.buildCommand, d.startCommand] });
  if (abuse) throw new ProviderError(abuse);

  const bundle = await saveBundle(payload, { organisationId: a.organisationId, files: cleaned.files, via: a.via, label: name, customerId: actor.customerId });
  try {
    const same = await payload.find({ collection: 'launchpad-projects', where: { and: [{ organisation: { equals: a.organisationId } }, { name: { equals: name } }] }, limit: 1, depth: 0, overrideAccess: true });
    const { app } = await createApp({
      organisationId: a.organisationId, projectId: same.docs[0]?.id ?? null, projectName: same.docs[0] ? undefined : name, name,
      source: { kind: 'upload', bundleId: bundle.id, template: a.template },
      build: {
        framework: d.frameworkLabel, buildPack: d.buildPack, packageManager: d.packageManager, runtimeVersion: d.runtimeVersion,
        installCommand: d.installCommand, buildCommand: d.buildCommand, startCommand: d.startCommand, rootDirectory: '/', publishDirectory: d.publishDirectory,
        detected: Object.fromEntries(Object.entries(d.origin).filter(([, v]) => v)) as Record<string, string>,
      },
      port: d.port,
      env: d.env.filter((e) => !e.required && e.example).map((e) => ({ key: e.key, value: e.example })),
    }, actor);
    return { ref: app.ref, missingEnv: d.env.filter((e) => e.required).map((e) => e.key), left: { secrets: cleaned.skipped.secrets, dockerfile: ownDockerfile }, framework: d.frameworkLabel, version: 1 };
  } catch (err) {
    // No app came of it (plan limit, server refused): don't keep the files. A created-but-failed app keeps them for Redeploy.
    const made = await payload.count({ collection: 'launchpad-apps', where: { 'source.bundle': { equals: bundle.id } }, overrideAccess: true });
    if (!made.totalDocs) await discardBundle(payload, bundle);
    throw err;
  }
}

const buildSettingsChanged = (app: LaunchpadApp, d: ReturnType<typeof prepare>['d']) =>
  (app.build?.buildPack ?? null) !== (d.buildPack ?? null) || (app.build?.startCommand ?? null) !== (d.startCommand ?? null) || (app.build?.runtimeVersion ?? null) !== (d.runtimeVersion ?? null) || (app.network?.port ?? null) !== d.port;

/** New version of an app that was deployed from files. The app's settings (commands, port) are kept, except Build sites'. */
export async function deployNewVersion(app: LaunchpadApp, files: BundleFile[], via: 'upload' | 'ai', actor: Actor): Promise<UploadResult> {
  if (app.source?.kind !== 'upload') throw new ProviderError('This app deploys from GitHub. Push to its branch to update it.');
  const payload = await getPayloadClient();
  const { cleaned, view, d, ownDockerfile } = prepare(files, via);
  const abuse = await checkAbuse({ organisationId: idOf(app.organisation), repo: `upload:${app.name}`, where: 'create', texts: [view.read('package.json'), view.read('Procfile')] });
  if (abuse) throw new ProviderError(abuse);
  const bundle = await saveBundle(payload, { organisationId: idOf(app.organisation), appId: app.id, files: cleaned.files, via, label: app.name, customerId: actor.customerId });
  // Build sites: we write their files, so their settings follow them (a site that gains a database becomes a Node app)
  const settings = isBuildSite(app) && buildSettingsChanged(app, d) ? {
    build: { ...app.build, framework: d.frameworkLabel, buildPack: d.buildPack, packageManager: d.packageManager, runtimeVersion: d.runtimeVersion, installCommand: d.installCommand, buildCommand: d.buildCommand, startCommand: d.startCommand, publishDirectory: d.publishDirectory },
    network: { ...app.network, port: d.port },
    settingsChangedAt: new Date().toISOString(),
  } : {};
  await payload.update({ collection: 'launchpad-apps', id: app.id, overrideAccess: true, data: { source: { ...app.source, bundle: bundle.id }, ...settings } });
  try {
    await startDeployment(app.id, actor);
  } finally {
    await pruneBundles(payload, app.id).catch(() => undefined);
  }
  await audit(payload, { action: 'launchpad.files_uploaded', actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref, version: bundle.version, files: bundle.fileCount, via } });
  return { ref: app.ref, missingEnv: [], left: { secrets: cleaned.skipped.secrets, dockerfile: ownDockerfile }, framework: d.frameworkLabel, version: bundle.version };
}
