import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type { Payload } from 'payload';
import type { LaunchpadApp, LaunchpadBundle } from '@/cms/payload-types';
import { bundlePath, sha256, tarGz, type BundleFile } from './bundle';
import { dockerfileFor, RecipeError } from './recipe';
import { ProviderError } from './provider';

/**
 * Storage and build recipe for apps deployed from uploaded files.
 * The archive of each version lives on the media volume (media/launchpad-bundles, persistent on live); the build
 * server downloads it through a short-lived signed link (app/(frontend)/api/launchpad/bundles/[id]).
 * No 'server-only' and no import of service.ts: service.ts loads this module when it needs a recipe.
 */

const DIR = () => path.resolve(process.cwd(), 'media/launchpad-bundles');
const KEEP = 3; // versions kept per app
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
const secret = () => process.env.PAYLOAD_SECRET ?? '';
/** The address the build server reaches us on. */
const publicBase = () => (process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000').replace(/\/$/, '');

export const bundleFile = (name: string) => path.join(DIR(), path.basename(name));

/** Writes a new version of the files and records it. `appId` is set when it is a new version of an existing app. */
export async function saveBundle(payload: Payload, a: { organisationId: number; appId?: number | null; files: BundleFile[]; via: 'upload' | 'ai'; label: string; customerId?: number }): Promise<LaunchpadBundle> {
  const archive = tarGz(a.files);
  const name = `${crypto.randomUUID()}.tgz`;
  await fs.mkdir(DIR(), { recursive: true });
  await fs.writeFile(bundleFile(name), archive, { mode: 0o600 });
  const last = a.appId ? (await payload.find({ collection: 'launchpad-bundles', where: { app: { equals: a.appId } }, sort: '-version', limit: 1, depth: 0, overrideAccess: true })).docs[0] : null;
  try {
    return await payload.create({
      collection: 'launchpad-bundles', overrideAccess: true,
      data: { organisation: a.organisationId, app: a.appId ?? undefined, version: (last?.version ?? 0) + 1, label: a.label.slice(0, 80), fileCount: a.files.length, sizeBytes: a.files.reduce((n, f) => n + f.data.length, 0), via: a.via, sha256: sha256(archive), file: name, createdBy: a.customerId },
    });
  } catch (err) {
    await fs.unlink(bundleFile(name)).catch(() => undefined);
    throw err;
  }
}

async function fullBundle(payload: Payload, id: number) {
  return payload.findByID({ collection: 'launchpad-bundles', id, depth: 0, overrideAccess: true, showHiddenFields: true }).catch(() => null);
}

/** The archive of a bundle, for the download route. */
export async function readBundle(payload: Payload, id: number): Promise<Buffer | null> {
  const b = await fullBundle(payload, id);
  if (!b?.file) return null;
  return fs.readFile(bundleFile(b.file)).catch(() => null);
}

/** The build recipe for an upload app's current version, with a fresh download link. */
export async function uploadRecipe(payload: Payload, app: LaunchpadApp): Promise<{ dockerfile: string; port: number; bundle: { version: number; sha256: string } }> {
  const id = app.source?.bundle ? idOf(app.source.bundle) : null;
  const b = id ? await fullBundle(payload, id) : null;
  const again = 'This app’s uploaded files are no longer stored. Upload the files again to deploy.';
  if (!b?.file) throw new ProviderError(again, `no bundle for app ${app.ref}`);
  if (!(await fs.stat(bundleFile(b.file)).catch(() => null))) throw new ProviderError(again, `bundle file missing for app ${app.ref}`);
  try {
    const r = dockerfileFor({ ...app.build, port: app.network?.port ?? 3000 }, `${publicBase()}${bundlePath(secret(), b.id)}`);
    return { dockerfile: r.dockerfile, port: r.port, bundle: { version: b.version, sha256: b.sha256 ?? '' } };
  } catch (err) {
    if (err instanceof RecipeError) throw new ProviderError(err.message === 'unsupported' ? 'This kind of app can’t be built from uploaded files. Deploy it from GitHub instead.' : err.message);
    throw err;
  }
}

/** Keeps the newest versions of an app's files and removes older archives. */
export async function pruneBundles(payload: Payload, appId: number, keep = KEEP) {
  const { docs } = await payload.find({ collection: 'launchpad-bundles', where: { app: { equals: appId } }, sort: '-version', limit: 100, depth: 0, overrideAccess: true, showHiddenFields: true });
  for (const b of docs.slice(keep)) {
    if (b.file) await fs.unlink(bundleFile(b.file)).catch(() => undefined);
    await payload.delete({ collection: 'launchpad-bundles', id: b.id, overrideAccess: true });
  }
}

/** Removes every stored version of an app's files (the app was deleted). */
export async function deleteBundles(payload: Payload, appId: number) {
  await pruneBundles(payload, appId, 0);
}

/** Removes one bundle that never became an app (the deploy was refused). */
export async function discardBundle(payload: Payload, b: LaunchpadBundle) {
  const full = await fullBundle(payload, b.id);
  if (full?.file) await fs.unlink(bundleFile(full.file)).catch(() => undefined);
  await payload.delete({ collection: 'launchpad-bundles', id: b.id, overrideAccess: true }).catch(() => undefined);
}
