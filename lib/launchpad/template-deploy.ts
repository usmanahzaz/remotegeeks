import crypto from 'crypto';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { LaunchpadApp } from '@/cms/payload-types';
import { decrypt } from '@/lib/crypto';
import { getEntitlements } from './entitlements';
import { connectionInfo, createDatabase } from './manage';
import { ProviderError } from './provider';
import { createApp, templateDbName, upsertEnv, type Actor } from './service';
import { TEMPLATES, findTemplate, templateBlocker, type Template } from './templates';
import { createUploadApp } from './uploads';

/**
 * "Start from a template": one click puts a ready-made app or a starter project online.
 * Callers have already checked who is asking and that they may deploy for this account.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

async function usage(organisationId: number) {
  const payload = await getPayloadClient();
  const [ent, apps, dbs] = await Promise.all([
    getEntitlements(organisationId),
    payload.count({ collection: 'launchpad-apps', where: { organisation: { equals: organisationId } }, overrideAccess: true }),
    payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisationId } }, overrideAccess: true }),
  ]);
  return { maxApps: ent.maxApps, apps: apps.totalDocs, memoryMb: ent.memoryMb, maxDatabases: ent.maxDatabases, databases: dbs.totalDocs };
}

export type TemplateCard = { slug: string; name: string; kind: Template['kind']; tagline: string; logo: string; blocked: string | null };

/** The gallery for one account: every template, and why it can't be deployed right now (if it can't). */
export async function templateCards(organisationId: number): Promise<TemplateCard[]> {
  const u = await usage(organisationId);
  return TEMPLATES.map((t) => ({ slug: t.slug, name: t.name, kind: t.kind, tagline: t.tagline, logo: t.logo, blocked: templateBlocker(t, u) }));
}

export async function deployTemplate(a: { organisationId: number; slug: string }, actor: Actor): Promise<{ ref: string }> {
  const t = findTemplate(a.slug);
  if (!t) throw new ProviderError('That template isn’t available any more. Reload the page and pick another.');
  const blocked = templateBlocker(t, await usage(a.organisationId));
  if (blocked) throw new ProviderError(blocked);

  if (t.kind === 'starter') {
    const r = await createUploadApp({ organisationId: a.organisationId, name: t.name, files: t.files().map((f) => ({ path: f.path, data: Buffer.from(f.content, 'utf8') })), via: 'upload', template: t.slug }, actor);
    return { ref: r.ref };
  }

  const payload = await getPayloadClient();
  const same = await payload.find({ collection: 'launchpad-projects', where: { and: [{ organisation: { equals: a.organisationId } }, { name: { equals: t.name } }] }, limit: 1, depth: 0, overrideAccess: true });
  const { app } = await createApp({
    organisationId: a.organisationId, projectId: same.docs[0]?.id ?? null, projectName: same.docs[0] ? undefined : t.name, name: t.name,
    source: { kind: 'template', template: t.slug },
    build: { framework: t.label, buildPack: 'dockerfile', rootDirectory: '/' },
    port: t.port, healthCheckPath: t.healthCheckPath, env: [],
    // Its own database and the variables that connect it, before the first start: it can't come up without them
    beforeFirstDeploy: async (created) => {
      let db = null;
      if (t.database) {
        const made = await createDatabase(idOf(created.project), t.database, templateDbName(created.ref), actor);
        const full = await payload.findByID({ collection: 'launchpad-databases', id: made.id, depth: 0, overrideAccess: true });
        db = await connectionInfo(full);
        if (!db) throw new ProviderError('The database for this app didn’t start. Please try again.');
        await payload.update({ collection: 'launchpad-databases', id: made.id, overrideAccess: true, data: { linkedApps: [created.id] } });
      }
      const setupToken = crypto.randomBytes(24).toString('base64url');
      for (const v of t.env({ db, setupToken })) await upsertEnv(payload, created, v.key, v.value, actor);
    },
  }, actor);
  return { ref: app.ref };
}

/** The owner's link into a ready-made app's own admin (it carries the setup token); null for other apps. */
export async function templateAdminLink(app: LaunchpadApp): Promise<{ label: string; href: string } | null> {
  if (app.source?.kind !== 'template' || !app.network?.defaultHost) return null;
  const t = findTemplate(app.source.template ?? '');
  if (t?.kind !== 'app') return null;
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: app.id } }, { key: { equals: 'LAUNCHPAD_SETUP_TOKEN' } }] }, limit: 1, depth: 0, overrideAccess: true, showHiddenFields: true });
  const token = docs[0]?.valueEncrypted ? decrypt(docs[0].valueEncrypted as string) : '';
  return { label: t.admin.label, href: `https://${app.network.defaultHost}${t.admin.path(token)}` };
}
