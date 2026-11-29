/**
 * What the portal needs from a domain registrar. ResellerClub is the first implementation;
 * another registrar is a new class with the same methods, nothing else changes.
 */
export type Availability = { domain: string; status: 'available' | 'taken' | 'unknown'; productKey?: string };

export type Contact = {
  name: string;
  email: string;
  company?: string;
  address1: string;
  city: string;
  state?: string;
  country: string; // two-letter code
  zipcode: string;
  phoneCc: string; // country calling code, digits only, e.g. 92
  phone: string;
};

export type DomainInfo = {
  orderId: string;
  domain: string;
  status: 'active' | 'pending_transfer' | 'expired' | 'suspended' | 'deleted' | 'other';
  supplierStatus: string;
  expiresAt: string | null; // ISO
  nameservers: string[];
  locked: boolean;
  privacy: boolean;
  customerId?: string;
};

export type OrderResult = { orderId: string; complete: boolean; supplierStatus: string; description?: string };

export const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'] as const;
export type DnsRecord = { type: (typeof DNS_TYPES)[number]; host: string; value: string; ttl: number; priority?: number };

export type TldCosts = { productKey: string; register?: number; renew?: number; transfer?: number; restore?: number };

/** A Titan plan as the supplier sells it: costs per mailbox (monthly = per month, yearly = per year). */
export type EmailPlanCost = { productKey: string; planId: string; name: string; monthly?: number; yearly?: number };

export interface Registrar {
  readonly name: 'resellerclub' | 'mock';
  checkAvailability(names: string[]): Promise<Availability[]>;
  /** Our supplier-side customer for an organisation (created once, then reused). */
  ensureCustomer(input: { reference: string; email: string; name: string; company?: string; contact: Contact }): Promise<string>;
  createContact(customerId: string, contact: Contact): Promise<string>;
  register(input: { domain: string; years: number; customerId: string; contactId: string; nameservers: string[]; privacy: boolean }): Promise<OrderResult>;
  transfer(input: { domain: string; authCode: string; customerId: string; contactId: string; privacy: boolean }): Promise<OrderResult>;
  renew(input: { orderId: string; years: number; currentExpiry: string }): Promise<OrderResult>;
  /** Null when the domain isn't in our reseller account (used to make retries safe). */
  findDomain(domain: string): Promise<DomainInfo | null>;
  setNameservers(orderId: string, nameservers: string[]): Promise<void>;
  setLock(orderId: string, locked: boolean): Promise<void>;
  setPrivacy(orderId: string, enabled: boolean): Promise<void>;
  getAuthCode(orderId: string): Promise<string | null>;
  /** Switch on the supplier's DNS hosting for a domain (needed before records can be added). Safe to repeat. */
  activateDns(orderId: string): Promise<void>;
  /** Available prepaid balance in USD, or null if the supplier doesn't say. */
  getBalance(): Promise<number | null>;
  /** The registrar's own DNS nameservers ("RemoteGeeks DNS"), if it can tell us. */
  getDefaultNameservers?(customerId: string): Promise<string[]>;
  /** Cost price per product key, 1-year prices. */
  getCostPrices(): Promise<TldCosts[]>;
  /** DNS records on the supplier's nameservers (domains using RemoteGeeks DNS). */
  listDns(domain: string): Promise<DnsRecord[]>;
  addDns(domain: string, record: DnsRecord): Promise<void>;
  deleteDns(domain: string, record: DnsRecord): Promise<void>;
  /** Titan plans with their cost per mailbox. */
  getEmailPlanCosts(): Promise<EmailPlanCost[]>;
  /** Google Workspace plans and wholesale costs (per user per month). */
  getWorkspacePlanCosts?(): Promise<EmailPlanCost[]>;
}

/**
 * kind decides what the order engine does next:
 *  retry → temporary (network, timeouts, supplier 5xx): try again later
 *  funds → our prepaid balance is too low: wait, alert staff
 *  auth  → credentials or IP whitelist wrong: wait, alert staff
 *  fatal → this order can't succeed as asked (name taken, invalid data): stop, staff decide/refund
 */
export class SupplierError extends Error {
  constructor(public kind: 'retry' | 'funds' | 'auth' | 'fatal', message: string) {
    super(message);
    this.name = 'SupplierError';
  }
}

/** Called for every supplier request so it can be written to the supplier log. Secrets are already removed. */
export type SupplierLogger = (entry: { action: string; request: Record<string, unknown>; response?: unknown; ok: boolean; error?: string; durationMs: number }) => Promise<void> | void;
