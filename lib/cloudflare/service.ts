import type { Payload } from 'payload';
import { decrypt, isEncrypted } from '../crypto';
import { getRegistrar, supplierLogger } from '../suppliers';
import type { DnsRecord } from '../suppliers/types';
import { cloudflareFor, type CloudflareApi } from './client';
import type { Domain } from '@/cms/payload-types';

/** Cloudflare API for a saved connection (token decrypted on the server only). */
export async function apiForConnection(payload: Payload, connectionId: number): Promise<CloudflareApi | null> {
  const c = await payload.findByID({ collection: 'cloudflare-connections', id: connectionId, depth: 0, overrideAccess: true }).catch(() => null);
  if (!c?.tokenEncrypted || !isEncrypted(c.tokenEncrypted)) return null;
  return cloudflareFor(decrypt(c.tokenEncrypted));
}

/**
 * DNS records for a domain, wherever its DNS lives:
 *  - RemoteGeeks DNS → ResellerClub's DNS API
 *  - Cloudflare → the customer's Cloudflare zone
 * Returns null when we don't manage its DNS (custom nameservers).
 */
export type DnsBackend = {
  where: 'supplier' | 'cloudflare';
  list(): Promise<(DnsRecord & { id?: string; proxied?: boolean })[]>;
  add(r: DnsRecord & { proxied?: boolean }): Promise<void>;
  remove(r: DnsRecord): Promise<void>;
};

export async function dnsBackend(payload: Payload, domain: Domain): Promise<DnsBackend | null> {
  if (domain.dnsMode === 'cloudflare') {
    const zoneId = domain.cloudflare?.zoneId;
    const conn = domain.cloudflare?.connection;
    const api = zoneId && conn ? await apiForConnection(payload, typeof conn === 'object' ? conn.id : conn) : null;
    if (!api || !zoneId) return null;
    return {
      where: 'cloudflare',
      list: () => api.listRecords(zoneId, domain.name),
      add: (r) => api.addRecord(zoneId, domain.name, r),
      remove: async (r) => {
        const match = (await api.listRecords(zoneId, domain.name)).find((x) => x.type === r.type && x.host === r.host && x.value.replace(/\.$/, '') === r.value.replace(/\.$/, ''));
        if (match) await api.deleteRecord(zoneId, match.id);
      },
    };
  }
  if (domain.dnsMode === 'supplier') {
    const s = await getRegistrar(payload, supplierLogger(payload));
    if (!s) return null;
    return { where: 'supplier', list: () => s.registrar.listDns(domain.name), add: (r) => s.registrar.addDns(domain.name, r), remove: (r) => s.registrar.deleteDns(domain.name, r) };
  }
  return null;
}

/** Ask Cloudflare whether the zone is active yet; email the customer the first time it is. */
export async function refreshZone(payload: Payload, domain: Domain, opts: { recheck?: boolean } = {}) {
  const zoneId = domain.cloudflare?.zoneId;
  const conn = domain.cloudflare?.connection;
  if (!zoneId || !conn) return null;
  const api = await apiForConnection(payload, typeof conn === 'object' ? conn.id : conn);
  if (!api) return null;
  if (opts.recheck) await api.recheck(zoneId);
  const zone = await api.zone(zoneId);
  const wasActive = domain.cloudflare?.status === 'active';
  await payload.update({
    collection: 'domains', id: domain.id, overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: { cloudflare: { ...domain.cloudflare, connection: typeof conn === 'object' ? conn.id : conn, status: zone.status, nameservers: zone.nameservers, checkedAt: new Date().toISOString() } },
  });
  if (zone.status === 'active' && !wasActive) {
    const { notifyCustomer } = await import('../billing/notify');
    const { layout } = await import('../../cms/emails');
    const base = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
    await notifyCustomer(payload, domain.organisation as number, `${domain.name} is connected to Cloudflare`, layout(`${domain.name} is on Cloudflare`, `<p>Cloudflare is now serving DNS for <strong>${domain.name}</strong>. You can manage its DNS records in your RemoteGeeks dashboard or in Cloudflare.</p>`, { label: 'Open your domain', href: `${base}/panel/domains/${domain.name}` }));
  }
  return zone;
}

/** Worker: check domains still waiting for Cloudflare (every few minutes, a few at a time). */
export async function checkPendingZones(payload: Payload) {
  const { docs } = await payload.find({ collection: 'domains', where: { dnsMode: { equals: 'cloudflare' }, 'cloudflare.status': { not_equals: 'active' }, 'cloudflare.zoneId': { exists: true } }, limit: 25, depth: 0, overrideAccess: true });
  for (const d of docs) await refreshZone(payload, d).catch((err) => payload.logger.warn({ err, domain: d.name }, 'cloudflare check failed'));
  return docs.length;
}

/** Point the domain at Cloudflare's nameservers at the registrar (we are the registrar). */
export async function switchToCloudflare(payload: Payload, domain: Domain, nameservers: string[]) {
  const s = await getRegistrar(payload, supplierLogger(payload));
  if (!s || !domain.supplierOrderId) throw new Error('The domain provider is unavailable right now.');
  await s.registrar.setNameservers(domain.supplierOrderId, nameservers);
}
