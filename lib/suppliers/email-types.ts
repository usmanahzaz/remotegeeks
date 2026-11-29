/**
 * What the portal needs from a business email provider. Titan through ResellerClub is the first
 * implementation; another provider is a new class with these methods.
 */
export type EmailOrderInfo = {
  orderId: string;
  domain: string;
  status: 'active' | 'pending' | 'suspended' | 'deleted' | 'other';
  supplierStatus: string;
  seats: number;
  /** Accounts actually created (Google Workspace reports this; seats are what's paid for). */
  usedAccounts?: number;
  expiresAt: string | null;
  customerId?: string;
};

export type Mailbox = { address: string; name?: string; status: 'active' | 'suspended'; quotaGb?: number };

/** A DNS record the provider needs on the customer's domain. */
export type RequiredRecord = { purpose: 'MX' | 'SPF' | 'DKIM' | 'DMARC' | 'VERIFY'; type: 'MX' | 'TXT' | 'CNAME'; host: string; value: string; priority?: number };

export interface EmailProvider {
  readonly name: 'titan-resellerclub' | 'google-resellerclub' | 'mock';
  /** Whether mailboxes can be created/deleted through the API; otherwise customers use the provider's admin panel. */
  readonly manageMailboxes: boolean;
  createOrder(input: { domain: string; customerId: string; planId: string; seats: number; months: number }): Promise<{ orderId: string; complete: boolean; supplierStatus: string }>;
  findOrder(domain: string): Promise<EmailOrderInfo | null>;
  setSeats(orderId: string, seats: number): Promise<void>;
  renew(orderId: string, months: number): Promise<void>;
  listMailboxes(orderId: string, domain: string): Promise<Mailbox[]>;
  createMailbox(orderId: string, domain: string, input: { localPart: string; name: string; password: string }): Promise<void>;
  deleteMailbox(orderId: string, domain: string, address: string): Promise<void>;
  resetPassword(orderId: string, domain: string, address: string, password: string): Promise<void>;
  /** One-click sign-in to the provider's email admin panel, if supported. */
  adminLoginUrl(orderId: string): Promise<string | null>;
  /** The same admin panel as an embeddable page (shown inside the portal), if supported. */
  adminEmbedUrl?(orderId: string): Promise<string | null>;
  webmailUrl(domain: string): string;
  requiredRecords(orderId: string, domain: string): Promise<RequiredRecord[]>;
}

/** Titan's published DNS setup (MX, SPF). DKIM is per domain and comes from the order. */
export const TITAN_RECORDS: RequiredRecord[] = [
  { purpose: 'MX', type: 'MX', host: '@', value: 'mx1.titan.email', priority: 10 },
  { purpose: 'MX', type: 'MX', host: '@', value: 'mx2.titan.email', priority: 20 },
  { purpose: 'SPF', type: 'TXT', host: '@', value: 'v=spf1 include:spf.titan.email ~all' },
  { purpose: 'DMARC', type: 'TXT', host: '_dmarc', value: 'v=DMARC1; p=none;' },
];
