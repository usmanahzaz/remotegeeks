import { SupplierError } from './types';
import { TITAN_RECORDS, type EmailOrderInfo, type EmailProvider, type Mailbox } from './email-types';

/** Stand-in email provider for local development and staging. Domains containing "broken" fail. */
// Shared across the web server and the background worker (Next.js loads them as separate module copies)
type MockOrder = EmailOrderInfo & { mailboxes: Mailbox[] };
const g = globalThis as { __rgMockEmail?: Map<string, MockOrder> };
const orders: Map<string, MockOrder> = (g.__rgMockEmail ??= new Map<string, MockOrder>());
const byId = (id: string) => [...orders.values()].find((o) => o.orderId === id);

export class MockEmail implements EmailProvider {
  readonly name = 'mock' as const;
  readonly manageMailboxes = true;
  async createOrder(i: { domain: string; customerId: string; seats: number; months: number }) {
    if (i.domain.includes('broken')) throw new SupplierError('fatal', 'Mock: email order cannot be completed');
    const orderId = `mock-mail-${Date.now()}`;
    const end = new Date(); end.setMonth(end.getMonth() + i.months);
    orders.set(i.domain, { orderId, domain: i.domain, status: 'active', supplierStatus: 'Active', seats: i.seats, expiresAt: end.toISOString(), customerId: i.customerId, mailboxes: [] });
    return { orderId, complete: true, supplierStatus: 'Success' };
  }
  async findOrder(domain: string) { return orders.get(domain) ?? null; }
  async setSeats(orderId: string, seats: number) {
    const o = byId(orderId); if (!o) throw new SupplierError('fatal', 'Mock: no such order');
    if (seats < o.mailboxes.length) throw new SupplierError('fatal', `Delete mailboxes first: ${o.mailboxes.length} are in use`);
    o.seats = seats;
  }
  async renew(orderId: string, months: number) { const o = byId(orderId); if (o?.expiresAt) { const d = new Date(o.expiresAt); d.setMonth(d.getMonth() + months); o.expiresAt = d.toISOString(); } }
  async listMailboxes(orderId: string) { return byId(orderId)?.mailboxes ?? []; }
  async createMailbox(orderId: string, domain: string, i: { localPart: string; name: string }) {
    const o = byId(orderId); if (!o) throw new SupplierError('fatal', 'Mock: no such order');
    const address = `${i.localPart}@${domain}`;
    if (o.mailboxes.some((m) => m.address === address)) throw new SupplierError('fatal', `${address} already exists`);
    if (o.mailboxes.length >= o.seats) throw new SupplierError('fatal', 'All mailboxes are in use — add more first');
    o.mailboxes.push({ address, name: i.name, status: 'active', quotaGb: 10 });
  }
  async deleteMailbox(orderId: string, _d: string, address: string) { const o = byId(orderId); if (o) o.mailboxes = o.mailboxes.filter((m) => m.address !== address); }
  async resetPassword() { /* accepted */ }
  async adminLoginUrl() { return null; }
  webmailUrl() { return 'https://app.titan.email/'; }
  async requiredRecords() { return [...TITAN_RECORDS, { purpose: 'DKIM' as const, type: 'TXT' as const, host: 'titan1._domainkey', value: 'v=DKIM1; k=rsa; p=MOCKKEY' }]; }
}
