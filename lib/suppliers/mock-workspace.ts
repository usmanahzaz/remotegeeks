import { SupplierError } from './types';
import type { EmailOrderInfo, EmailProvider, Mailbox } from './email-types';
import { GOOGLE_RECORDS, type WorkspaceAdmin } from './resellerclub/gworkspace';

/** Stand-in Google Workspace provider for local development and staging. Domains containing "broken" fail. */
type MockOrder = EmailOrderInfo & { admin?: WorkspaceAdmin; months: number };
const g = globalThis as { __rgMockWorkspace?: Map<string, MockOrder> };
const orders: Map<string, MockOrder> = (g.__rgMockWorkspace ??= new Map<string, MockOrder>());
const byId = (id: string) => [...orders.values()].find((o) => o.orderId === id);

export class MockWorkspace implements EmailProvider {
  readonly name = 'mock' as const;
  readonly manageMailboxes = false;
  async createOrder(i: { domain: string; customerId: string; seats: number; months: number }) {
    if (i.domain.includes('broken')) throw new SupplierError('fatal', 'Mock: Google Workspace order cannot be completed');
    const orderId = `mock-gw-${Date.now()}`;
    const end = new Date(); end.setMonth(end.getMonth() + i.months);
    orders.set(i.domain, { orderId, domain: i.domain, status: 'active', supplierStatus: 'Active', seats: i.seats, usedAccounts: 0, expiresAt: end.toISOString(), customerId: i.customerId, months: i.months });
    return { orderId, complete: true, supplierStatus: 'Success' };
  }
  async setupAdmin(orderId: string, a: WorkspaceAdmin) { const o = byId(orderId); if (!o) throw new SupplierError('fatal', 'Mock: no such order'); o.admin = a; o.usedAccounts = 1; }
  async details(orderId: string) { const o = byId(orderId); if (!o) throw new SupplierError('fatal', 'Mock: no such order'); return o; }
  async findOrder(domain: string) { return orders.get(domain) ?? null; }
  async setSeats(orderId: string, seats: number) {
    const o = byId(orderId); if (!o) throw new SupplierError('fatal', 'Mock: no such order');
    if (seats < o.seats && o.months >= 12) throw new SupplierError('fatal', 'Seats can only be removed on monthly plans');
    if (seats < (o.usedAccounts ?? 0)) throw new SupplierError('fatal', `${o.usedAccounts} users exist. Delete users first.`);
    o.seats = seats;
  }
  async renew(orderId: string, months: number) { const o = byId(orderId); if (o?.expiresAt) { const d = new Date(o.expiresAt); d.setMonth(d.getMonth() + months); o.expiresAt = d.toISOString(); } }
  async listMailboxes(): Promise<Mailbox[]> { return []; }
  async createMailbox(): Promise<void> { throw new SupplierError('fatal', 'Create users in the Google Admin console'); }
  async deleteMailbox(): Promise<void> { throw new SupplierError('fatal', 'Delete users in the Google Admin console'); }
  async resetPassword(): Promise<void> { throw new SupplierError('fatal', 'Reset passwords in the Google Admin console'); }
  async adminLoginUrl() { return 'https://admin.google.com/'; }
  webmailUrl() { return 'https://mail.google.com/'; }
  async requiredRecords() { return GOOGLE_RECORDS; }
}
