import crypto from 'crypto';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { LaunchpadApp } from '@/cms/payload-types';
import { decrypt } from '@/lib/crypto';
import { getEntitlements } from './entitlements';
import { connectionInfo, createDatabase } from './manage';
import { ProviderError } from './provider';
import { createApp, templateDbName, upsertEnv, type Actor } from './service';
import { TEMPLATES, findTemplate, ownerPassword, ownerUsername, templateBlocker, type Template } from './templates';
import { createUploadApp } from './uploads';
import { loginToken } from './login-token';
import { launchpadAppsOf } from './build-sites';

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
    payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(organisationId), overrideAccess: true }),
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
      const { email, name } = await ownerDetails(a.organisationId, actor);
      const [firstName, ...rest] = name.split(/\s+/).filter(Boolean);
      const owner = { user: ownerUsername(email), password: ownerPassword(), email, firstName: firstName || 'Site', lastName: rest.join(' ') || 'Owner' };
      const env = t.env({ db, setupToken, owner, siteUrl: `https://${created.network?.defaultHost}`, title: `My ${t.name} site`, loginKey: crypto.randomBytes(32).toString('base64url') });
      for (const v of env) await upsertEnv(payload, created, v.key, v.value, actor);
    },
  }, actor);
  return { ref: app.ref };
}

/** Who the owner account of a ready-made app is made for: the person creating it, else the account's owner. */
async function ownerDetails(organisationId: number, actor: Actor): Promise<{ email: string; name: string }> {
  const payload = await getPayloadClient();
  const byId = actor.customerId ? await payload.findByID({ collection: 'customers', id: actor.customerId, depth: 0, overrideAccess: true }).catch(() => null) : null;
  if (byId?.email) return { email: byId.email, name: byId.name ?? '' };
  const { docs } = await payload.find({ collection: 'memberships', where: { and: [{ organisation: { equals: organisationId } }, { role: { equals: 'owner' } }] }, sort: 'createdAt', limit: 1, depth: 1, overrideAccess: true });
  const customer = docs[0] && typeof docs[0].customer === 'object' ? (docs[0].customer as { email?: string; name?: string } | null) : null;
  return { email: customer?.email || 'owner@remotegeeks.online', name: customer?.name ?? '' };
}

async function envValues(appId: number, keys: string[]): Promise<Record<string, string>> {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-env-vars', where: { and: [{ app: { equals: appId } }, { key: { in: keys } }] }, limit: keys.length, depth: 0, overrideAccess: true, showHiddenFields: true });
  return Object.fromEntries(docs.filter((d) => d.valueEncrypted).map((d) => [d.key, decrypt(d.valueEncrypted as string)]));
}

export type TemplateAdmin = {
  label: string;
  /** The dashboard's sign-in address (signs the owner in), or the setup-lock link for apps made before accounts */
  href: string;
  /** The owner account the app made for itself (never the password: that is revealed on request) */
  account: { user: string; email: string; signInUrl: string; passwordKey: string; note: string | null } | null;
};

/** The owner's way into a ready-made app's own admin; null for other apps. */
export async function templateAdminLink(app: LaunchpadApp): Promise<TemplateAdmin | null> {
  if (app.source?.kind !== 'template' || !app.network?.defaultHost) return null;
  const t = findTemplate(app.source.template ?? '');
  if (t?.kind !== 'app') return null;
  const host = `https://${app.network.defaultHost}`;
  if (t.account) {
    const v = await envValues(app.id, [t.account.userKey, t.account.loginKey, ...(t.account.emailKey ? [t.account.emailKey] : [])]);
    if (v[t.account.userKey] && v[t.account.loginKey]) {
      return { label: t.admin.label, href: `/api/launchpad/apps/${encodeURIComponent(app.ref)}/admin-login`, account: { user: v[t.account.userKey], email: t.account.emailKey ? v[t.account.emailKey] ?? '' : '', signInUrl: `${host}${t.account.signInPath}`, passwordKey: t.account.passwordKey, note: t.account.note ?? null } };
    }
  }
  const v = await envValues(app.id, ['LAUNCHPAD_SETUP_TOKEN']);
  return { label: t.admin.label, href: `${host}${t.admin.path(v.LAUNCHPAD_SETUP_TOKEN ?? '')}`, account: null };
}

/** Where the dashboard's sign-in button sends the owner: the app, with a fresh one-time sign-in link. Null if it has none. */
export async function templateLoginUrl(app: LaunchpadApp): Promise<string | null> {
  if (app.source?.kind !== 'template' || !app.network?.defaultHost) return null;
  const t = findTemplate(app.source.template ?? '');
  if (t?.kind !== 'app' || !t.account) return null;
  const key = (await envValues(app.id, [t.account.loginKey]))[t.account.loginKey];
  return key ? `https://${app.network.defaultHost}${t.account.loginPath(loginToken(key))}` : null;
}
