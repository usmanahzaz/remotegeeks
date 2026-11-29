import { SupplierError, type Availability, type DnsRecord, type DomainInfo, type Registrar } from './types';

/**
 * Stand-in registrar for local development and staging (never allowed on the live site).
 * Rules so every path can be tried: names containing "taken" are unavailable, "slow" fails twice
 * with a temporary error, "nofunds" fails for low balance, "broken" fails permanently.
 */
// Shared across the web server and the background worker (Next.js loads them as separate module copies)
type MockStore = { domains: Map<string, DomainInfo>; attempts: Map<string, number>; dns: Map<string, DnsRecord[]> };
const g = globalThis as { __rgMockRegistrar?: MockStore };
const store: MockStore = (g.__rgMockRegistrar ??= { domains: new Map<string, DomainInfo>(), attempts: new Map<string, number>(), dns: new Map<string, DnsRecord[]>() });
const { domains, attempts, dns } = store;
const yearFrom = (iso: string | null, years: number) => {
  const d = iso ? new Date(iso) : new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString();
};

function behave(domain: string) {
  if (domain.includes('broken')) throw new SupplierError('fatal', 'Mock: this order cannot be completed');
  if (domain.includes('nofunds')) throw new SupplierError('funds', 'Mock: insufficient funds in reseller account');
  if (domain.includes('slow')) {
    const n = (attempts.get(domain) ?? 0) + 1;
    attempts.set(domain, n);
    if (n <= 2) throw new SupplierError('retry', `Mock: temporary error (attempt ${n})`);
  }
}

export class MockRegistrar implements Registrar {
  readonly name = 'mock' as const;
  async checkAvailability(names: string[]): Promise<Availability[]> {
    return names.map((domain) => ({ domain, status: domain.includes('taken') || domains.has(domain) ? 'taken' : 'available', productKey: `mock-${domain.split('.').slice(1).join('-')}` }));
  }
  async ensureCustomer(i: { reference: string }) { return `mock-customer-${i.reference}`; }
  async createContact(customerId: string) { return `${customerId}-contact`; }
  async register(i: { domain: string; years: number; nameservers: string[]; privacy: boolean; customerId: string }) {
    behave(i.domain);
    if (i.domain.includes('taken') || domains.has(i.domain)) throw new SupplierError('fatal', 'Mock: domain is not available');
    const orderId = `mock-${Date.now()}`;
    domains.set(i.domain, { orderId, domain: i.domain, status: 'active', supplierStatus: 'Active', expiresAt: yearFrom(null, i.years), nameservers: i.nameservers, locked: true, privacy: i.privacy, customerId: i.customerId });
    return { orderId, complete: true, supplierStatus: 'Success' };
  }
  async transfer(i: { domain: string; privacy: boolean; customerId: string }) {
    behave(i.domain);
    const orderId = `mock-${Date.now()}`;
    domains.set(i.domain, { orderId, domain: i.domain, status: 'pending_transfer', supplierStatus: 'PendingTransfer', expiresAt: null, nameservers: [], locked: false, privacy: i.privacy, customerId: i.customerId });
    return { orderId, complete: false, supplierStatus: 'PendingTransfer' };
  }
  async renew(i: { orderId: string; years: number; currentExpiry: string }) {
    const d = [...domains.values()].find((x) => x.orderId === i.orderId);
    if (d) d.expiresAt = yearFrom(d.expiresAt ?? i.currentExpiry, i.years);
    return { orderId: i.orderId, complete: true, supplierStatus: 'Success' };
  }
  async findDomain(domain: string) {
    const d = domains.get(domain) ?? null;
    if (d?.status === 'pending_transfer') { d.status = 'active'; d.supplierStatus = 'Active'; d.expiresAt = yearFrom(null, 1); } // next sync sees it done
    return d;
  }
  async setNameservers(orderId: string, ns: string[]) { const d = [...domains.values()].find((x) => x.orderId === orderId); if (d) d.nameservers = ns; }
  async setLock(orderId: string, locked: boolean) { const d = [...domains.values()].find((x) => x.orderId === orderId); if (d) d.locked = locked; }
  async setPrivacy(orderId: string, on: boolean) { const d = [...domains.values()].find((x) => x.orderId === orderId); if (d) d.privacy = on; }
  async getAuthCode() { return 'MOCK-AUTH-CODE'; }
  async activateDns() { /* nothing to do */ }
  async getBalance() { return 500; }
  async listDns(domain: string) { return dns.get(domain) ?? [{ type: 'A' as const, host: '@', value: '192.0.2.10', ttl: 3600 }]; }
  async addDns(domain: string, r: DnsRecord) { dns.set(domain, [...(await this.listDns(domain)), r]); }
  async deleteDns(domain: string, r: DnsRecord) { dns.set(domain, (await this.listDns(domain)).filter((x) => !(x.type === r.type && x.host === r.host && x.value === r.value))); }
  async getCostPrices() { return [{ productKey: 'mock-com', register: 9.5, renew: 11, transfer: 9.5, restore: 80 }, { productKey: 'mock-net', register: 11.2, renew: 12.5, transfer: 11.2, restore: 80 }]; }
  async getEmailPlanCosts() {
    return [
      { productKey: 'titanmailglobal', planId: 'mock-professional', name: 'Titan Professional', monthly: 0.6, yearly: 6.5 },
      { productKey: 'titanmailglobal', planId: 'mock-business', name: 'Titan Business', monthly: 1, yearly: 11 },
      { productKey: 'titanmailglobal', planId: 'mock-enterprise', name: 'Titan Enterprise', monthly: 2.4, yearly: 26 },
    ];
  }
  async getWorkspacePlanCosts() {
    return [
      { productKey: 'gappsgbl', planId: 'default', name: 'Business Starter', monthly: 5.6, yearly: 67.2 },
      { productKey: 'gappsgbl', planId: '300324', name: 'Business Standard', monthly: 11.2, yearly: 134.4 },
      { productKey: 'gappsgbl', planId: '300325', name: 'Business Plus', monthly: 17.6, yearly: 211.2 },
    ];
  }
}
