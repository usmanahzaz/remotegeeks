import { RcClient, type RcConfig } from './client';
import { SupplierError, type SupplierLogger } from '../types';
import { TITAN_RECORDS, type EmailOrderInfo, type EmailProvider, type Mailbox, type RequiredRecord } from '../email-types';

/**
 * Titan Premium Email through ResellerClub's Titan API (https://httpapi.com/restapi/product/{product_key}).
 * UNVERIFIED: the request paths and fields below follow ResellerClub's Titan API reference as far as it is
 * public; confirm each against the demo account before going live (all paths are in PATHS below).
 * Mailbox creation happens in Titan's own admin panel (one-click sign-in), so manageMailboxes is false
 * until the API is confirmed to support it.
 */
const PATHS = {
  addOrder: (key: string) => `../restapi/product/${key}/order`,
  orderDetails: (key: string, id: string) => `../restapi/product/${key}/order/${id}`,
  orderByDomain: (key: string) => `../restapi/product/${key}/orders`,
  modifySeats: (key: string, id: string) => `../restapi/product/${key}/order/${id}/seats`,
  renew: (key: string, id: string) => `../restapi/product/${key}/order/${id}/renew`,
  autologin: (key: string, id: string) => `../restapi/product/${key}/order/${id}/autologin`,
};

export class TitanResellerClub implements EmailProvider {
  readonly name = 'titan-resellerclub' as const;
  readonly manageMailboxes = false;
  private rc: RcClient;
  constructor(cfg: RcConfig, private productKey = 'titanmailglobal', log?: SupplierLogger) {
    this.rc = new RcClient(cfg, log);
  }

  async createOrder(i: { domain: string; customerId: string; planId: string; seats: number; months: number }) {
    // Plan IDs are stored as "<product key>:<plan id>" by the price sync
    const [key, planId] = i.planId.includes(':') ? i.planId.split(':') : [this.productKey, i.planId];
    const r = await this.rc.call<Record<string, unknown>>('POST', PATHS.addOrder(key), {
      'domain-name': i.domain, 'customer-id': i.customerId, 'plan-id': planId, months: i.months, 'no-of-accounts': i.seats, 'invoice-option': 'NoInvoice',
    }, 'titan.add-order');
    const orderId = String(r.entityid ?? r.orderid ?? r.order_id ?? '');
    if (!orderId) throw new SupplierError('fatal', String(r.message ?? 'Titan order was not accepted'));
    const status = String(r.actionstatus ?? r.status ?? '');
    return { orderId, complete: /success|active/i.test(status), supplierStatus: status || 'unknown' };
  }

  private info(d: Record<string, unknown>, domain: string): EmailOrderInfo {
    const s = String(d.currentstatus ?? d.status ?? '').toLowerCase();
    const end = Number(d.endtime ?? d.expiry ?? 0);
    return {
      orderId: String(d.orderid ?? d.entityid ?? d.order_id),
      domain: String(d.domainname ?? d.domain_name ?? domain),
      status: s === 'active' ? 'active' : s.includes('pending') || s === 'inprocess' ? 'pending' : s === 'suspended' ? 'suspended' : s === 'deleted' ? 'deleted' : 'other',
      supplierStatus: String(d.currentstatus ?? d.status ?? ''),
      seats: Number(d.numberofaccounts ?? d.no_of_accounts ?? d.seats ?? 0),
      expiresAt: end ? new Date(end * 1000).toISOString() : null,
      customerId: d.customerid ? String(d.customerid) : undefined,
    };
  }

  async findOrder(domain: string) {
    try {
      const r = await this.rc.call<Record<string, unknown>>('GET', PATHS.orderByDomain(this.productKey), { 'domain-name': domain }, 'titan.find');
      const first = Array.isArray(r) ? r[0] : (r?.orders as unknown[] | undefined)?.[0] ?? (r?.orderid ? r : null);
      return first ? this.info(first as Record<string, unknown>, domain) : null;
    } catch (err) {
      if (err instanceof SupplierError && err.kind === 'fatal') return null;
      throw err;
    }
  }

  async setSeats(orderId: string, seats: number) {
    await this.rc.call('POST', PATHS.modifySeats(this.productKey, orderId), { 'no-of-accounts': seats, 'invoice-option': 'NoInvoice' }, 'titan.seats');
  }
  async renew(orderId: string, months: number) {
    await this.rc.call('POST', PATHS.renew(this.productKey, orderId), { months, 'invoice-option': 'NoInvoice' }, 'titan.renew');
  }
  async listMailboxes(): Promise<Mailbox[]> { return []; }
  async createMailbox(): Promise<void> { throw new SupplierError('fatal', 'Create mailboxes in the Titan admin panel'); }
  async deleteMailbox(): Promise<void> { throw new SupplierError('fatal', 'Delete mailboxes in the Titan admin panel'); }
  async resetPassword(): Promise<void> { throw new SupplierError('fatal', 'Reset passwords in the Titan admin panel'); }
  async adminLoginUrl(orderId: string) {
    const r = await this.rc.call<Record<string, unknown> | string>('GET', PATHS.autologin(this.productKey, orderId), {}, 'titan.autologin');
    const url = typeof r === 'string' ? r : String(r?.url ?? r?.autologin_url ?? '');
    return /^https:\/\//.test(url) ? url : null;
  }
  webmailUrl() { return 'https://app.titan.email/'; }
  async requiredRecords(orderId: string): Promise<RequiredRecord[]> {
    // DKIM is generated per domain; read it from the order if the API returns it
    try {
      const d = await this.rc.call<Record<string, unknown>>('GET', PATHS.orderDetails(this.productKey, orderId), {}, 'titan.details');
      const dkim = (d?.dkim ?? d?.dkim_record) as { host?: string; value?: string } | string | undefined;
      const value = typeof dkim === 'string' ? dkim : dkim?.value;
      if (value) return [...TITAN_RECORDS, { purpose: 'DKIM', type: 'TXT', host: (typeof dkim === 'object' && dkim?.host) || 'titan1._domainkey', value }];
    } catch { /* fall back to the standard records */ }
    return TITAN_RECORDS;
  }
}
