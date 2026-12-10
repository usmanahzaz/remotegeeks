import crypto from 'crypto';
import { getPayload, type Payload } from 'payload';
import config from '@payload-config';
import type { Domain, LaunchpadApp, LaunchpadAppDomain } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { evaluateDns, gatherDns, type DnsVerdict, type Problem } from './dns-check';
import { getProvider, providerName, ProviderError } from './provider';
import { appDomain } from './service';
import { isBuildSite } from './build-sites';

/**
 * Custom domains for Launchpad apps.
 * 1. The customer adds a hostname. It can belong to only one app on the whole platform.
 * 2. We show the DNS records: a TXT record proving ownership, plus a CNAME (subdomain) or A record (apex).
 * 3. Checks run on demand and in the background; once both records are right we attach the domain in
 *    the engine, which issues the HTTPS certificate.
 * If the domain is registered with RemoteGeeks (our DNS or a connected Cloudflare), we add the records ourselves.
 * DNS checks are real (public DNS). Only with LAUNCHPAD_SIMULATE_DNS=true are they simulated, for demos.
 * In preview mode (mock engine) we never write DNS records for the customer, since nothing would answer them.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/** Two-part public suffixes, so example.co.uk counts as an apex domain. Not exhaustive: just the common ones. */
const TWO_PART = /\.(co|com|org|net|ac|gov|ltd|plc|me|edu)\.(uk|au|nz|za|in|pk|ae|jp|br|sg|my|tr|mx|ar)$|\.(com|net|org)\.(pk|ae|sa|eg|ng|cn|hk|tw)$/;

export const appServerIp = () => process.env.LAUNCHPAD_APP_SERVER_IP || '203.0.113.10';

export function normaliseHostname(input: string): string | null {
  const h = input.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  if (h.length > 253 || !/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return null;
  return h;
}

export const isApex = (host: string) => host.split('.').length === (TWO_PART.test(host) ? 3 : 2);

export type DnsInstruction = { type: 'TXT' | 'CNAME' | 'A'; name: string; host: string; value: string; why: string };

export function instructionsFor(rec: Pick<LaunchpadAppDomain, 'hostname' | 'verifyToken'>, app: Pick<LaunchpadApp, 'network'>, zone?: string | null): DnsInstruction[] {
  const host = rec.hostname;
  const zoneName = zone ?? (isApex(host) ? host : host.split('.').slice(1).join('.'));
  const rel = (name: string) => (name === zoneName ? '@' : name.endsWith(`.${zoneName}`) ? name.slice(0, -zoneName.length - 1) : name);
  const out: DnsInstruction[] = [
    { type: 'TXT', name: `_launchpad.${host}`, host: rel(`_launchpad.${host}`), value: `launchpad-verify=${rec.verifyToken}`, why: 'Proves you own this domain.' },
  ];
  if (isApex(host)) out.push({ type: 'A', name: host, host: '@', value: appServerIp(), why: 'Sends visitors to your app (root domains can’t use CNAME).' });
  else out.push({ type: 'CNAME', name: host, host: rel(host), value: app.network?.defaultHost ?? '', why: 'Sends visitors to your app.' });
  return out;
}

/** The customer's own RemoteGeeks domain this hostname sits under (same organisation), if any. */
async function ownDomainFor(payload: Payload, host: string, organisationId: number): Promise<Domain | null> {
  const parts = host.split('.');
  const candidates = parts.map((_, i) => parts.slice(i).join('.')).filter((c) => c.includes('.'));
  const { docs } = await payload.find({ collection: 'domains', where: { and: [{ name: { in: candidates } }, { organisation: { equals: organisationId } }] }, limit: 5, depth: 0, overrideAccess: true });
  return docs.sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

/** How long an unverified domain claim blocks other accounts. */
export const UNVERIFIED_CLAIM_MS = 72 * 3_600_000;

export async function addAppDomain(app: LaunchpadApp, input: string, actor: { customerId?: number }) {
  const payload = await getPayloadClient();
  const host = normaliseHostname(input);
  if (!host) throw new ProviderError('Enter a domain like shop.example.com or example.com.');
  const reserved = [appDomain(), 'remotegeeks.com', 'remotegeeks.online'];
  if (reserved.some((r) => host === r || host.endsWith(`.${r}`))) throw new ProviderError('That domain belongs to RemoteGeeks. Use a domain you own.');
  const taken = await payload.find({ collection: 'launchpad-app-domains', where: { hostname: { equals: host } }, limit: 1, depth: 0, overrideAccess: true });
  const prior = taken.docs[0];
  // An unproven claim by another account stops blocking anyone after 72 hours (it was never attached anywhere)
  if (prior && idOf(prior.app) !== app.id && !prior.verifiedAt && Date.now() - new Date(prior.createdAt).getTime() > UNVERIFIED_CLAIM_MS) {
    await payload.delete({ collection: 'launchpad-app-domains', id: prior.id, overrideAccess: true });
    await audit(payload, { action: 'launchpad.domain_claim_released', actorType: 'system', entity: 'launchpad-app-domains', entityId: String(prior.id), meta: { host, fromOrg: idOf(prior.organisation), toApp: app.ref } });
    taken.docs.shift();
  }
  // A domain another account proved long ago may have changed hands: if its DNS no longer shows that account's proof
  // and no longer points at that app, the old claim is released so the domain's new owner can connect it
  const held = taken.docs[0];
  if (held && idOf(held.app) !== app.id && held.verifiedAt) {
    const other = await payload.findByID({ collection: 'launchpad-apps', id: idOf(held.app), depth: 0, overrideAccess: true }).catch(() => null);
    const verdict = evaluateDns(
      { host, token: held.verifyToken ?? '', apex: isApex(host), cnameTarget: other?.network?.defaultHost ?? '', serverIp: appServerIp(), serverIpv6: process.env.LAUNCHPAD_APP_SERVER_IPV6 || null },
      await gatherDns(host),
    );
    if (!verdict.txtOk && !verdict.routeOk) {
      if (other?.providerRef && !held.disabledReason) await getProvider().removeDomain(other.providerRef, host).catch((err) => console.error('[launchpad] stale domain detach failed', host, err));
      await payload.delete({ collection: 'launchpad-app-domains', id: held.id, overrideAccess: true });
      await audit(payload, { action: 'launchpad.domain_claim_released', actorType: 'system', entity: 'launchpad-app-domains', entityId: String(held.id), meta: { host, fromOrg: idOf(held.organisation), toApp: app.ref, reason: 'DNS no longer points to the old app' } });
      await notifyDomain(payload, idOf(held.organisation), `${host} was removed from ${other?.name ?? 'your app'}`, `${host} no longer points to ${other?.name ?? 'your app'} and another account has connected it, so it was removed from your app.`).catch(() => undefined);
      taken.docs.shift();
    }
  }
  // Unproven claims: an account can hold only a few at a time (they block other accounts for 72 hours)
  if (!taken.docs[0]) {
    const pending = await payload.count({ collection: 'launchpad-app-domains', where: { and: [{ organisation: { equals: idOf(app.organisation) } }, { verifiedAt: { exists: false } }] }, overrideAccess: true });
    if (pending.totalDocs >= 20) throw new ProviderError('You have 20 domains waiting for their DNS records. Finish or remove some of those first.');
  }
  if (taken.docs[0]) {
    if (idOf(taken.docs[0].app) !== app.id && !taken.docs[0].verifiedAt) throw new ProviderError('Another Launchpad account has started connecting this domain but hasn’t proved it owns it yet. If it’s yours, try again in 72 hours or contact support.');
    throw new ProviderError(idOf(taken.docs[0].app) === app.id ? 'This domain is already on this app.' : 'This domain is already connected to another Launchpad app. Remove it there first.');
  }
  const count = await payload.count({ collection: 'launchpad-app-domains', where: { app: { equals: app.id } }, overrideAccess: true });
  if (count.totalDocs >= 10) throw new ProviderError('An app can have up to 10 custom domains.');
  const own = await ownDomainFor(payload, host, idOf(app.organisation));
  const rec = await payload.create({
    collection: 'launchpad-app-domains',
    overrideAccess: true,
    data: { organisation: idOf(app.organisation), app: app.id, hostname: host, domain: own?.id, verifyToken: crypto.randomBytes(12).toString('hex'), dnsStatus: 'pending', sslStatus: 'pending' },
  });
  await audit(payload, { action: 'launchpad.domain_added', actorType: actor.customerId ? 'customer' : 'system', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host, app: app.ref, ownDomain: !!own } });
  return { rec, own };
}

/** Whether we can add the records for the customer: domain with RemoteGeeks, on our DNS or connected Cloudflare, real engine. */
export async function canAutoConfigure(rec: LaunchpadAppDomain) {
  if (providerName() === 'mock' || !rec.domain) return false;
  const payload = await getPayloadClient();
  const doc = await payload.findByID({ collection: 'domains', id: idOf(rec.domain), depth: 0, overrideAccess: true }).catch(() => null);
  return !!doc && (doc.dnsMode === 'supplier' || doc.dnsMode === 'cloudflare');
}

export async function autoConfigure(rec: LaunchpadAppDomain, app: LaunchpadApp, actor: { customerId?: number }) {
  if (!(await canAutoConfigure(rec))) throw new ProviderError('We can’t change DNS for this domain. Add the records at your DNS provider.');
  const payload = await getPayloadClient();
  const doc = await payload.findByID({ collection: 'domains', id: idOf(rec.domain), depth: 0, overrideAccess: true });
  const { dnsBackend } = await import('@/lib/cloudflare/service');
  const backend = await dnsBackend(payload, doc);
  if (!backend) throw new ProviderError('DNS is temporarily unavailable. Try again shortly.');
  const existing = await backend.list().catch(() => []);
  for (const i of instructionsFor(rec, app, doc.name)) {
    const same = existing.find((r) => r.type === i.type && r.host === i.host);
    if (same && same.value.replace(/\.$/, '') === i.value) continue;
    if (same && i.type !== 'TXT') throw new ProviderError(`There’s already a ${i.type} record for ${i.name}. Remove it in DNS first, so we don’t replace something you use.`);
    await backend.add({ type: i.type, host: i.host, value: i.value, ttl: 300, proxied: false } as never);
  }
  await audit(payload, { action: 'launchpad.domain_dns_configured', actorType: 'customer', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host: rec.hostname } });
}

/** Simulated DNS for demos only (LAUNCHPAD_SIMULATE_DNS=true): a domain "connects" 20 seconds after it's added. */
export const simulateDns = () => process.env.LAUNCHPAD_SIMULATE_DNS === 'true';

/** When to check again: often at first (people add records right after), then less, then daily. */
export function nextCheckDelay(addedAt: string, now = Date.now()) {
  const age = now - new Date(addedAt).getTime();
  if (age < 15 * 60_000) return 60_000; // first 15 min: every minute
  if (age < 2 * 3_600_000) return 5 * 60_000; // first 2 h: every 5 min
  if (age < 2 * 86_400_000) return 30 * 60_000; // first 2 days: every 30 min
  return 6 * 3_600_000; // after that: every 6 h
}

type CheckState = { txtOk?: boolean; routeOk?: boolean; seen?: string[]; problems?: Problem[]; notices?: Record<string, boolean>; provider?: string | null };

/** Where the domain's DNS is hosted (key into PROVIDERS), from its live nameservers. */
async function dnsHostOf(host: string): Promise<string | null> {
  const { lookupNameservers, identifyProvider } = await import('@/lib/email/dns-provider');
  const ns = await lookupNameservers(host).catch(() => [] as string[]);
  return identifyProvider(ns, ['ns1.remotegeeks.com', 'ns2.remotegeeks.com'])?.key ?? null;
}

async function notifyDomain(payload: Payload, orgId: number, subject: string, text: string) {
  const { notifyCustomer } = await import('@/lib/billing/notify');
  await notifyCustomer(payload, orgId, subject, `<p>${text}</p>`).catch(() => undefined);
}

/** Re-checks DNS for one domain (real public DNS); attaches it in the engine when everything is right. */
export async function checkAppDomain(rec: LaunchpadAppDomain, app: LaunchpadApp) {
  const payload = await getPayloadClient();
  const now = new Date().toISOString();
  const prev = (rec.lastCheck ?? {}) as CheckState;
  const notices = { ...(prev.notices ?? {}) };
  let verdict: DnsVerdict;
  if (simulateDns()) {
    const ok = Date.now() - new Date(rec.createdAt).getTime() > 20_000;
    verdict = { txtOk: ok, routeOk: ok, status: ok ? 'ok' : 'pending', problems: [], seen: ok ? ['(simulated)'] : [] };
  } else {
    verdict = evaluateDns(
      { host: rec.hostname, token: rec.verifyToken ?? '', apex: isApex(rec.hostname), cnameTarget: app.network?.defaultHost ?? '', serverIp: appServerIp(), serverIpv6: process.env.LAUNCHPAD_APP_SERVER_IPV6 || null },
      await gatherDns(rec.hostname),
    );
  }
  const data: Partial<LaunchpadAppDomain> = {
    dnsStatus: verdict.status,
    lastCheckedAt: now,
    nextCheckAt: new Date(Date.now() + nextCheckDelay(rec.createdAt)).toISOString(),
  };
  const enabled = !rec.disabledReason && app.status !== 'suspended';
  if (verdict.status === 'ok' && !rec.verifiedAt && app.providerRef && enabled) {
    await getProvider().addDomain(app.providerRef, rec.hostname);
    data.verifiedAt = now;
    await audit(payload, { action: 'launchpad.domain_verified', actorType: 'system', entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host: rec.hostname, app: app.ref } });
  }
  const verified = data.verifiedAt ?? rec.verifiedAt;
  if (verified && app.providerRef && enabled) {
    const ssl = await getProvider().getDomainStatus(app.providerRef, rec.hostname);
    data.sslStatus = ssl.ssl;
    // A certificate still not issued an hour after DNS was right means something is in the way
    if (ssl.ssl === 'pending' && Date.now() - new Date(verified).getTime() > 3_600_000) {
      data.sslStatus = 'error';
      if (!verdict.problems.length) verdict.problems.push({ code: 'route_wrong', text: 'The HTTPS certificate couldn’t be issued yet. Check that no other A, AAAA or CNAME record exists for this name and that Cloudflare’s proxy is off.' });
    }
    if (data.sslStatus === 'active' && !notices.live) {
      notices.live = true;
      await notifyDomain(payload, idOf(app.organisation), `${rec.hostname} is live`, `Your domain ${rec.hostname} is connected to ${app.name} with HTTPS.`);
    }
  }
  if (!verified && Date.now() - new Date(rec.createdAt).getTime() > 86_400_000 && !notices.stuck) {
    notices.stuck = true;
    await notifyDomain(payload, idOf(app.organisation), `${rec.hostname} isn’t connected yet`, `We still can’t see the DNS records for ${rec.hostname} after a day. ${verdict.problems[0]?.text ?? ''} Open the Domains tab of ${app.name} in Launchpad for the exact records.`);
  }
  const provider = prev.provider !== undefined ? prev.provider : simulateDns() ? null : await dnsHostOf(rec.hostname);
  data.lastCheck = { txtOk: verdict.txtOk, routeOk: verdict.routeOk, seen: verdict.seen, problems: verdict.problems, notices, provider };
  return payload.update({ collection: 'launchpad-app-domains', id: rec.id, overrideAccess: true, data });
}

/**
 * Launchpad billing or plan changes: stop serving a domain (kept in the account) or serve it again. Domains on Geekie
 * sites are left alone: those sites are paid for by the Geekie plan, which switches their domains itself.
 */
export async function setDomainsEnabled(payload: Payload, orgId: number, enabled: boolean, reason: string) {
  await switchDomains(payload, orgId, enabled, reason, 'launchpad');
}

/** Geekie plan changes: the same switch, for domains on Geekie sites only. */
export async function setBuildSiteDomainsEnabled(payload: Payload, orgId: number, enabled: boolean, reason: string) {
  await switchDomains(payload, orgId, enabled, reason, 'build');
}

async function switchDomains(payload: Payload, orgId: number, enabled: boolean, reason: string, which: 'launchpad' | 'build') {
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { organisation: { equals: orgId } }, limit: 500, depth: 1, overrideAccess: true });
  for (const d of docs) {
    const app = typeof d.app === 'object' ? d.app : null;
    if ((app ? isBuildSite(app) : false) !== (which === 'build')) continue;
    if (!enabled && !d.disabledReason) {
      if (d.verifiedAt && app?.providerRef) await getProvider().removeDomain(app.providerRef, d.hostname).catch((err) => console.error('[launchpad] domain detach failed', d.hostname, err));
      await payload.update({ collection: 'launchpad-app-domains', id: d.id, overrideAccess: true, data: { disabledReason: reason } });
    } else if (enabled && d.disabledReason === reason) {
      if (d.verifiedAt && app?.providerRef && app.status !== 'suspended') await getProvider().addDomain(app.providerRef, d.hostname).catch((err) => console.error('[launchpad] domain attach failed', d.hostname, err));
      await payload.update({ collection: 'launchpad-app-domains', id: d.id, overrideAccess: true, data: { disabledReason: null } });
    }
  }
}

export async function removeAppDomain(rec: LaunchpadAppDomain, app: LaunchpadApp, actor: { customerId?: number }) {
  const payload = await getPayloadClient();
  if (rec.verifiedAt && app.providerRef && !rec.disabledReason) await getProvider().removeDomain(app.providerRef, rec.hostname);
  await payload.delete({ collection: 'launchpad-app-domains', id: rec.id, overrideAccess: true });
  await audit(payload, { action: 'launchpad.domain_removed', actorType: 'customer', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host: rec.hostname, app: app.ref } });
}

/** Background (worker tick): re-check domains that are due, waiting for DNS or a certificate. */
export async function checkPendingDomains() {
  const payload = await getPayloadClient();
  const now = new Date().toISOString();
  const { docs } = await payload.find({
    collection: 'launchpad-app-domains',
    where: { and: [{ disabledReason: { exists: false } }, { or: [{ dnsStatus: { not_equals: 'ok' } }, { sslStatus: { not_equals: 'active' } }] }, { or: [{ nextCheckAt: { exists: false } }, { nextCheckAt: { less_than_equal: now } }] }] },
    limit: 50, depth: 1, overrideAccess: true,
  });
  for (const d of docs) {
    const app = typeof d.app === 'object' ? d.app : null;
    if (app) await checkAppDomain({ ...d, app: app.id, domain: d.domain ? idOf(d.domain) : null }, app).catch((err) => console.error('[launchpad] domain check failed', d.hostname, err));
  }
}
