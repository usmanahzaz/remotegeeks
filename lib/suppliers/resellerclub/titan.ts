import { RcClient, type RcConfig } from './client';
import { SupplierError, type SupplierLogger } from '../types';
import { TITAN_RECORDS, type EmailOrderInfo, type EmailProvider, type Mailbox, type RequiredRecord } from '../email-types';

/**
 * Titan Premium Email through ResellerClub's Titan REST API, per ResellerClub's
 * "Titan Email API Reference for Order and Account Management" (https://httpapi.com/restapi/product/{product_key}).
 * The RcClient base is https://httpapi.com/api, so paths start with ../restapi (URL resolution drops the /api).
 * Mailbox creation happens in Titan's own admin panel (one-click sign-in), so manageMailboxes is false.
 */
const PATHS = {
  addOrder: (key: string) => `../restapi/product/${key}/order`,
  details: (key: string) => `../restapi/product/${key}`,
  renew: (key: string, id: string, months: number) => `../restapi/product/${key}/order/${id}/tenure/${months}`,
  seats: (key: string, id: string, n: number) => `../restapi/product/${key}/orders/${id}/seats/${n}`,
  sso: (key: string, id: string) => `../restapi/product/${key}/order/${id}/sso-url`,
};

/** ResellerClub's answers meaning "there is no Titan order for that domain/ID". */
const NO_ORDER = /couldn.?t find (the )?order|no (such )?(order|record|entity)|not found|does ?n[o']t exist|no data|invalid (order|domain)/i;

export class TitanResellerClub implements EmailProvider {
  readonly name = 'titan-resellerclub' as const;
  readonly manageMailboxes = false;
  private rc: RcClient;
  constructor(cfg: RcConfig, private productKey = 'titanmailglobal', log?: SupplierLogger) {
    this.rc = new RcClient(cfg, log);
  }

  /** Anything that isn't a JSON object (e.g. an HTML error page) is an outage, never a "yes". */
  private obj(r: unknown, what: string): Record<string, unknown> {
    if (r && typeof r === 'object' && !Array.isArray(r)) return r as Record<string, unknown>;
    throw new SupplierError('retry', `Titan ${what}: unexpected answer from ResellerClub`);
  }

  async createOrder(i: { domain: string; customerId: string; planId: string; seats: number; months: number }) {
    // Plan IDs are stored as "<product key>:<plan id>" by the price sync
    const [key, planId] = i.planId.includes(':') ? i.planId.split(':') : [this.productKey, i.planId];
    const r = this.obj(await this.rc.call('POST', PATHS.addOrder(key), {
      'domain-name': i.domain, 'customer-id': i.customerId, 'plan-id': planId, noOfMonths: i.months, 'invoice-option': 'NoInvoice',
      'additional-param-json': JSON.stringify({ no_of_accounts: String(i.seats) }),
    }, 'titan.add-order'), 'order');
    if (r.error) throw new SupplierError('fatal', String(r.error));
    const orderId = String(r.orderid ?? r.entityid ?? '');
    if (!orderId || orderId === '0') throw new SupplierError('fatal', String(r.message ?? 'Titan order was not accepted'));
    const status = String(r.actionstatus ?? r.status ?? '');
    return { orderId, complete: /^success$/i.test(String(r.actionstatus ?? '')), supplierStatus: status || 'unknown' };
  }

  private info(d: Record<string, unknown>, domain: string): EmailOrderInfo {
    const s = String(d.currentstatus ?? d.status ?? '').toLowerCase();
    const end = Number(d.endtime ?? 0);
    return {
      orderId: String(d.orderid ?? d.entityid),
      domain: String(d.domainname ?? domain),
      status: s === 'active' ? 'active' : s.includes('pending') || s === 'inprocess' ? 'pending' : s === 'suspended' ? 'suspended' : s === 'deleted' ? 'deleted' : 'other',
      supplierStatus: String(d.currentstatus ?? d.status ?? ''),
      seats: Number(d.noofaccounts ?? d.no_of_accounts ?? 0),
      expiresAt: end ? new Date(end * 1000).toISOString() : null,
      customerId: d.customerid ? String(d.customerid) : undefined,
    };
  }

  private async details(params: Record<string, string>, action: string): Promise<Record<string, unknown> | null> {
    try {
      const r = this.obj(await this.rc.call('GET', PATHS.details(this.productKey), params, action), 'order details');
      if (r.error) {
        if (NO_ORDER.test(String(r.error))) return null;
        throw new SupplierError('fatal', String(r.error));
      }
      const d = (Array.isArray(r.orders) ? r.orders[0] : r) as Record<string, unknown> | undefined;
      return d && (d.orderid || d.entityid) ? d : null;
    } catch (err) {
      // Only a clear "no such order" counts as "none"; anything else stops the order (fail closed)
      if (err instanceof SupplierError && err.kind === 'fatal' && NO_ORDER.test(err.message)) return null;
      throw err;
    }
  }

  async findOrder(domain: string) {
    const d = await this.details({ 'domain-name': domain }, 'titan.find');
    if (!d) return null;
    const info = this.info(d, domain);
    return info.status === 'deleted' ? null : info;
  }

  async setSeats(orderId: string, seats: number) {
    const d = await this.details({ 'order-id': orderId }, 'titan.details');
    if (!d) throw new SupplierError('fatal', `Titan order ${orderId} not found`);
    const current = Number(d.noofaccounts ?? 0);
    if (seats === current) return;
    if (seats > current) await this.rc.call('PATCH', PATHS.seats(this.productKey, orderId, seats - current), { 'invoice-option': 'NoInvoice' }, 'titan.seats-add');
    else await this.rc.call('DELETE', PATHS.seats(this.productKey, orderId, current - seats), {}, 'titan.seats-remove');
  }
  async renew(orderId: string, months: number) {
    await this.rc.call('PATCH', PATHS.renew(this.productKey, orderId, months), { 'invoice-option': 'NoInvoice' }, 'titan.renew');
  }
  async listMailboxes(): Promise<Mailbox[]> { return []; }
  async createMailbox(): Promise<void> { throw new SupplierError('fatal', 'Create mailboxes in the Titan admin panel'); }
  async deleteMailbox(): Promise<void> { throw new SupplierError('fatal', 'Delete mailboxes in the Titan admin panel'); }
  async resetPassword(): Promise<void> { throw new SupplierError('fatal', 'Reset passwords in the Titan admin panel'); }
  async adminLoginUrl(orderId: string) {
    const r = await this.rc.call<Record<string, unknown>>('GET', PATHS.sso(this.productKey, orderId), {}, 'titan.sso');
    const url = String(r?.sso_url ?? '');
    return /^https:\/\//.test(url) ? url : null;
  }
  async adminEmbedUrl(orderId: string) {
    // ResellerClub returns a single-use, 48-hour iframe URL alongside the SSO link
    const r = await this.rc.call<Record<string, unknown>>('GET', PATHS.sso(this.productKey, orderId), {}, 'titan.sso-embed');
    const url = String(r?.iframe_url ?? '');
    return /^https:\/\//.test(url) ? url : null;
  }
  webmailUrl() { return 'https://app.titan.email/'; }
  async requiredRecords(orderId: string, domain: string): Promise<RequiredRecord[]> {
    // Use the exact records Titan lists for this order (MX, SPF, per-domain DKIM); the standard set fills gaps
    try {
      const d = await this.details({ 'order-id': orderId, filter: 'dns_records' }, 'titan.dns');
      const recs = (d?.dns_records ?? []) as { type?: string; host?: string; value?: string; priority?: number | string }[];
      const rel = (h?: string) => String(h ?? '').replace(new RegExp(`\\.?${domain.replace(/\./g, '\\.')}\\.?$`, 'i'), '') || '@';
      const real = (v?: string) => !!v && !/^[A-Z_]+$/.test(v); // the docs use placeholders like "SPF_RECORD"
      const out: RequiredRecord[] = [];
      const mx = recs.filter((x) => x.type === 'MX' && real(x.value)).map((x) => String(x.value).toLowerCase().replace(/\.$/, '')).sort();
      mx.forEach((value, i) => out.push({ purpose: 'MX', type: 'MX', host: '@', value, priority: Number(recs.find((x) => x.value === value)?.priority) || (i === 0 ? 10 : 20) }));
      const spf = recs.find((x) => x.type === 'TXT' && /^v=spf1/i.test(String(x.value ?? '')));
      if (spf && real(spf.value)) out.push({ purpose: 'SPF', type: 'TXT', host: rel(spf.host), value: String(spf.value) });
      const dkim = recs.find((x) => x.type === 'TXT' && /_domainkey/i.test(x.host ?? '') && real(x.value));
      if (dkim) out.push({ purpose: 'DKIM', type: 'TXT', host: rel(dkim.host), value: String(dkim.value) });
      for (const std of TITAN_RECORDS) if (!out.some((r) => r.purpose === std.purpose)) out.push(std);
      return out;
    } catch { /* fall back to the standard records */ }
    return TITAN_RECORDS;
  }
}
