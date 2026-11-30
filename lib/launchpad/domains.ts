import crypto from 'crypto';
import { getPayload, type Payload } from 'payload';
import config from '@payload-config';
import type { Domain, LaunchpadApp, LaunchpadAppDomain } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { lookup } from '@/lib/email/resolve';
import { getProvider, providerName, ProviderError } from './provider';
import { appDomain } from './service';

/**
 * Custom domains for Launchpad apps.
 * 1. The customer adds a hostname. It can belong to only one app on the whole platform.
 * 2. We show the DNS records: a TXT record proving ownership, plus a CNAME (subdomain) or A record (apex).
 * 3. Checks run on demand and in the background; once both records are right we attach the domain in
 *    the engine, which issues the HTTPS certificate.
 * If the domain is registered with RemoteGeeks (our DNS or a connected Cloudflare), we add the records ourselves.
 * In preview mode (mock engine) DNS checks are simulated and no real DNS records are ever changed.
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

export async function addAppDomain(app: LaunchpadApp, input: string, actor: { customerId?: number }) {
  const payload = await getPayloadClient();
  const host = normaliseHostname(input);
  if (!host) throw new ProviderError('Enter a domain like shop.example.com or example.com.');
  const reserved = [appDomain(), 'remotegeeks.com', 'remotegeeks.online'];
  if (reserved.some((r) => host === r || host.endsWith(`.${r}`))) throw new ProviderError('That domain belongs to RemoteGeeks. Use a domain you own.');
  const taken = await payload.find({ collection: 'launchpad-app-domains', where: { hostname: { equals: host } }, limit: 1, depth: 0, overrideAccess: true });
  if (taken.docs[0]) {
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

/** Re-checks DNS for one domain; attaches it in the engine when both records are right. */
export async function checkAppDomain(rec: LaunchpadAppDomain, app: LaunchpadApp) {
  const payload = await getPayloadClient();
  const now = new Date().toISOString();
  let txtOk = false;
  let routeOk = false;
  let seen: string[] = [];
  if (providerName() === 'mock') {
    // Preview: DNS "propagates" 20 seconds after the domain is added
    txtOk = routeOk = Date.now() - new Date(rec.createdAt).getTime() > 20_000;
    seen = routeOk ? ['(simulated)'] : [];
  } else {
    const [txt, cname, a] = await Promise.all([
      lookup(`_launchpad.${rec.hostname}`, 'TXT'),
      isApex(rec.hostname) ? Promise.resolve([] as string[]) : lookup(rec.hostname, 'CNAME'),
      lookup(rec.hostname, 'A'),
    ]);
    txtOk = txt.some((t) => t.trim() === `launchpad-verify=${rec.verifyToken}`);
    const target = app.network?.defaultHost ?? '';
    routeOk = isApex(rec.hostname) ? a.includes(appServerIp()) : cname.some((c) => c.toLowerCase() === target) || a.includes(appServerIp());
    seen = [...cname, ...a];
  }
  const dnsStatus = txtOk && routeOk ? 'ok' : seen.length && !routeOk ? 'wrong' : 'pending';
  const data: Partial<LaunchpadAppDomain> = { dnsStatus, lastCheckedAt: now, lastCheck: { txtOk, routeOk, seen } };
  if (dnsStatus === 'ok' && !rec.verifiedAt && app.providerRef && app.status !== 'suspended') {
    await getProvider().addDomain(app.providerRef, rec.hostname);
    data.verifiedAt = now;
    await audit(payload, { action: 'launchpad.domain_verified', actorType: 'system', entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host: rec.hostname, app: app.ref } });
  }
  if ((data.verifiedAt ?? rec.verifiedAt) && app.providerRef) data.sslStatus = (await getProvider().getDomainStatus(app.providerRef, rec.hostname)).ssl;
  return payload.update({ collection: 'launchpad-app-domains', id: rec.id, overrideAccess: true, data });
}

export async function removeAppDomain(rec: LaunchpadAppDomain, app: LaunchpadApp, actor: { customerId?: number }) {
  const payload = await getPayloadClient();
  if (rec.verifiedAt && app.providerRef) await getProvider().removeDomain(app.providerRef, rec.hostname);
  await payload.delete({ collection: 'launchpad-app-domains', id: rec.id, overrideAccess: true });
  await audit(payload, { action: 'launchpad.domain_removed', actorType: 'customer', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-app-domains', entityId: String(rec.id), meta: { host: rec.hostname, app: app.ref } });
}

/** Background: re-check domains still waiting for DNS (worker tick). */
export async function checkPendingDomains() {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { or: [{ dnsStatus: { not_equals: 'ok' } }, { sslStatus: { equals: 'pending' } }] }, limit: 50, depth: 1, overrideAccess: true });
  for (const d of docs) {
    const app = typeof d.app === 'object' ? d.app : null;
    if (app) await checkAppDomain({ ...d, app: app.id }, app).catch((err) => console.error('[launchpad] domain check failed', d.hostname, err));
  }
}
