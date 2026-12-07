import type { Payload } from 'payload';
import { sql } from '@payloadcms/db-postgres';
import { decrypt, isEncrypted } from '../crypto';
import { getEmailProvider, getRegistrar, getWorkspaceProvider, supplierLogger, type WorkspaceProvider } from '../suppliers';
import type { EmailOrderInfo, EmailProvider } from '../suppliers/email-types';
import { SupplierError, type Contact, type DomainInfo, type Registrar } from '../suppliers/types';
import { notifyStaff } from './notify';
import type { OrderItem, Organisation } from '@/cms/payload-types';

/**
 * The order engine. Every paid item is bought from the supplier by a background worker, never inside a
 * web request. Safe to run repeatedly and on several servers at once:
 *  - an item is claimed with an atomic database lock before anything happens
 *  - before buying, we ask the supplier whether it's already done (so a retry never buys twice)
 *  - an order only becomes "completed" when the supplier has confirmed every item
 */
const DUE = ['paid', 'provisioning', 'waiting_funds', 'waiting_supplier', 'waiting_customer'] as const;
const BACKOFF_MIN = [1, 5, 15, 60, 180, 360]; // minutes after attempt 1, 2, 3…
const MAX_ATTEMPTS = 8;
const LOCK_MINUTES = 5;
const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

type Details = {
  nameservers?: string[];
  privacy?: boolean;
  contact?: Contact;
  authCodeEncrypted?: string;
  domainId?: number;
  priorExpiry?: string;
  emailPlanId?: number;
  providerPlanId?: string;
  interval?: 'month' | 'year';
  planName?: string;
  months?: number;
  /** Google Workspace: the administrator to create after the order is placed (new orders only). */
  admin?: { email: string; firstName: string; lastName: string; alternateEmail: string; name: string; company: string; zip: string };
  adminSetupAt?: string;
};

/** Atomically take an item for up to 5 minutes. Returns false if another worker has it. */
async function claim(payload: Payload, id: number): Promise<boolean> {
  const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<{ rows: unknown[] }> } }).drizzle;
  const res = await db.execute(sql`UPDATE order_items SET locked_until = now() + (${LOCK_MINUTES} || ' minutes')::interval WHERE id = ${id} AND (locked_until IS NULL OR locked_until < now()) RETURNING id`);
  return res.rows.length === 1;
}

async function update(payload: Payload, id: number, data: Partial<OrderItem>) {
  return payload.update({ collection: 'order-items', id, data: data as never, overrideAccess: true, depth: 0, context: { skipAudit: true } });
}

/** Process every item that's due now. Called by the worker every minute and right after a payment. */
export async function processDueItems(payload: Payload, limit = 20) {
  const now = new Date().toISOString();
  const { docs } = await payload.find({
    collection: 'order-items',
    where: { and: [{ status: { in: [...DUE] } }, { or: [{ nextAttemptAt: { exists: false } }, { nextAttemptAt: { less_than_equal: now } }] }] },
    sort: 'createdAt',
    limit,
    depth: 0,
    overrideAccess: true,
  });
  for (const item of docs) await processItem(payload, item.id);
  return docs.length;
}

export async function processItem(payload: Payload, id: number) {
  if (!(await claim(payload, id))) return;
  let item = await payload.findByID({ collection: 'order-items', id, depth: 0, overrideAccess: true });
  try {
    if (!DUE.includes(item.status as (typeof DUE)[number])) return;

    const supplier = await getRegistrar(payload, supplierLogger(payload, id));
    const isWorkspace = item.kind === 'workspace_new' || item.kind === 'workspace_renew';
    const needsEmail = item.kind === 'email_new' || item.kind === 'email_renew' || isWorkspace;
    const email = needsEmail ? (isWorkspace ? await getWorkspaceProvider(payload, supplierLogger(payload, id)) : await getEmailProvider(payload, supplierLogger(payload, id))) : null;
    if (!supplier || (needsEmail && !email)) {
      await update(payload, id, { status: 'waiting_supplier', lastError: 'Supplier connection is off or not configured (Suppliers → ResellerClub)', nextAttemptAt: minutesFromNow(10) });
      return;
    }

    const attempts = (item.attempts ?? 0) + 1;
    item = await update(payload, id, { status: item.status === 'waiting_customer' ? 'waiting_customer' : 'provisioning', attempts });
    const org = await payload.findByID({ collection: 'organisations', id: item.organisation as number, depth: 0, overrideAccess: true });
    const details = (item.details ?? {}) as Details;
    const r = supplier.registrar;

    if (item.kind === 'domain_register') await doRegister(payload, item, org, details, r, supplier.mode);
    else if (item.kind === 'domain_transfer') await doTransfer(payload, item, org, details, r, supplier.mode);
    else if (item.kind === 'domain_renew') await doRenew(payload, item, details, r);
    else if (item.kind === 'email_new') await doEmailNew(payload, item, org, details, r, email!);
    else if (item.kind === 'email_renew') await doEmailRenew(payload, item, details, email!);
    else if (item.kind === 'workspace_new') await doWorkspaceNew(payload, item, org, details, r, email as WorkspaceProvider);
    else if (item.kind === 'workspace_renew') await doEmailRenew(payload, item, details, email!, 'Google Workspace');
  } catch (err) {
    await handleError(payload, item, err);
  } finally {
    await update(payload, id, { lockedUntil: null });
    await refreshOrderStatus(payload, item.order as number);
  }
}

// ---------- Supplier customer + contact (created once per organisation) ----------

async function supplierAccount(payload: Payload, org: Organisation, details: Details, r: Registrar) {
  const contact = details.contact;
  let customerId = org.supplier?.customerId ?? null;
  let contactId = org.supplier?.contactId ?? null;
  if ((!customerId || !contactId) && !contact) throw new SupplierError('fatal', 'Contact details are missing from this order');
  if (!customerId && contact) {
    customerId = await r.ensureCustomer({ reference: String(org.id), email: org.billingEmail || contact.email, name: contact.name, company: org.name, contact });
  }
  // The owner details entered at checkout are the registrant: a new contact when they differ from the last one used
  const key = contact ? JSON.stringify([contact.name, contact.email, contact.company ?? '', contact.address1, contact.city, contact.zipcode, contact.country, contact.phoneCc, contact.phone]).toLowerCase() : null;
  if (contact && contactId && key && (org.supplier as { contactKey?: string } | null)?.contactKey !== key) contactId = null;
  if (!contactId && contact) contactId = await r.createContact(customerId!, contact);
  if (customerId !== org.supplier?.customerId || contactId !== org.supplier?.contactId || (key && key !== (org.supplier as { contactKey?: string } | null)?.contactKey)) {
    await payload.update({ collection: 'organisations', id: org.id, data: { supplier: { customerId, contactId, ...(key ? { contactKey: key } : {}) } } as never, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  }
  return { customerId: customerId!, contactId: contactId! };
}

async function defaultNameservers(payload: Payload, details: Details) {
  if (details.nameservers?.length) return details.nameservers;
  const s = await payload.findGlobal({ slug: 'supplier-settings', overrideAccess: true });
  return (s.defaultNameservers ?? []).map((n) => n.host);
}

// ---------- Actions ----------

async function doRegister(payload: Payload, item: OrderItem, org: Organisation, details: Details, r: Registrar, mode: string) {
  const domain = item.label.toLowerCase();
  await assertNotOwnedElsewhere(payload, domain, org.id);
  const { customerId, contactId } = await supplierAccount(payload, org, details, r);

  // Already done? (a previous attempt may have succeeded before we could record it)
  const existing = await r.findDomain(domain);
  if (existing) {
    if (existing.customerId && existing.customerId !== customerId && existing.orderId !== item.supplierOrderId) throw new SupplierError('fatal', `${domain} is already registered to someone else`);
    return finishDomain(payload, item, existing, mode);
  }

  const result = await r.register({ domain, years: item.years ?? 1, customerId, contactId, nameservers: await defaultNameservers(payload, details), privacy: details.privacy ?? true });
  await update(payload, item.id, { supplierOrderId: result.orderId, supplierStatus: result.supplierStatus });
  const info = await r.findDomain(domain);
  if (result.complete && info) return finishDomain(payload, item, info, mode);
  // Accepted but not finished yet: check again shortly
  await update(payload, item.id, { statusNote: 'Registration submitted — confirming with the registry', nextAttemptAt: minutesFromNow(10) });
}

async function doTransfer(payload: Payload, item: OrderItem, org: Organisation, details: Details, r: Registrar, mode: string) {
  const domain = item.label.toLowerCase();
  await assertNotOwnedElsewhere(payload, domain, org.id);
  const { customerId, contactId } = await supplierAccount(payload, org, details, r);
  const existing = await r.findDomain(domain);
  if (existing && (existing.customerId === customerId || existing.orderId === item.supplierOrderId)) {
    if (existing.status === 'active') return finishDomain(payload, item, existing, mode);
    // Transfers normally finish in 5–7 days; one still pending after 14 (rejected, or never approved) goes to staff
    if (Date.now() - new Date(item.createdAt).getTime() > 14 * 86_400_000) throw new SupplierError('fatal', `The transfer of ${domain} hasn't completed after 14 days (status: ${existing.supplierStatus ?? existing.status})`);
    await upsertDomain(payload, item, existing, mode);
    await update(payload, item.id, { status: 'waiting_customer', statusNote: 'Transfer in progress — approve the email from the registry if you receive one', nextAttemptAt: minutesFromNow(60) });
    return;
  }
  if (!details.authCodeEncrypted || !isEncrypted(details.authCodeEncrypted)) throw new SupplierError('fatal', 'The transfer (auth) code is missing');
  const result = await r.transfer({ domain, authCode: decrypt(details.authCodeEncrypted), customerId, contactId, privacy: details.privacy ?? true });
  await update(payload, item.id, { supplierOrderId: result.orderId, supplierStatus: result.supplierStatus, status: 'waiting_customer', statusNote: 'Transfer started — this usually takes 5–7 days', nextAttemptAt: minutesFromNow(60) });
  await upsertDomain(payload, item, { orderId: result.orderId, domain, status: 'pending_transfer', supplierStatus: result.supplierStatus, expiresAt: null, nameservers: [], locked: false, privacy: details.privacy ?? true }, mode);
}

async function doRenew(payload: Payload, item: OrderItem, details: Details, r: Registrar) {
  const domain = item.label.toLowerCase();
  const info = await r.findDomain(domain);
  if (!info) throw new SupplierError('fatal', `${domain} is not in our ResellerClub account`);
  // Already renewed? The supplier's expiry is past the one we saw when the renewal was ordered
  const prior = details.priorExpiry ? new Date(details.priorExpiry) : null;
  let after: DomainInfo | null = info;
  if (!(prior && info.expiresAt && new Date(info.expiresAt) > new Date(prior.getTime() + 30 * 86_400_000))) {
    const result = await r.renew({ orderId: info.orderId, years: item.years ?? 1, currentExpiry: info.expiresAt ?? details.priorExpiry ?? new Date().toISOString() });
    await update(payload, item.id, { supplierOrderId: result.orderId, supplierStatus: result.supplierStatus });
    after = await r.findDomain(domain);
  }
  if (!after) throw new SupplierError('retry', `${domain} renewal submitted; waiting to confirm`);
  await finishDomain(payload, item, after, 'resellerclub');
  await notifyRenewed(payload, item, domain, after.expiresAt);
}

async function notifyRenewed(payload: Payload, item: OrderItem, what: string, until: string | null | undefined) {
  const { renewedHtml } = await import('../../cms/emails');
  const { notifyCustomer } = await import('../billing/notify');
  await notifyCustomer(payload, item.organisation as number, `${what} renewed`, renewedHtml(what, until, item.amount || undefined));
}

async function doEmailNew(payload: Payload, item: OrderItem, org: Organisation, details: Details, r: Registrar, email: EmailProvider) {
  const domain = item.label.toLowerCase();
  if (!details.providerPlanId) throw new SupplierError('fatal', 'This email plan has no ResellerClub plan ID (Pricing → Email plans)');
  const { customerId } = await supplierAccount(payload, org, details, r);
  const existing = await email.findOrder(domain);
  if (existing) {
    if (existing.customerId && existing.customerId !== customerId && existing.orderId !== item.supplierOrderId) throw new SupplierError('fatal', `${domain} already has Titan email on another account`);
    return finishEmail(payload, item, details, existing);
  }
  const months = details.interval === 'year' ? 12 : 1;
  const result = await email.createOrder({ domain, customerId, planId: details.providerPlanId, seats: item.quantity ?? 1, months });
  await update(payload, item.id, { supplierOrderId: result.orderId, supplierStatus: result.supplierStatus });
  const info = await email.findOrder(domain);
  if (info) return finishEmail(payload, item, details, info);
  await update(payload, item.id, { statusNote: 'Email order submitted — confirming with Titan', nextAttemptAt: minutesFromNow(5) });
}

async function finishEmail(payload: Payload, item: OrderItem, details: Details, info: EmailOrderInfo, product: 'email' | 'workspace' = 'email') {
  const order = await payload.findByID({ collection: 'orders', id: item.order as number, depth: 0, overrideAccess: true });
  const data = {
    label: info.domain.toLowerCase(),
    organisation: item.organisation as number,
    product,
    status: 'active' as const,
    interval: (details.interval ?? 'month') as 'month' | 'year',
    domain: info.domain.toLowerCase(),
    emailPlan: details.emailPlanId,
    quantity: item.quantity ?? info.seats,
    supplierOrderId: info.orderId,
    supplierStatus: info.supplierStatus,
    currentPeriodEnd: info.expiresAt,
    activatedAt: new Date().toISOString(),
    ...(order.stripeSubscriptionId ? { stripeSubscriptionId: order.stripeSubscriptionId } : {}),
  };
  const { docs } = await payload.find({ collection: 'services', where: { product: { equals: product }, supplierOrderId: { equals: info.orderId } }, limit: 1, depth: 0, overrideAccess: true });
  // Never move another organisation's service to this order (an old unpaid order for the same domain, paid later)
  const owner = docs[0] ? (typeof docs[0].organisation === 'object' && docs[0].organisation ? docs[0].organisation.id : docs[0].organisation) : null;
  if (docs[0] && owner !== (item.organisation as number) && docs[0].status !== 'cancelled') {
    throw new SupplierError('fatal', `${info.domain} already has this service on another account in RemoteGeeks`);
  }
  const service = docs[0]
    ? await payload.update({ collection: 'services', id: docs[0].id, data, overrideAccess: true, depth: 0, context: { skipAudit: true } })
    : await payload.create({ collection: 'services', data, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  await update(payload, item.id, { status: 'completed', completedAt: new Date().toISOString(), lastError: null, statusNote: null, nextAttemptAt: null, service: service.id, supplierOrderId: info.orderId, supplierStatus: info.supplierStatus, ...(await wholesaleCost(payload, item, details)) });
}

/** Google Workspace: buy the order (check-before-buy), then create the customer's Google admin once. */
async function doWorkspaceNew(payload: Payload, item: OrderItem, org: Organisation, details: Details, r: Registrar, gw: WorkspaceProvider) {
  const domain = item.label.toLowerCase();
  if (!details.providerPlanId) throw new SupplierError('fatal', 'This Google Workspace plan has no ResellerClub plan ID (Pricing → Email plans)');
  const { customerId } = await supplierAccount(payload, org, details, r);
  let info = await gw.findOrder(domain);
  if (info) {
    if (info.customerId && info.customerId !== customerId && info.orderId !== item.supplierOrderId) throw new SupplierError('fatal', `${domain} already has Google Workspace on another account`);
  } else {
    const months = details.interval === 'year' ? 12 : 1;
    const result = await gw.createOrder({ domain, customerId, planId: details.providerPlanId, seats: item.quantity ?? 1, months });
    await update(payload, item.id, { supplierOrderId: result.orderId, supplierStatus: result.supplierStatus });
    info = await gw.details(result.orderId, domain);
  }
  if (details.admin && !details.adminSetupAt) {
    try {
      await gw.setupAdmin(info.orderId, details.admin);
    } catch (err) {
      // already set up (e.g. a retry after a timeout) is fine; anything else is retried / reported
      if (!(err instanceof SupplierError && /already|exists/i.test(err.message))) throw err;
    }
    details = { ...details, adminSetupAt: new Date().toISOString() };
    await update(payload, item.id, { details: details as Record<string, unknown> });
  }
  return finishEmail(payload, item, details, info, 'workspace');
}

/** What the supplier charges us for this item (USD), from the plan / extension costs at the time. */
async function wholesaleCost(payload: Payload, item: OrderItem, details: Details): Promise<{ cost?: number }> {
  if (item.cost != null) return {};
  try {
    const qty = item.quantity ?? 1;
    if (item.kind.startsWith('email') || item.kind.startsWith('workspace')) {
      let planId = details.emailPlanId;
      if (!planId && item.service) {
        const svc = await payload.findByID({ collection: 'services', id: item.service as number, depth: 0, overrideAccess: true });
        planId = (svc.emailPlan as number | null) ?? undefined;
      }
      if (!planId) return {};
      const plan = await payload.findByID({ collection: 'email-plans', id: planId, depth: 0, overrideAccess: true });
      const months = details.months ?? (details.interval === 'year' ? 12 : 1);
      const perUser = months >= 12 && plan.costYearly != null ? plan.costYearly * (months / 12) : plan.costMonthly != null ? plan.costMonthly * months : null;
      return perUser != null ? { cost: Math.round(perUser * qty * 100) / 100 } : {};
    }
    const ext = `.${item.label.slice(item.label.indexOf('.') + 1)}`;
    const { docs } = await payload.find({ collection: 'tlds', where: { extension: { equals: ext } }, limit: 1, depth: 0, overrideAccess: true });
    const t = docs[0];
    if (!t) return {};
    const years = item.years ?? 1;
    const unit = item.kind === 'domain_register' ? t.costRegister : item.kind === 'domain_transfer' ? (t.costTransfer ?? t.costRenew) : t.costRenew;
    return unit != null ? { cost: Math.round(unit * years * 100) / 100 } : {};
  } catch { return {}; }
}

async function doEmailRenew(payload: Payload, item: OrderItem, details: Details, email: EmailProvider, productName = 'Premium Email') {
  const domain = item.label.toLowerCase();
  const info = await email.findOrder(domain);
  if (!info) throw new SupplierError('fatal', `No ${productName === 'Premium Email' ? 'Titan' : productName} order found for ${domain}`);
  // Already renewed? (the supplier's expiry moved past the one we saw when the renewal was paid)
  const prior = details.priorExpiry ? new Date(details.priorExpiry).getTime() : 0;
  const renewed = (i: EmailOrderInfo) => !!i.expiresAt && !!prior && new Date(i.expiresAt).getTime() > prior + 14 * 86_400_000;
  let after = info;
  if (!renewed(info)) {
    await email.renew(info.orderId, details.months ?? 1);
    after = (await email.findOrder(domain)) ?? info;
  }
  if (item.service) await payload.update({ collection: 'services', id: item.service as number, data: { status: 'active', currentPeriodEnd: after.expiresAt ?? undefined }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  await update(payload, item.id, { status: 'completed', completedAt: new Date().toISOString(), lastError: null, statusNote: null, nextAttemptAt: null, supplierOrderId: after.orderId, supplierStatus: after.supplierStatus, ...(await wholesaleCost(payload, item, details)) });
  await notifyRenewed(payload, item, `${productName} for ${domain}`, after.expiresAt);
}

// ---------- Recording results ----------

const domainStatus = (s: DomainInfo['status']): 'active' | 'pending_transfer' | 'expired' | 'suspended' | 'gone' | 'pending' => (s === 'active' ? 'active' : s === 'pending_transfer' ? 'pending_transfer' : s === 'expired' ? 'expired' : s === 'suspended' ? 'suspended' : s === 'deleted' ? 'gone' : 'pending');

/** A domain row we already have for another organisation must never be re-pointed by an order. */
async function assertNotOwnedElsewhere(payload: Payload, domain: string, organisation: number) {
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: domain.toLowerCase() }, organisation: { not_equals: organisation }, status: { not_equals: 'gone' } }, limit: 1, depth: 0, overrideAccess: true });
  if (docs[0]) throw new SupplierError('fatal', `${domain} belongs to another RemoteGeeks account`);
}

async function upsertDomain(payload: Payload, item: OrderItem, info: DomainInfo, mode: string) {
  const data = {
    name: info.domain.toLowerCase(),
    organisation: item.organisation as number,
    status: domainStatus(info.status),
    expiresAt: info.expiresAt,
    nameservers: info.nameservers.map((host) => ({ host })),
    locked: info.locked,
    privacy: info.privacy,
    supplier: (mode === 'mock' ? 'mock' : 'resellerclub') as 'mock' | 'resellerclub',
    supplierOrderId: info.orderId,
    supplierStatus: info.supplierStatus,
    lastSyncedAt: new Date().toISOString(),
  };
  const { docs } = await payload.find({ collection: 'domains', where: { name: { equals: data.name } }, limit: 1, depth: 0, overrideAccess: true });
  // New domains: our DNS unless the customer chose their own nameservers at checkout
  const chosen = ((item.details ?? {}) as Details).nameservers ?? [];
  // The domain moving to another account (it lapsed and was bought again): nothing of the previous owner's carries over
  const prevOwner = docs[0] ? (typeof docs[0].organisation === 'object' && docs[0].organisation ? docs[0].organisation.id : docs[0].organisation) : null;
  const reset = docs[0] && prevOwner !== data.organisation
    ? { dnsMode: chosen.length ? ('custom' as const) : ('supplier' as const), cloudflare: { connection: null, zoneId: null, status: null, nameservers: null, connectedAt: null, checkedAt: null }, service: null, remindersSent: [], autoRenew: true }
    : {};
  return docs[0]
    ? payload.update({ collection: 'domains', id: docs[0].id, data: { ...data, ...reset } as never, overrideAccess: true, depth: 0, context: { skipAudit: true } })
    : payload.create({ collection: 'domains', data: { ...data, dnsMode: chosen.length ? 'custom' : 'supplier' }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
}

async function finishDomain(payload: Payload, item: OrderItem, info: DomainInfo, mode: string) {
  const domain = await upsertDomain(payload, item, info, mode);
  // On our DNS: switch ResellerClub's DNS hosting on so records (website, email) can be added
  if (domain.dnsMode === 'supplier' && item.kind !== 'domain_renew') {
    const s = await getRegistrar(payload, supplierLogger(payload, item.id));
    await s?.registrar.activateDns(info.orderId).catch((err) => console.warn(`[supplier] DNS activation for ${info.domain} failed: ${err instanceof Error ? err.message : String(err)}`));
  }
  const serviceData = {
    label: domain.name,
    organisation: item.organisation as number,
    product: 'domain' as const,
    status: 'active' as const,
    interval: 'year' as const,
    domain: domain.name,
    currentPeriodEnd: info.expiresAt,
    activatedAt: new Date().toISOString(),
  };
  const serviceId = (domain.service as number | null) ?? null;
  const service = serviceId
    ? await payload.update({ collection: 'services', id: serviceId, data: { status: 'active', currentPeriodEnd: info.expiresAt }, overrideAccess: true, depth: 0, context: { skipAudit: true } })
    : await payload.create({ collection: 'services', data: serviceData, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  if (!serviceId) await payload.update({ collection: 'domains', id: domain.id, data: { service: service.id }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  await update(payload, item.id, { status: 'completed', completedAt: new Date().toISOString(), lastError: null, statusNote: null, nextAttemptAt: null, domain: domain.id, service: service.id, supplierOrderId: info.orderId, supplierStatus: info.supplierStatus, ...(await wholesaleCost(payload, item, (item.details ?? {}) as Details)) });
}

async function handleError(payload: Payload, item: OrderItem, err: unknown) {
  const e = err instanceof SupplierError ? err : new SupplierError('retry', err instanceof Error ? err.message : String(err));
  const attempts = item.attempts ?? 1;
  payload.logger.warn({ item: item.id, kind: e.kind, msg: e.message }, 'order item failed');
  if (e.kind === 'funds') {
    if (item.status !== 'waiting_funds') await notifyStaff(payload, 'ResellerClub balance too low', `An order for ${item.label} is waiting because the ResellerClub balance is too low. Add funds; it will continue automatically.`, { item: item.id });
    await update(payload, item.id, { status: 'waiting_funds', lastError: e.message, statusNote: 'Setting up', nextAttemptAt: minutesFromNow(15) });
  } else if (e.kind === 'auth' && attempts >= MAX_ATTEMPTS * 4) {
    // Still refused after many tries: not an access problem we can wait out (or a misread error). Stop and hand to staff.
    await notifyStaff(payload, `Order item stuck: ${item.label}`, `${item.label} has been refused by ResellerClub ${attempts} times: ${e.message}. The customer paid and has been told. Review it in Orders.`, { item: item.id });
    await update(payload, item.id, { status: 'failed', lastError: e.message, statusNote: 'We hit a problem and our team has been told', nextAttemptAt: null });
    await afterPaidItemFailed(payload, item).catch((err) => payload.logger.error({ err, item: item.id }, 'failed-item follow-up failed'));
  } else if (e.kind === 'auth') {
    if (item.status !== 'waiting_supplier') await notifyStaff(payload, 'ResellerClub refused our API access', `Orders are waiting: ${e.message}. Check the reseller ID, API key and IP whitelist.`, { item: item.id });
    await update(payload, item.id, { status: 'waiting_supplier', lastError: e.message, statusNote: 'Setting up', nextAttemptAt: minutesFromNow(15) });
  } else if (e.kind === 'fatal' || attempts >= MAX_ATTEMPTS) {
    await notifyStaff(payload, `Order item failed: ${item.label}`, `${item.label} could not be completed: ${e.message}. The customer paid and has been told. Review it in Orders: retry it, or tick "Refund now".`, { item: item.id });
    await update(payload, item.id, { status: 'failed', lastError: e.message, statusNote: 'We hit a problem and our team has been told', nextAttemptAt: null });
    await afterPaidItemFailed(payload, item).catch((err) => payload.logger.error({ err, item: item.id }, 'failed-item follow-up failed'));
  } else {
    await update(payload, item.id, { lastError: e.message, nextAttemptAt: minutesFromNow(BACKOFF_MIN[Math.min(attempts - 1, BACKOFF_MIN.length - 1)]) });
  }
}

/**
 * A paid item that can't be completed: the customer is told (they paid and are waiting), and a new email or Workspace
 * subscription is stopped so it doesn't keep charging for a service that doesn't exist. The refund itself stays a
 * staff decision ("Refund now"), because staff may still complete the item by hand.
 */
async function afterPaidItemFailed(payload: Payload, item: OrderItem) {
  if (item.status === 'awaiting_payment' || item.status === 'cancelled') return;
  const order = await payload.findByID({ collection: 'orders', id: item.order as number, depth: 0, overrideAccess: true });
  const { orderFailedHtml } = await import('../../cms/emails');
  const { notifyCustomer } = await import('../billing/notify');
  await notifyCustomer(payload, item.organisation as number, `We couldn’t set up ${item.label}`, orderFailedHtml(item.label, order.reference));
  if ((item.kind === 'email_new' || item.kind === 'workspace_new') && order.stripeSubscriptionId) {
    const { getStripe, isStripeConfigured } = await import('../billing/stripe');
    if (isStripeConfigured()) {
      await getStripe().subscriptions.cancel(order.stripeSubscriptionId, { prorate: false });
      const { audit } = await import('../../cms/audit');
      await audit(payload, { action: 'billing.subscription_cancelled_after_failure', actorType: 'system', entity: 'orders', entityId: String(order.id), meta: { subscription: order.stripeSubscriptionId, item: item.id } });
    }
  }
}

/** The order's status follows its items. */
export async function refreshOrderStatus(payload: Payload, orderId: number) {
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true });
  const { docs: items } = await payload.find({ collection: 'order-items', where: { order: { equals: orderId } }, limit: 100, depth: 0, overrideAccess: true });
  const s = items.map((i) => i.status);
  const done = (x: string) => ['completed', 'cancelled', 'refunded'].includes(x);
  const status =
    order.status === 'cancelled' || order.status === 'refunded' ? order.status
    : s.length && s.every(done) ? 'completed'
    : s.includes('failed') ? 'attention'
    : s.every((x) => x === 'awaiting_payment') ? 'awaiting_payment'
    : 'processing';
  if (status !== order.status) {
    await payload.update({ collection: 'orders', id: orderId, data: { status, ...(status === 'completed' ? { completedAt: new Date().toISOString() } : {}) }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
  }
}

/** Payment confirmed (Stripe webhook): queue every item. Safe to call twice. */
export async function markOrderPaid(payload: Payload, orderId: number, stripe: { sessionId?: string; paymentIntentId?: string } = {}) {
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true });
  if (order.paidAt) {
    // A second, different payment for an order that's already paid (two checkout tabs, a retried renewal): never
    // silently kept. Recorded and staff told to refund it.
    if (stripe.paymentIntentId && order.stripePaymentIntentId && stripe.paymentIntentId !== order.stripePaymentIntentId) {
      const note = `Second payment ${stripe.paymentIntentId} received after the order was already paid — refund it.`;
      if (!(order.staffNotes ?? '').includes(stripe.paymentIntentId)) {
        await payload.update({ collection: 'orders', id: orderId, data: { status: 'attention', staffNotes: `${order.staffNotes ? `${order.staffNotes}\n` : ''}${note}` }, overrideAccess: true, depth: 0 });
        const { notifyStaff } = await import('./notify');
        await notifyStaff(payload, `Duplicate payment on order ${order.reference}`, `${note} The order itself is fine; the extra payment should be refunded in Stripe.`, { order: orderId });
        const { audit } = await import('../../cms/audit');
        await audit(payload, { action: 'billing.duplicate_payment', actorType: 'system', entity: 'orders', entityId: String(orderId), meta: { paymentIntent: stripe.paymentIntentId } });
      }
    }
    return false;
  }
  if (order.status === 'cancelled' || order.status === 'refunded') {
    // Paid after it was cancelled (e.g. an old checkout tab): record it and tell staff to refund
    await payload.update({ collection: 'orders', id: orderId, data: { paidAt: new Date().toISOString(), status: 'attention', stripePaymentIntentId: stripe.paymentIntentId, staffNotes: `${order.staffNotes ? `${order.staffNotes}\n` : ''}Paid after cancellation — refund the customer.` }, overrideAccess: true, depth: 0 });
    const { notifyStaff } = await import('./notify');
    await notifyStaff(payload, `Payment on cancelled order ${order.reference}`, `A payment arrived for cancelled order ${order.reference}. Nothing was set up — please refund it.`, { order: orderId });
    return false;
  }
  await payload.update({ collection: 'orders', id: orderId, data: { paidAt: new Date().toISOString(), status: 'processing', stripePaymentIntentId: stripe.paymentIntentId }, overrideAccess: true, depth: 0 });
  const { docs } = await payload.find({ collection: 'order-items', where: { order: { equals: orderId }, status: { equals: 'awaiting_payment' } }, limit: 100, depth: 0, overrideAccess: true });
  for (const i of docs) await update(payload, i.id, { status: 'paid', nextAttemptAt: null, statusNote: 'Payment received' });
  void processDueItems(payload).catch((err) => payload.logger.error({ err }, 'processing after payment failed'));
  // Profit reporting: Stripe's actual card fee for this payment (best effort, never blocks the order)
  void import('../billing/fees').then(({ recordOrderFees }) => recordOrderFees(payload, orderId));
  return true;
}
