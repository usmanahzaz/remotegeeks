import { RcClient, type RcConfig } from './client';
import { SupplierError, type SupplierLogger } from '../types';
import type { EmailOrderInfo, EmailProvider, Mailbox, RequiredRecord } from '../email-types';

/**
 * Google Workspace through ResellerClub's HTTP API (https://httpapi.com/api/gapps/{region}/…), per
 * ResellerClub's API docs (kb/answer/2710–2722, 2878). We sell the "Rest of the World" product (region gbl).
 * Like Titan, the API manages orders and seats only — users, passwords and groups live in Google's Admin console.
 */
const REGION = 'gbl';
const P = (m: string) => `gapps/${REGION}/${m}.json`;

/** Google's published mail records (used when ResellerClub doesn't list them). DKIM and the ownership TXT come from Google Admin. */
export const GOOGLE_RECORDS: RequiredRecord[] = [
  { purpose: 'MX', type: 'MX', host: '@', value: 'smtp.google.com', priority: 1 },
  { purpose: 'SPF', type: 'TXT', host: '@', value: 'v=spf1 include:_spf.google.com ~all' },
  { purpose: 'DMARC', type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=none;' },
];

export type WorkspaceAdmin = { email: string; firstName: string; lastName: string; alternateEmail: string; name: string; company: string; zip: string };

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

export class GoogleWorkspaceResellerClub implements EmailProvider {
  readonly name = 'google-resellerclub' as const;
  readonly manageMailboxes = false;
  private rc: RcClient;
  constructor(cfg: RcConfig, log?: SupplierLogger) {
    this.rc = new RcClient(cfg, log);
  }

  async createOrder(i: { domain: string; customerId: string; planId: string; seats: number; months: number }) {
    // Plan IDs are stored as "gappsgbl:<plan id>"; no plan ID means Business Starter
    const planId = i.planId.includes(':') ? i.planId.split(':')[1] : i.planId;
    const r = await this.rc.call<Record<string, unknown>>('POST', P('add'), {
      'domain-name': i.domain, 'customer-id': i.customerId, months: i.months, 'no-of-accounts': i.seats,
      'invoice-option': 'NoInvoice', 'auto-renew': false, 'is-transfer-in': false,
      ...(planId && planId !== 'default' ? { 'plan-id': planId } : {}),
    }, 'gapps.add');
    const orderId = String(r?.entityid ?? '');
    if (!orderId) throw new SupplierError('fatal', String(r?.actionstatusdesc ?? 'Google Workspace order was not accepted'));
    const status = String(r?.actionstatus ?? '');
    return { orderId, complete: /^success$/i.test(status), supplierStatus: status || 'unknown' };
  }

  /** Creates the customer's Google Workspace administrator (new orders only, not transfers). */
  async setupAdmin(orderId: string, a: WorkspaceAdmin) {
    await this.rc.call('POST', P('admin/add'), {
      'order-id': orderId, 'email-address': a.email, 'first-name': a.firstName, 'last-name': a.lastName,
      'alternate-email-address': a.alternateEmail, name: a.name, company: a.company || a.name, zip: a.zip,
    }, 'gapps.admin-add');
  }

  private info(d: Record<string, unknown>, domain: string): EmailOrderInfo {
    const s = String(d.currentstatus ?? '').toLowerCase();
    const end = num(d.endtime);
    return {
      orderId: String(d.entityid ?? d.orderid ?? ''),
      domain: String(d.domainname ?? d.description ?? domain),
      status: s === 'active' ? 'active' : s === 'inactive' ? 'pending' : s === 'suspended' ? 'suspended' : s.startsWith('deleted') || s.startsWith('pending delete') || s === 'archived' ? 'deleted' : 'other',
      supplierStatus: String(d.currentstatus ?? ''),
      seats: num(d.emailaccounts) ?? 0,
      usedAccounts: num(d.used_account_count) ?? undefined,
      expiresAt: end ? new Date(end * 1000).toISOString() : null,
      customerId: d.customerid ? String(d.customerid) : undefined,
    };
  }

  async details(orderId: string, domain = ''): Promise<EmailOrderInfo> {
    const d = await this.rc.call<Record<string, unknown>>('GET', P('details'), { 'order-id': orderId, options: 'used_account_count' }, 'gapps.details');
    return this.info(d, domain);
  }

  async findOrder(domain: string) {
    let id: unknown;
    try {
      id = await this.rc.call<unknown>('GET', P('orderid'), { 'domain-name': domain }, 'gapps.orderid');
    } catch (err) {
      // ResellerClub answers with an error when the domain has no Google Workspace order
      if (err instanceof SupplierError && err.kind === 'fatal' && /not\s*found|no\s*order|invalid|does not exist|no entity/i.test(err.message)) return null;
      throw err;
    }
    const orderId = String(typeof id === 'object' && id ? ((id as Record<string, unknown>).orderid ?? '') : id ?? '').replace(/\D/g, '');
    if (!orderId) return null;
    const info = await this.details(orderId, domain);
    return info.status === 'deleted' ? null : info;
  }

  /** Seats: add the difference, or remove it (Google allows removing seats on monthly plans only). */
  async setSeats(orderId: string, seats: number) {
    const now = await this.details(orderId);
    if (seats === now.seats) return;
    if (seats > now.seats) await this.rc.call('POST', P('add-account'), { 'order-id': orderId, 'no-of-accounts': seats - now.seats, 'invoice-option': 'NoInvoice' }, 'gapps.add-account');
    else {
      if (now.usedAccounts != null && seats < now.usedAccounts) throw new SupplierError('fatal', `${now.usedAccounts} users exist in Google Workspace. Delete users in Google Admin before going down to ${seats}.`);
      await this.rc.call('POST', P('delete-account'), { 'order-id': orderId, 'no-of-accounts': now.seats - seats }, 'gapps.delete-account');
    }
  }

  async renew(orderId: string, months: number) {
    await this.rc.call('POST', P('renew'), { 'order-id': orderId, months, 'auto-renew': false, 'invoice-option': 'NoInvoice' }, 'gapps.renew');
  }

  async listMailboxes(): Promise<Mailbox[]> { return []; }
  async createMailbox(): Promise<void> { throw new SupplierError('fatal', 'Create users in the Google Admin console'); }
  async deleteMailbox(): Promise<void> { throw new SupplierError('fatal', 'Delete users in the Google Admin console'); }
  async resetPassword(): Promise<void> { throw new SupplierError('fatal', 'Reset passwords in the Google Admin console'); }
  async adminLoginUrl() { return 'https://admin.google.com/'; }
  webmailUrl() { return 'https://mail.google.com/'; }

  /** The records Google needs (ResellerClub's list, falling back to Google's published values). */
  async requiredRecords(): Promise<RequiredRecord[]> {
    try {
      const r = await this.rc.call<unknown>('GET', P('dns-record'), {}, 'gapps.dns-record');
      const rows = (Array.isArray(r) ? r : r && typeof r === 'object' ? Object.values(r as Record<string, unknown>) : []) as Record<string, unknown>[];
      const out: RequiredRecord[] = [];
      for (const x of rows) {
        const type = String(x?.type ?? x?.record_type ?? '').toUpperCase();
        const value = String(x?.value ?? x?.data ?? x?.points_to ?? '').trim().replace(/\.$/, '');
        const host = String(x?.host ?? x?.name ?? '@').trim() || '@';
        if (!value) continue;
        if (type === 'MX') out.push({ purpose: 'MX', type: 'MX', host: '@', value: value.toLowerCase(), priority: num(x?.priority) ?? 1 });
        else if (type === 'TXT' && /^v=spf1/i.test(value)) out.push({ purpose: 'SPF', type: 'TXT', host: '@', value });
      }
      for (const std of GOOGLE_RECORDS) if (!out.some((o) => o.purpose === std.purpose)) out.push(std);
      return out.length ? out : GOOGLE_RECORDS;
    } catch { return GOOGLE_RECORDS; }
  }
}
