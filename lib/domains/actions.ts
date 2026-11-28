'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { audit } from '@/cms/audit';
import { encrypt } from '@/lib/crypto';
import { ensureStripeCustomer } from '@/lib/billing/fulfil';
import { CURRENCY, getStripe, isStripeConfigured, toCents } from '@/lib/billing/stripe';
import { markOrderPaid } from '@/lib/orders/engine';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { getDomainPrices, type DomainPrice } from '@/lib/pricing/catalog';
import { getRegistrar, supplierLogger } from '@/lib/suppliers';
import { DNS_TYPES, SupplierError, type Contact, type DnsRecord } from '@/lib/suppliers/types';
import { isValidDomain, linePrice, parseQuery, tldOf, type CartItem } from './names';

const canBuy = (role: string) => role === 'owner' || role === 'billing';
const canManage = (role: string) => role === 'owner' || role === 'developer';
const friendly = (err: unknown) =>
  err instanceof SupplierError
    ? err.kind === 'fatal' ? err.message : 'Our domain provider didn’t respond. Please try again in a minute.'
    : 'Something went wrong. Please try again.';

// ---------------- Search ----------------

export type SearchResult = {
  domain: string;
  status: 'available' | 'taken' | 'unknown';
  price: number; // first year (promo if any), or transfer price
  regular: number; // first-year price without promo
  renew: number;
  transfer: number | null;
  minYears: number;
  maxYears: number;
};

export async function searchDomains(query: string, mode: 'register' | 'transfer' = 'register'): Promise<{ results?: SearchResult[]; error?: string }> {
  await requirePanel();
  const q = parseQuery(query);
  if (!q) return { error: 'Enter a name like yourbrand or yourbrand.com — letters, numbers and hyphens only.' };
  const prices = await getDomainPrices();
  if (!prices.length) return { error: 'Domain sales open shortly.' };
  const byExt = new Map(prices.map((p) => [p.extension, p]));

  let wanted: DomainPrice[];
  if (q.tld) {
    const exact = byExt.get(`.${q.tld}`);
    if (!exact) return { error: `We don’t sell .${q.tld} domains yet.` };
    wanted = mode === 'transfer' ? [exact] : [exact, ...prices.filter((p) => p !== exact && p.popular), ...prices.filter((p) => p !== exact && !p.popular)].slice(0, 10);
  } else {
    if (mode === 'transfer') return { error: 'Enter the full domain you want to transfer, e.g. yourbrand.com' };
    wanted = [...prices.filter((p) => p.popular), ...prices.filter((p) => !p.popular)].slice(0, 10);
  }

  const supplier = await getRegistrar(await getPayloadClient(), undefined);
  if (!supplier) return { error: 'Domain search is temporarily unavailable. Please try again soon.' };
  try {
    const names = wanted.map((p) => `${q.name}${p.extension}`);
    const found = new Map((await supplier.registrar.checkAvailability(names)).map((a) => [a.domain, a.status]));
    return {
      results: wanted.map((p) => {
        const domain = `${q.name}${p.extension}`;
        const first = p.promo ?? p.register;
        return { domain, status: found.get(domain) ?? 'unknown', price: mode === 'transfer' ? (p.transfer ?? p.renew) : first, regular: p.register, renew: p.renew, transfer: p.transfer, minYears: p.minYears, maxYears: p.maxYears };
      }),
    };
  } catch (err) {
    return { error: friendly(err) };
  }
}

// ---------------- Checkout ----------------

export type CheckoutState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const CONTACT_FIELDS = ['name', 'email', 'company', 'address1', 'city', 'state', 'country', 'zipcode', 'phoneCc', 'phone'] as const;

function readContact(fd: FormData): { contact?: Contact; errors: Record<string, string> } {
  const v = Object.fromEntries(CONTACT_FIELDS.map((k) => [k, String(fd.get(k) ?? '').trim()])) as Record<(typeof CONTACT_FIELDS)[number], string>;
  const errors: Record<string, string> = {};
  if (v.name.length < 2) errors.name = 'Enter the owner’s full name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.email = 'Enter a valid email';
  if (v.address1.length < 3) errors.address1 = 'Enter a street address';
  if (!v.city) errors.city = 'Enter a city';
  if (!/^[A-Za-z]{2}$/.test(v.country)) errors.country = 'Pick a country';
  if (!v.zipcode) errors.zipcode = 'Enter a postal code';
  if (!/^\d{1,4}$/.test(v.phoneCc.replace(/\D/g, ''))) errors.phoneCc = 'e.g. 92';
  if (v.phone.replace(/\D/g, '').length < 6) errors.phone = 'Enter a phone number';
  return Object.keys(errors).length ? { errors } : { contact: { ...v, country: v.country.toUpperCase(), phoneCc: v.phoneCc.replace(/\D/g, ''), phone: v.phone.replace(/\D/g, '') }, errors };
}

const reference = () => `RG-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 7)}`;

/** Validates the cart against live prices and availability, creates the order, and starts payment. */
export async function placeDomainOrder(prev: CheckoutState, fd: FormData): Promise<CheckoutState & { redirectTo?: string }> {
  const result = await placeOrder(prev, fd);
  if (result.redirectTo) return result;
  // Send typed values back so the form keeps them after an error (transfer codes are not echoed)
  const values = Object.fromEntries([...CONTACT_FIELDS, 'ns1', 'ns2', 'ns3', 'ns4', 'nsMode', 'privacy'].map((k) => [k, String(fd.get(k) ?? '')]));
  return { ...result, values };
}

async function placeOrder(_: CheckoutState, fd: FormData): Promise<CheckoutState & { redirectTo?: string }> {
  const { customer, organisation, role } = await requirePanel();
  if (!canBuy(role)) return { error: 'Only owners and billing members can place orders.' };
  if (fd.get('terms') !== 'on') return { fieldErrors: { terms: 'Please accept the terms to continue' } };

  let cart: CartItem[];
  try { cart = JSON.parse(String(fd.get('cart') ?? '[]')); } catch { return { error: 'Your cart could not be read. Please add the domains again.' }; }
  cart = cart.filter((c) => c && typeof c.domain === 'string').slice(0, 10).map((c) => ({ domain: c.domain.toLowerCase(), kind: c.kind === 'transfer' ? 'transfer' : 'register', years: Math.min(10, Math.max(1, Math.floor(Number(c.years) || 1))) }));
  if (!cart.length) return { error: 'Your cart is empty.' };
  if (new Set(cart.map((c) => c.domain)).size !== cart.length) return { error: 'A domain is in your cart twice.' };

  const { contact, errors } = readContact(fd);
  if (!contact) return { fieldErrors: errors };

  const nsMode = fd.get('nsMode') === 'custom' ? 'custom' : 'default';
  const nameservers = nsMode === 'custom' ? [1, 2, 3, 4].map((i) => String(fd.get(`ns${i}`) ?? '').trim().toLowerCase()).filter(Boolean) : [];
  if (nsMode === 'custom' && (nameservers.length < 2 || nameservers.some((n) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(n)))) return { fieldErrors: { ns1: 'Enter at least two valid nameservers, e.g. ns1.example.com' } };
  const privacy = fd.get('privacy') === 'on';

  // Prices and availability come from the server, never from the browser
  const prices = new Map((await getDomainPrices()).map((p) => [p.extension, p]));
  const payload = await getPayloadClient();
  const supplier = await getRegistrar(payload);
  if (!supplier) return { error: 'Domain orders are temporarily unavailable. Please try again soon.' };

  const lines: { item: CartItem; amount: number; authCode?: string }[] = [];
  for (const item of cart) {
    if (!isValidDomain(item.domain)) return { error: `${item.domain} isn’t a valid domain name.` };
    const p = prices.get(tldOf(item.domain));
    if (!p) return { error: `${tldOf(item.domain)} domains aren’t available right now.` };
    if (item.kind === 'register' && (item.years < p.minYears || item.years > p.maxYears)) return { error: `${item.domain} can be registered for ${p.minYears}–${p.maxYears} years.` };
    let authCode: string | undefined;
    if (item.kind === 'transfer') {
      authCode = String(fd.get(`auth:${item.domain}`) ?? '').trim();
      if (authCode.length < 4) return { fieldErrors: { [`auth:${item.domain}`]: 'Enter the transfer code from your current registrar' } };
    }
    lines.push({ item, amount: linePrice(item, p), authCode });
  }
  try {
    const avail = new Map((await supplier.registrar.checkAvailability(cart.map((c) => c.domain))).map((a) => [a.domain, a.status]));
    for (const { item } of lines) {
      if (item.kind === 'register' && avail.get(item.domain) !== 'available') return { error: `${item.domain} was just taken or can’t be registered. Remove it to continue.` };
      if (item.kind === 'transfer' && avail.get(item.domain) === 'available') return { error: `${item.domain} isn’t registered yet — register it instead of transferring.` };
    }
  } catch (err) {
    return { error: friendly(err) };
  }

  const total = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: organisation.id, customer: customer.id, total, status: 'awaiting_payment' } });
  for (const l of lines) {
    await payload.create({
      collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
      data: {
        order: order.id, organisation: organisation.id, kind: l.item.kind === 'transfer' ? 'domain_transfer' : 'domain_register', label: l.item.domain,
        years: l.item.kind === 'transfer' ? 1 : l.item.years, amount: l.amount, status: 'awaiting_payment',
        details: { contact, privacy, nameservers, ...(l.authCode ? { authCodeEncrypted: encrypt(l.authCode) } : {}) },
      },
    });
  }
  await audit(payload, { action: 'orders.placed', actorType: 'customer', actorId: String(customer.id), actorEmail: customer.email, entity: 'orders', entityId: String(order.id), meta: { total, items: lines.length } });

  const origin = await currentOrigin();
  const orderUrl = `/panel/orders/${order.reference}`;

  if (isStripeConfigured()) {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: await ensureStripeCustomer(payload, organisation),
      line_items: lines.map((l) => ({
        quantity: 1,
        price_data: {
          currency: CURRENCY,
          unit_amount: toCents(l.amount),
          product_data: { name: l.item.kind === 'transfer' ? `${l.item.domain} — transfer (includes 1 year)` : `${l.item.domain} — registration, ${l.item.years} year${l.item.years > 1 ? 's' : ''}` },
        },
      })),
      metadata: { orderId: String(order.id), organisationId: String(organisation.id) },
      payment_intent_data: { metadata: { orderId: String(order.id) } },
      success_url: `${origin}${orderUrl}?paid=1`,
      cancel_url: `${origin}/panel/domains/checkout?cancelled=1`,
    });
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { stripeCheckoutSessionId: session.id } });
    return { redirectTo: session.url! };
  }

  // No Stripe yet: only allowed where the fake supplier is allowed (local and staging)
  if (process.env.ALLOW_MOCK_SUPPLIER === 'true') {
    await markOrderPaid(payload, order.id);
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { staffNotes: 'Test payment — no card was charged (Stripe not configured)' } });
    return { redirectTo: `${orderUrl}?paid=test` };
  }
  return { error: 'Online payments aren’t set up yet. Please contact us to complete this order.' };
}

/** Stripe redirect back: confirm the payment ourselves in case the webhook is slower than the customer. */
export async function confirmOrderPayment(reference: string) {
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'orders', where: { reference: { equals: reference }, organisation: { equals: organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const order = docs[0];
  if (!order || order.paidAt || !order.stripeCheckoutSessionId || !isStripeConfigured()) return;
  const { fulfilOrderSession } = await import('@/lib/orders/payments');
  await fulfilOrderSession(payload, order.stripeCheckoutSessionId);
}

// ---------------- Managing a domain ----------------

export type ManageState = { ok?: string; error?: string; authCode?: string };

async function ownedDomain(name: string) {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: name.toLowerCase() }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  const domain = docs[0];
  if (!domain) throw new Error('not found');
  if (!canManage(ctx.role)) return { ctx, payload, domain, denied: true as const };
  const supplier = await getRegistrar(payload, supplierLogger(payload));
  return { ctx, payload, domain, supplier, denied: false as const };
}

const done = (name: string, ok: string): ManageState => { revalidatePath(`/panel/domains/${name}`); return { ok }; };

async function record(ctx: Awaited<ReturnType<typeof requirePanel>>, action: string, domain: string, meta?: Record<string, unknown>) {
  await audit(await getPayloadClient(), { action, actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'domains', entityId: domain, meta });
}

export async function updateNameservers(_: ManageState, fd: FormData): Promise<ManageState> {
  const name = String(fd.get('domain'));
  const r = await ownedDomain(name);
  if (r.denied) return { error: 'Only owners and developers can change nameservers.' };
  if (!r.supplier || !r.domain.supplierOrderId) return { error: 'This domain can’t be changed right now.' };
  const mode = fd.get('nsMode') === 'custom' ? 'custom' : 'supplier';
  let ns: string[];
  if (mode === 'custom') {
    ns = [1, 2, 3, 4].map((i) => String(fd.get(`ns${i}`) ?? '').trim().toLowerCase()).filter(Boolean);
    if (ns.length < 2 || ns.some((n) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(n))) return { error: 'Enter at least two valid nameservers, e.g. ns1.example.com' };
  } else {
    const s = await r.payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
    ns = (s.defaultNameservers ?? []).map((n) => n.host);
    if (ns.length < 2) return { error: 'RemoteGeeks DNS isn’t available yet. Use your own nameservers for now.' };
  }
  try {
    await r.supplier.registrar.setNameservers(r.domain.supplierOrderId, ns);
  } catch (err) { return { error: friendly(err) }; }
  await r.payload.update({ collection: 'domains', id: r.domain.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { nameservers: ns.map((host) => ({ host })), dnsMode: mode } });
  await record(r.ctx, 'domains.nameservers_changed', name, { ns });
  return done(name, 'Nameservers updated. Changes can take a few hours to reach everyone.');
}

export async function toggleDomainSetting(_: ManageState, fd: FormData): Promise<ManageState> {
  const name = String(fd.get('domain'));
  const setting = String(fd.get('setting')) as 'locked' | 'privacy' | 'autoRenew';
  const value = fd.get('value') === 'on';
  const r = await ownedDomain(name);
  if (setting === 'autoRenew') {
    if (!(r.ctx.role === 'owner' || r.ctx.role === 'billing')) return { error: 'Only owners and billing members can change auto-renew.' };
    await r.payload.update({ collection: 'domains', id: r.domain.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { autoRenew: value } });
    await record(r.ctx, 'domains.auto_renew', name, { value });
    return done(name, value ? 'Auto-renew is on.' : 'Auto-renew is off. We’ll remind you before it expires.');
  }
  if (r.denied) return { error: 'Only owners and developers can change this.' };
  if (!r.supplier || !r.domain.supplierOrderId) return { error: 'This domain can’t be changed right now.' };
  try {
    if (setting === 'locked') await r.supplier.registrar.setLock(r.domain.supplierOrderId, value);
    else await r.supplier.registrar.setPrivacy(r.domain.supplierOrderId, value);
  } catch (err) { return { error: friendly(err) }; }
  await r.payload.update({ collection: 'domains', id: r.domain.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { [setting]: value } });
  await record(r.ctx, `domains.${setting}`, name, { value });
  return done(name, setting === 'locked' ? (value ? 'Transfer lock is on.' : 'Transfer lock is off — remember to turn it back on.') : value ? 'WHOIS privacy is on.' : 'WHOIS privacy is off.');
}

export async function revealAuthCode(_: ManageState, fd: FormData): Promise<ManageState> {
  const name = String(fd.get('domain'));
  const r = await ownedDomain(name);
  if (r.ctx.role !== 'owner') return { error: 'Only owners can get the transfer code.' };
  if (!r.supplier || !r.domain.supplierOrderId) return { error: 'This domain can’t be changed right now.' };
  try {
    const code = await r.supplier.registrar.getAuthCode(r.domain.supplierOrderId);
    await record(r.ctx, 'domains.auth_code_viewed', name);
    return code ? { authCode: code } : { error: 'The registry didn’t return a code. Contact support and we’ll get it for you.' };
  } catch (err) { return { error: friendly(err) }; }
}

export async function listDnsRecords(name: string): Promise<{ records?: DnsRecord[]; error?: string }> {
  const r = await ownedDomain(name);
  if (!r.supplier) return { error: 'DNS is temporarily unavailable.' };
  try { return { records: await r.supplier.registrar.listDns(name) }; } catch (err) { return { error: friendly(err) }; }
}

export async function changeDnsRecord(_: ManageState, fd: FormData): Promise<ManageState> {
  const name = String(fd.get('domain'));
  const op = fd.get('op') === 'delete' ? 'delete' : 'add';
  const r = await ownedDomain(name);
  if (r.denied) return { error: 'Only owners and developers can change DNS.' };
  if (!r.supplier) return { error: 'DNS is temporarily unavailable.' };
  const type = String(fd.get('type')) as DnsRecord['type'];
  if (!DNS_TYPES.includes(type)) return { error: 'Pick a record type.' };
  const host = (String(fd.get('host') ?? '').trim().toLowerCase() || '@').replace(new RegExp(`\\.?${name.replace(/\./g, '\\.')}\\.?$`), '') || '@';
  const value = String(fd.get('value') ?? '').trim();
  const ttl = Math.min(86400, Math.max(300, Number(fd.get('ttl')) || 3600));
  const priority = type === 'MX' ? Math.min(65535, Math.max(0, Number(fd.get('priority')) || 10)) : undefined;
  if (op === 'add') {
    if (host !== '@' && !/^(\*\.)?[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)*$/.test(host)) return { error: 'The name can only contain letters, numbers, hyphens and dots (or @ for the domain itself).' };
    if (type === 'A' && !/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) return { error: 'An A record needs an IPv4 address, e.g. 192.0.2.10' };
    if (type === 'AAAA' && !/^[0-9a-f:]+$/i.test(value)) return { error: 'An AAAA record needs an IPv6 address.' };
    if ((type === 'CNAME' || type === 'MX') && !/^[a-z0-9.-]+\.[a-z]{2,}\.?$/i.test(value)) return { error: `A ${type} record needs a hostname, e.g. mail.example.com` };
    if (type === 'TXT' && !value) return { error: 'Enter the text value.' };
  }
  try {
    const rec = { type, host, value, ttl, priority };
    if (op === 'add') await r.supplier.registrar.addDns(name, rec);
    else await r.supplier.registrar.deleteDns(name, rec);
  } catch (err) { return { error: friendly(err) }; }
  await record(r.ctx, `domains.dns_${op}`, name, { type, host });
  return done(name, op === 'add' ? 'Record added. It can take a few minutes to start working.' : 'Record deleted.');
}
