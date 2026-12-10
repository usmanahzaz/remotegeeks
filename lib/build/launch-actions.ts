'use server';

import { audit } from '@/cms/audit';
import type { LaunchpadApp, LaunchpadAppDomain } from '@/cms/payload-types';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { countryOptions } from '@/lib/domains/countries';
import { getDomainPrices, getEmailPlanPrices, getWorkspacePlanPrices, type EmailPlanPrice, type WorkspacePlanPrice } from '@/lib/pricing/catalog';
import { addAppDomain, autoConfigure, canAutoConfigure, checkAppDomain, instructionsFor, removeAppDomain, type DnsInstruction } from '@/lib/launchpad/domains';
import { ProviderError } from '@/lib/launchpad/provider';
import type { Contact } from '@/lib/suppliers/types';
import { buildOpen } from './flags';
import { buildEntitlements } from './plans';
import { ADDONS } from './addons';

/**
 * The builder's Launchpad tab. Nothing here is a new product: domains, Premium Email and Google Workspace are the
 * portal's own, with the portal's prices, cart and checkout (the tab shows the same components). The one thing it adds
 * is connecting a domain to this Geekie site, which uses Launchpad's domain setup on the site's Launchpad app. Whether
 * a Geekie site may have its own domain is decided by the Geekie plan (customDomain), not the Launchpad plan.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const idOf = (v: number | { id: number } | null | undefined) => (typeof v === 'object' && v ? v.id : Number(v));
const SORRY = 'Something went wrong on our side. Please try again in a moment.';
class Refusal extends Error {}

function fail(err: unknown): { ok: false; error: string } {
  if (err instanceof Refusal) return { ok: false, error: err.message };
  if (err instanceof ProviderError) return { ok: false, error: err.userMessage };
  console.error('[build] launch action failed', err);
  return { ok: false, error: SORRY };
}

export type SiteDomain = {
  id: number;
  hostname: string;
  state: 'connected' | 'securing' | 'waiting' | 'wrong' | 'paused';
  note: string;
  /** Records to add at the customer's DNS provider, when we can't add them */
  records: DnsInstruction[];
  /** We can add the records ourselves (domain with RemoteGeeks, on our DNS or connected Cloudflare) */
  auto: boolean;
};

type Prefill = { contact: Partial<Contact>; needsContact: boolean; adminName: { first: string; last: string; email: string } };

export type LaunchData = {
  site: { live: boolean; url: string | null };
  plan: string | null;
  /** The Geekie plan lets this site use its own domain */
  canConnect: boolean;
  /** The Geekie plan includes a database (bookings, accounts, stored data) */
  hasDatabase: boolean;
  /** Owners and developers connect domains; owners and billing members buy */
  canManage: boolean;
  canBuy: boolean;
  siteDomains: SiteDomain[];
  /** The account's active domains, for "Use here" and for email */
  domains: { name: string; onRemoteGeeksDns: boolean }[];
  /** Same data the portal's checkout pages load */
  domainSuggestions: { extension: string; price: number; regular: number; transfer: number | null }[];
  emailPlans: EmailPlanPrice[];
  workspacePlans: WorkspacePlanPrice[];
  emailDomains: string[];
  workspaceDomains: string[];
  countries: { code: string; name: string }[];
  hasDefaultDns: boolean;
  prefill: Prefill;
  addonInterest: string[];
  /** Domains paid for and still being registered */
  registering: string[];
};

async function context(projectId: number) {
  if (!buildOpen()) throw new Refusal('Coming soon.');
  const c = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'build-projects', where: { and: [{ id: { equals: Number(projectId) } }, { organisation: { equals: c.organisation.id } }] }, limit: 1, depth: 0, overrideAccess: true });
  const project = docs[0];
  if (!project) throw new Refusal('That project doesn’t exist, or belongs to another account.');
  const app = project.app ? await payload.findByID({ collection: 'launchpad-apps', id: idOf(project.app), depth: 0, overrideAccess: true }).catch(() => null) : null;
  return { ...c, payload, project, app };
}

function describe(rec: LaunchpadAppDomain, app: LaunchpadApp, zone: string | null, auto: boolean): SiteDomain {
  const base = { id: rec.id, hostname: rec.hostname, auto, records: [] as DnsInstruction[] };
  if (rec.disabledReason) return { ...base, state: 'paused', note: `Paused: ${rec.disabledReason}.` };
  if (rec.verifiedAt && rec.sslStatus === 'active') return { ...base, state: 'connected', note: 'Connected, with https.' };
  if (rec.verifiedAt) return { ...base, state: 'securing', note: 'Connected. Setting up https, which can take a few minutes.' };
  const records = auto ? [] : instructionsFor(rec, app, zone);
  if (rec.dnsStatus === 'wrong') return { ...base, records, state: 'wrong', note: auto ? 'This domain points somewhere else. Use “Set up DNS for me” to fix it.' : 'This domain points somewhere else. Change the records below at your DNS provider.' };
  return { ...base, records, state: 'waiting', note: auto ? 'Waiting for DNS. This usually takes a few minutes.' : 'Add these records at your DNS provider. We check every few minutes.' };
}

async function siteDomainsOf(payload: Awaited<ReturnType<typeof getPayloadClient>>, app: LaunchpadApp | null): Promise<SiteDomain[]> {
  if (!app) return [];
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { app: { equals: app.id } }, sort: 'createdAt', limit: 20, depth: 0, overrideAccess: true });
  const out: SiteDomain[] = [];
  for (const rec of docs) {
    const own = rec.domain ? await payload.findByID({ collection: 'domains', id: idOf(rec.domain), depth: 0, overrideAccess: true }).catch(() => null) : null;
    out.push(describe(rec, app, own?.name ?? null, await canAutoConfigure(rec)));
  }
  return out;
}

/** Everything the Launchpad tab shows, loaded when the tab opens. */
export async function launchData(projectId: number): Promise<Result<{ data: LaunchData }>> {
  try {
    const { payload, organisation, customer, role, app } = await context(projectId);
    const [ent, prices, emailPlans, workspacePlans, domains, emailServices, workspaceServices, lastItems, settings, interest, inProgress] = await Promise.all([
      buildEntitlements(payload, organisation.id),
      getDomainPrices(),
      getEmailPlanPrices(),
      getWorkspacePlanPrices(),
      payload.find({ collection: 'domains', where: { organisation: { equals: organisation.id }, status: { equals: 'active' } }, sort: 'name', limit: 200, depth: 0, overrideAccess: true }),
      payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'email' }, status: { not_equals: 'cancelled' } }, limit: 200, depth: 0, overrideAccess: true }),
      payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'workspace' }, status: { not_equals: 'cancelled' } }, limit: 200, depth: 0, overrideAccess: true }),
      payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', limit: 5, depth: 0, overrideAccess: true }),
      payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true }),
      payload.find({ collection: 'audit-log', where: { and: [{ action: { equals: 'build.addon_interest' } }, { actorId: { equals: String(customer.id) } }] }, limit: 50, depth: 0, overrideAccess: true }).catch(() => ({ docs: [] as { meta?: unknown }[] })),
      payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id }, kind: { in: ['domain_register', 'domain_transfer'] }, status: { in: ['paid', 'provisioning', 'waiting_funds', 'waiting_supplier'] } }, sort: '-createdAt', limit: 20, depth: 0, overrideAccess: true }),
    ]);
    const suggested = (prices.some((p) => p.popular) ? prices.filter((p) => p.popular) : prices).slice(0, 6);
    const emailTaken = new Set(emailServices.docs.map((e) => e.domain));
    const workspaceTaken = new Set(workspaceServices.docs.map((e) => e.domain));
    const last = lastItems.docs.map((i) => (i.details as { contact?: Contact } | null)?.contact).find(Boolean);
    const a = organisation.billingAddress ?? {};
    const [first, ...rest] = (customer.name ?? '').split(' ');
    const live = !!app?.currentDeployment && app.status !== 'suspended';
    return {
      ok: true,
      data: {
        site: { live, url: app?.network?.defaultHost ? `https://${app.network.defaultHost}` : null },
        plan: ent.plan?.name ?? null,
        canConnect: ent.customDomain,
        hasDatabase: ent.database,
        canManage: role === 'owner' || role === 'developer',
        canBuy: role === 'owner' || role === 'billing',
        siteDomains: await siteDomainsOf(payload, app),
        domains: domains.docs.map((d) => ({ name: d.name, onRemoteGeeksDns: d.dnsMode === 'supplier' || d.dnsMode === 'cloudflare' })),
        domainSuggestions: suggested.map((p) => ({ extension: p.extension, price: p.promo ?? p.register, regular: p.register, transfer: p.transfer })),
        emailPlans,
        workspacePlans: workspacePlans.filter((p) => !p.contactSales),
        emailDomains: domains.docs.filter((d) => !emailTaken.has(d.name)).map((d) => d.name),
        workspaceDomains: domains.docs.filter((d) => !workspaceTaken.has(d.name)).map((d) => d.name),
        countries: countryOptions(),
        hasDefaultDns: (settings.defaultNameservers ?? []).length >= 2,
        prefill: {
          contact: last ?? { name: customer.name, email: customer.email, company: organisation.name.endsWith("'s account") ? '' : organisation.name, address1: a.line1 ?? '', city: a.city ?? '', country: a.country ?? '', zipcode: a.postalCode ?? '' },
          needsContact: !organisation.supplier?.customerId,
          adminName: { first: first ?? '', last: rest.join(' '), email: customer.email },
        },
        registering: inProgress.docs.map((i) => i.label).filter((n): n is string => !!n),
        addonInterest: interest.docs.map((d) => (d.meta as { addon?: string } | null)?.addon).filter((k): k is string => !!k),
      },
    };
  } catch (err) { return fail(err); }
}

async function manage(projectId: number) {
  const c = await context(projectId);
  if (!(c.role === 'owner' || c.role === 'developer')) throw new Refusal('Only account owners and developers can change this site’s domains.');
  return c;
}

/** Put a domain on this Geekie site. Domains with RemoteGeeks get their DNS records added for them. */
export async function connectSiteDomain(projectId: number, hostname: string): Promise<Result<{ domains: SiteDomain[] }>> {
  try {
    const { payload, organisation, customer, app } = await manage(projectId);
    if (!(await allowed('lpedit', `domain:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const ent = await buildEntitlements(payload, organisation.id);
    if (!ent.customDomain) return { ok: false, error: 'Your own domain on a Geekie site comes with the Starter plan and up.' };
    if (!app?.currentDeployment) return { ok: false, error: 'Put the site live first, then connect a domain to it.' };
    const actor = { customerId: customer.id };
    const { rec } = await addAppDomain(app, String(hostname ?? ''), actor);
    if (await canAutoConfigure(rec)) {
      // Our DNS: add the records now. If something already uses the name, the customer sees why and nothing is replaced.
      try { await autoConfigure(rec, app, actor); } catch (err) { if (!(err instanceof ProviderError)) throw err; }
    }
    await checkAppDomain(rec, app).catch((err) => console.warn('[build] first domain check failed', rec.hostname, err));
    return { ok: true, domains: await siteDomainsOf(payload, app) };
  } catch (err) { return fail(err); }
}

async function ownRec(payload: Awaited<ReturnType<typeof getPayloadClient>>, app: LaunchpadApp | null, id: number) {
  const rec = app ? await payload.findByID({ collection: 'launchpad-app-domains', id: Number(id), depth: 0, overrideAccess: true }).catch(() => null) : null;
  if (!app || !rec || idOf(rec.app) !== app.id) throw new Refusal('That domain isn’t on this site.');
  return { rec, app };
}

/** Check a domain's DNS again now (also runs by itself every few minutes). */
export async function checkSiteDomain(projectId: number, id: number): Promise<Result<{ domains: SiteDomain[] }>> {
  try {
    const { payload, organisation, app: a } = await context(projectId);
    if (!(await allowed('dnsscan', `lpdns:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const { rec, app } = await ownRec(payload, a, id);
    await checkAppDomain(rec, app);
    return { ok: true, domains: await siteDomainsOf(payload, app) };
  } catch (err) { return fail(err); }
}

/** Add the DNS records for a domain with RemoteGeeks. */
export async function fixSiteDomainDns(projectId: number, id: number): Promise<Result<{ domains: SiteDomain[] }>> {
  try {
    const { payload, organisation, customer, app: a } = await manage(projectId);
    if (!(await allowed('dnsfix', `lpdnsfix:${organisation.id}`))) return { ok: false, error: TOO_MANY };
    const { rec, app } = await ownRec(payload, a, id);
    await autoConfigure(rec, app, { customerId: customer.id });
    await checkAppDomain(rec, app);
    return { ok: true, domains: await siteDomainsOf(payload, app) };
  } catch (err) { return fail(err); }
}

export async function removeSiteDomain(projectId: number, id: number): Promise<Result<{ domains: SiteDomain[] }>> {
  try {
    const { payload, customer, app: a } = await manage(projectId);
    const { rec, app } = await ownRec(payload, a, id);
    await removeAppDomain(rec, app, { customerId: customer.id });
    return { ok: true, domains: await siteDomainsOf(payload, app) };
  } catch (err) { return fail(err); }
}

/** "Notify me" on an add-on that isn't ready: kept in the audit log for the team to follow up. */
export async function noteAddonInterest(addon: string): Promise<Result> {
  try {
    const { customer, organisation } = await requirePanel();
    if (!ADDONS.some((x) => x.key === addon)) return { ok: false, error: 'Unknown add-on.' };
    if (!(await allowed('form', `addon:${customer.id}`))) return { ok: false, error: TOO_MANY };
    const payload = await getPayloadClient();
    await audit(payload, { action: 'build.addon_interest', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'organisations', entityId: String(organisation.id), meta: { addon } });
    return { ok: true };
  } catch (err) { return fail(err); }
}
