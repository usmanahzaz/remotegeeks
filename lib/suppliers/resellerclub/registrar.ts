import crypto from 'crypto';
import { RcClient, type RcConfig } from './client';
import { SupplierError, type Availability, type DnsRecord, type EmailPlanCost, type Contact, type DomainInfo, type OrderResult, type Registrar, type SupplierLogger, type TldCosts } from '../types';

/**
 * Domains through ResellerClub's HTTP API. Response fields follow ResellerClub's documented examples;
 * parsing is defensive and must be confirmed against the demo account before going live.
 * We bill customers ourselves, so orders use invoice-option=NoInvoice (debits our prepaid balance).
 */
const split = (domain: string) => {
  const i = domain.indexOf('.');
  return { name: domain.slice(0, i), tld: domain.slice(i + 1) };
};
const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const epochToIso = (v: unknown) => (num(v) ? new Date(Number(v) * 1000).toISOString() : null);

function orderResult(r: Record<string, unknown>): OrderResult {
  const actionStatus = String(r.actionstatus ?? r.status ?? '');
  if (!r.entityid && String(r.status).toLowerCase() !== 'success') throw new SupplierError('fatal', String(r.actionstatusdesc ?? r.message ?? 'Order was not accepted'));
  return {
    orderId: String(r.entityid ?? ''),
    complete: actionStatus.toLowerCase() === 'success',
    supplierStatus: actionStatus || 'unknown',
    description: r.actionstatusdesc ? String(r.actionstatusdesc) : undefined,
  };
}

export class ResellerClubRegistrar implements Registrar {
  readonly name = 'resellerclub' as const;
  private rc: RcClient;
  private resellerId: string;
  constructor(cfg: RcConfig, log?: SupplierLogger) {
    this.rc = new RcClient(cfg, log);
    this.resellerId = cfg.resellerId;
  }

  async checkAvailability(domains: string[]): Promise<Availability[]> {
    // One call per name, all requested extensions at once: available.json?domain-name=x&tlds=com&tlds=net
    const byName = new Map<string, string[]>();
    for (const d of domains) {
      const { name, tld } = split(d.toLowerCase());
      byName.set(name, [...(byName.get(name) ?? []), tld]);
    }
    const out: Availability[] = [];
    for (const [name, tlds] of byName) {
      const r = await this.rc.call<Record<string, { status?: string; classkey?: string }>>('GET', 'domains/available.json', { 'domain-name': name, tlds }, 'domains.available');
      for (const tld of tlds) {
        const domain = `${name}.${tld}`;
        const hit = r?.[domain];
        const s = String(hit?.status ?? '').toLowerCase();
        // Premium names cost far more than the extension's price we show: never offered at the standard price
        const premium = !!hit && ((hit as { premium?: unknown }).premium === true || String((hit as { premium?: unknown }).premium ?? '').toLowerCase() === 'true' || /premium/i.test(String(hit.classkey ?? '')));
        out.push({ domain, status: premium ? 'unknown' : s === 'available' ? 'available' : s.startsWith('regthrough') ? 'taken' : 'unknown', productKey: hit?.classkey });
      }
    }
    return out;
  }

  private contactParams(c: Contact) {
    return {
      name: c.name, company: c.company || 'N/A', email: c.email, 'address-line-1': c.address1, city: c.city,
      state: c.state || c.city, country: c.country.toUpperCase(), zipcode: c.zipcode, 'phone-cc': c.phoneCc.replace(/\D/g, ''), phone: c.phone.replace(/\D/g, ''),
    };
  }

  async ensureCustomer(input: { reference: string; email: string; name: string; company?: string; contact: Contact }): Promise<string> {
    try {
      const found = await this.rc.call<Record<string, unknown>>('GET', 'customers/details.json', { username: input.email }, 'customers.details');
      if (found?.customerid) return String(found.customerid);
    } catch (err) {
      if (!(err instanceof SupplierError) || err.kind !== 'fatal') throw err; // "not found" comes back as an error
    }
    const c = this.contactParams(input.contact);
    const id = await this.rc.call<number | string>('POST', 'customers/signup.json', {
      username: input.email,
      // ResellerClub: 8–15 letters and digits only. Customers never sign in there; not stored.
      passwd: `${crypto.randomBytes(12).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 9)}aA7`,
      name: input.name, company: input.company || c.company, 'address-line-1': c['address-line-1'], city: c.city, state: c.state,
      country: c.country, zipcode: c.zipcode, 'phone-cc': c['phone-cc'], phone: c.phone, 'lang-pref': 'en',
    }, 'customers.signup');
    return String(id);
  }

  async createContact(customerId: string, contact: Contact): Promise<string> {
    const id = await this.rc.call<number | string>('POST', 'contacts/add.json', { ...this.contactParams(contact), 'customer-id': customerId, type: 'Contact' }, 'contacts.add');
    return String(id);
  }

  async register(i: { domain: string; years: number; customerId: string; contactId: string; nameservers: string[]; privacy: boolean }) {
    const r = await this.rc.call<Record<string, unknown>>('POST', 'domains/register.json', {
      'domain-name': i.domain, years: i.years, ns: i.nameservers, 'customer-id': i.customerId,
      'reg-contact-id': i.contactId, 'admin-contact-id': i.contactId, 'tech-contact-id': i.contactId, 'billing-contact-id': i.contactId,
      'invoice-option': 'NoInvoice', 'protect-privacy': i.privacy, 'purchase-privacy': i.privacy,
    }, 'domains.register');
    return orderResult(r);
  }

  async transfer(i: { domain: string; authCode: string; customerId: string; contactId: string; privacy: boolean }) {
    const r = await this.rc.call<Record<string, unknown>>('POST', 'domains/transfer.json', {
      'domain-name': i.domain, 'auth-code': i.authCode, 'customer-id': i.customerId,
      'reg-contact-id': i.contactId, 'admin-contact-id': i.contactId, 'tech-contact-id': i.contactId, 'billing-contact-id': i.contactId,
      'invoice-option': 'NoInvoice', 'protect-privacy': i.privacy, 'purchase-privacy': i.privacy,
    }, 'domains.transfer');
    return orderResult(r);
  }

  async renew(i: { orderId: string; years: number; currentExpiry: string }) {
    const r = await this.rc.call<Record<string, unknown>>('POST', 'domains/renew.json', {
      'order-id': i.orderId, years: i.years, 'exp-date': Math.floor(new Date(i.currentExpiry).getTime() / 1000), 'invoice-option': 'NoInvoice',
    }, 'domains.renew');
    return orderResult(r);
  }

  async findDomain(domain: string): Promise<DomainInfo | null> {
    let d: Record<string, unknown>;
    try {
      d = await this.rc.call<Record<string, unknown>>('GET', 'domains/details-by-name.json', { 'domain-name': domain, options: 'All' }, 'domains.details');
    } catch (err) {
      // Only ResellerClub's own "no such domain in your account" answer means it isn't ours; any other error is thrown,
      // so a supplier hiccup never makes a live domain look gone
      if (err instanceof SupplierError && err.kind === 'fatal' && /not\s*found|does\s*n[o']?t\s*exist|no\s+(such|entity|order)|invalid\s+(domain|order)|not\s+(registered|in\s+your)/i.test(err.message)) return null;
      throw err;
    }
    if (!d?.orderid) return null;
    const current = String(d.currentstatus ?? '').toLowerCase();
    const flags = (Array.isArray(d.orderstatus) ? d.orderstatus : []).map((x) => String(x).toLowerCase());
    const ns = Object.keys(d).filter((k) => /^ns\d+$/.test(k)).sort().map((k) => String(d[k])).filter(Boolean);
    return {
      orderId: String(d.orderid),
      domain: String(d.domainname ?? domain),
      status: current === 'active' ? 'active' : current.includes('transfer') || current === 'pendingtransfer' ? 'pending_transfer' : current === 'expired' ? 'expired' : current === 'suspended' ? 'suspended' : current === 'deleted' ? 'deleted' : 'other',
      supplierStatus: String(d.currentstatus ?? ''),
      expiresAt: epochToIso(d.endtime),
      nameservers: ns,
      locked: flags.includes('transferlock'),
      privacy: String(d.isprivacyprotected ?? 'false') === 'true',
      customerId: d.customerid ? String(d.customerid) : undefined,
    };
  }

  async setNameservers(orderId: string, nameservers: string[]) {
    await this.rc.call('POST', 'domains/modify-ns.json', { 'order-id': orderId, ns: nameservers }, 'domains.modify-ns');
  }

  async setLock(orderId: string, locked: boolean) {
    await this.rc.call('POST', locked ? 'domains/enable-theft-protection.json' : 'domains/disable-theft-protection.json', { 'order-id': orderId }, 'domains.lock');
  }

  async setPrivacy(orderId: string, enabled: boolean) {
    await this.rc.call('POST', 'domains/modify-privacy-protection.json', { 'order-id': orderId, 'protect-privacy': enabled, reason: 'Customer request' }, 'domains.privacy');
  }

  async activateDns(orderId: string) {
    // Documented as dns/activate.xml; most ResellerClub calls also answer as .json, so try that first
    const already = (err: unknown) => err instanceof SupplierError && err.kind === 'fatal' && /already/i.test(err.message);
    try {
      await this.rc.call('POST', 'dns/activate.json', { 'order-id': orderId }, 'dns.activate');
      return;
    } catch (err) {
      if (already(err)) return;
      if (!(err instanceof SupplierError) || err.kind === 'auth' || err.kind === 'funds') throw err;
    }
    try {
      await this.rc.call('POST', 'dns/activate.xml', { 'order-id': orderId }, 'dns.activate-xml');
    } catch (err) {
      if (already(err)) return;
      throw err;
    }
  }

  async getAuthCode(orderId: string) {
    const d = await this.rc.call<Record<string, unknown>>('GET', 'domains/details.json', { 'order-id': orderId, options: 'OrderDetails' }, 'domains.auth-code');
    return d?.domsecret ? String(d.domsecret) : null;
  }

  // DNS on ResellerClub's nameservers (dns/manage/*). Hosts are relative to the domain; "@" is the domain itself.
  private static DNS_PATH: Record<DnsRecord['type'], string> = { A: 'ipv4', AAAA: 'ipv6', CNAME: 'cname', MX: 'mx', TXT: 'txt' };

  async listDns(domain: string): Promise<DnsRecord[]> {
    const out: DnsRecord[] = [];
    for (const type of Object.keys(ResellerClubRegistrar.DNS_PATH) as DnsRecord['type'][]) {
      let r: Record<string, unknown>;
      try {
        r = await this.rc.call<Record<string, unknown>>('GET', 'dns/manage/search-records.json', { 'domain-name': domain, type, 'no-of-records': 50, 'page-no': 1 }, 'dns.search');
      } catch (err) {
        if (err instanceof SupplierError && err.kind === 'fatal') continue; // no records of this type / DNS not active
        throw err;
      }
      for (const [k, v] of Object.entries(r ?? {})) {
        if (!/^\d+$/.test(k) || !v || typeof v !== 'object') continue;
        const rec = v as Record<string, unknown>;
        const host = String(rec.host ?? '');
        out.push({ type, host: host === domain || host === '' ? '@' : host.replace(new RegExp(`\\.${domain.replace(/\./g, '\\.')}$`), ''), value: String(rec.value ?? ''), ttl: num(rec.timetolive) ?? 3600, priority: num(rec.priority) });
      }
    }
    return out;
  }

  async addDns(domain: string, r: DnsRecord) {
    // host is optional and defaults to the domain itself, so it's left out for "@"
    await this.rc.call('POST', `dns/manage/add-${ResellerClubRegistrar.DNS_PATH[r.type]}-record.json`, { 'domain-name': domain, host: r.host === '@' ? undefined : r.host, value: r.value, ttl: r.ttl, priority: r.type === 'MX' ? (r.priority ?? 10) : undefined }, 'dns.add');
  }

  async deleteDns(domain: string, r: DnsRecord) {
    // TXT deletes require a host ("@" for the domain itself); for the others the host is optional
    const host = r.host === '@' ? (r.type === 'TXT' ? '@' : undefined) : r.host;
    await this.rc.call('POST', `dns/manage/delete-${ResellerClubRegistrar.DNS_PATH[r.type]}-record.json`, { 'domain-name': domain, host, value: r.value }, 'dns.delete');
  }

  async getBalance() {
    // ResellerClub requires reseller-id here (on top of auth-userid)
    const r = await this.rc.call<Record<string, unknown>>('GET', 'billing/reseller-balance.json', { 'reseller-id': this.resellerId }, 'billing.balance');
    return num(r?.availabletocredit ?? r?.sellingcurrencybalance ?? r?.availablebalance) ?? null;
  }

  async getDefaultNameservers(customerId: string) {
    // ResellerClub: "Get Customer Default Name Servers" — the nameservers its DNS service uses
    const r = await this.rc.call<unknown>('GET', 'domains/customer-default-ns.json', { 'customer-id': customerId }, 'domains.default-ns');
    const list = Array.isArray(r) ? r : r && typeof r === 'object' ? Object.values(r as Record<string, unknown>) : [];
    return list.map((n) => String(n).toLowerCase().trim().replace(/\.$/, '')).filter((n) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(n)).slice(0, 4);
  }

  async getCostPrices(): Promise<TldCosts[]> {
    const r = await this.rc.call<Record<string, Record<string, Record<string, string | number>>>>('GET', 'products/reseller-cost-price.json', { 'reseller-id': this.resellerId }, 'products.cost-price');
    const out: TldCosts[] = [];
    for (const [productKey, actions] of Object.entries(r ?? {})) {
      if (!actions || typeof actions !== 'object' || !('addnewdomain' in actions)) continue; // domains only
      out.push({ productKey, register: num(actions.addnewdomain?.['1']), renew: num(actions.renewdomain?.['1']), transfer: num(actions.addtransferdomain?.['1']), restore: num(actions.restoredomain?.['1']) });
    }
    return out;
  }

  /**
   * Titan plans: names from plan-details.json, costs from reseller-cost-price.json under the Titan product keys.
   * Costs are read as "per mailbox per month" for the 1-month and 12-month tenures (yearly = 12 × the 12-month rate).
   * Verify the exact shapes against the demo account (see docs/panel-plan.md, milestone 4 notes).
   */
  async getEmailPlanCosts(): Promise<EmailPlanCost[]> {
    const [details, costs] = await Promise.all([
      this.rc.call<Record<string, Record<string, Record<string, unknown>>>>('GET', 'products/plan-details.json', {}, 'products.plan-details'),
      this.rc.call<Record<string, Record<string, unknown>>>('GET', 'products/reseller-cost-price.json', { 'reseller-id': this.resellerId }, 'products.cost-price'),
    ]);
    const out: EmailPlanCost[] = [];
    // Plans may sit directly under the product key or one level down under "plans"
    const plansOf = (node: unknown): Record<string, unknown> => {
      const n = (node ?? {}) as Record<string, unknown>;
      return n.plans && typeof n.plans === 'object' && !Array.isArray(n.plans) ? (n.plans as Record<string, unknown>) : n;
    };
    // Live shape (confirmed 2026-11-28): costs.titanmailglobal.plans[planId] = { add: {months: $/mailbox/mo}, renew: {...} }
    // and plan names at details.titanmailglobal[planId].plan_name. We sell Titan Global only (not the India product).
    const productKey = 'titanmailglobal';
    const detailPlans = plansOf(details?.[productKey]);
    for (const [planId, plan] of Object.entries(plansOf(costs?.[productKey]))) {
      const p = (plan ?? {}) as { add?: Record<string, unknown>; renew?: Record<string, unknown> };
      // Cost = the renewal rate (higher than the first-period "add" rate), so a plan never sells at a loss later
      const rates = p.renew && Object.keys(p.renew).length ? p.renew : p.add;
      const monthly = num(rates?.['1']);
      const twelve = num(rates?.['12']);
      if (!monthly || monthly <= 0) continue; // free trials and plans without a monthly rate
      const info = (detailPlans[planId] ?? {}) as Record<string, unknown>;
      if (info.plan_status && String(info.plan_status).toLowerCase() !== 'active') continue;
      const name = String(info.plan_name ?? info.planname ?? info.name ?? `Titan plan ${planId}`);
      out.push({ productKey, planId, name, monthly, yearly: twelve != null ? Math.round(twelve * 12 * 100) / 100 : undefined });
    }
    console.log(`[supplier] titan plans found: ${out.map((x) => `${x.name} (${x.planId}) $${x.monthly}/mo`).join(', ') || 'none'}`);
    return out;
  }

  /**
   * Google Workspace (product key gappsgbl): plans from plan-details, cost per user per month from
   * reseller-cost-price. Handles plans listed by plan ID, or a single price tree (= Business Starter).
   */
  async getWorkspacePlanCosts(): Promise<EmailPlanCost[]> {
    const productKey = 'gappsgbl';
    const [details, costs] = await Promise.all([
      this.rc.call<Record<string, unknown>>('GET', 'products/plan-details.json', {}, 'products.plan-details'),
      this.rc.call<Record<string, unknown>>('GET', 'products/reseller-cost-price.json', { 'reseller-id': this.resellerId }, 'products.cost-price'),
    ]);
    const plansOf = (node: unknown): Record<string, unknown> => {
      const n = (node ?? {}) as Record<string, unknown>;
      return n.plans && typeof n.plans === 'object' && !Array.isArray(n.plans) ? (n.plans as Record<string, unknown>) : n;
    };
    const detailPlans = plansOf(details?.[productKey]);
    const costNode = costs?.[productKey];
    const out: EmailPlanCost[] = [];
    const add = (planId: string, node: unknown, fallbackName: string) => {
      const p = (node ?? {}) as { add?: Record<string, unknown>; renew?: Record<string, unknown> };
      const rates = (p.renew && Object.keys(p.renew).length ? p.renew : p.add) ?? findTenures(node) ?? undefined;
      const monthly = num(rates?.['1']);
      const twelve = num(rates?.['12']);
      if (!monthly || monthly <= 0) return;
      const info = (detailPlans[planId] ?? {}) as Record<string, unknown>;
      if (info.plan_status && String(info.plan_status).toLowerCase() !== 'active') return;
      const name = String(info.plan_name ?? info.planname ?? info.name ?? fallbackName);
      out.push({ productKey, planId, name, monthly, yearly: twelve != null ? Math.round(twelve * 12 * 100) / 100 : undefined });
    };
    const entries = Object.entries(plansOf(costNode));
    if (entries.length && entries.every(([k]) => /^\d+$/.test(k))) for (const [planId, node] of entries) add(planId, node, `Google Workspace plan ${planId}`);
    else if (costNode) add('default', costNode, 'Business Starter');
    console.log(`[supplier] google workspace plans found: ${out.map((x) => `${x.name} (${x.planId}) $${x.monthly}/user/mo`).join(', ') || 'none'}`);
    return out;
  }
}

/** First object of tenure → price (e.g. {"1": 0.9, "12": 0.8}), preferring an "add" branch over "renew". */
function findTenures(node: unknown, depth = 0): Record<string, number> | null {
  if (!node || typeof node !== 'object' || depth > 6) return null;
  const entries = Object.entries(node as Record<string, unknown>);
  if (entries.length && entries.every(([k, v]) => /^\d+$/.test(k) && num(v) != null)) return Object.fromEntries(entries.map(([k, v]) => [k, num(v)!]));
  const ordered = [...entries].sort(([a], [b]) => Number(/add/i.test(b)) - Number(/add/i.test(a)));
  for (const [k, v] of ordered) {
    if (/renew|restore|delete/i.test(k)) continue;
    const hit = findTenures(v, depth + 1);
    if (hit) return hit;
  }
  return null;
}
