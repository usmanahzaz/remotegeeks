import type { Payload } from 'payload';
import { expiredHtml, expiryReminderHtml, renewalFailedHtml } from '../../cms/emails';
import { audit } from '../../cms/audit';
import { chargeSavedCard } from '../orders/checkout';
import { markOrderPaid } from '../orders/engine';
import { reference } from '../orders/forms';
import { notifyStaff } from '../orders/notify';
import { tldOf } from '../domains/names';
import { notifyCustomer } from './notify';
import type { Domain, Service } from '@/cms/payload-types';
import { withDbLock } from '../db-lock';

/**
 * Renewals, run by the background worker (hourly; everything here is safe to repeat):
 *  - domains with auto-renew: an order is created 30 days before expiry and the saved card charged;
 *    the order engine renews at ResellerClub only once the payment succeeded
 *  - failed charges are retried every 3 days (3 tries), with an email each time
 *  - reminders at 30, 7 and 1 days for domains that won't renew on their own; expired domains are marked
 *  - email plans renew through their Stripe subscription (see renewEmailService, called by the webhook);
 *    without Stripe (test mode) they renew automatically when due
 */
const DAY = 86_400_000;
const RENEW_AHEAD_DAYS = 30;
const RETRY_EVERY_DAYS = 3;
const MAX_CHARGES = 3;
const REMINDERS = [30, 7, 1];

async function renewalPrice(payload: Payload, domain: string) {
  const { docs } = await payload.find({ collection: 'tlds', where: { extension: { equals: tldOf(domain) } }, limit: 1, depth: 0, overrideAccess: true });
  return docs[0]?.priceRenew ?? null;
}

/** Renewal orders the worker created itself ("Automatic renewal"); only these are ever charged without the customer. */
const isAutomatic = async (payload: Payload, item: { details?: unknown; order: unknown }) => {
  if ((item.details as { auto?: boolean } | null)?.auto) return true;
  const orderId = typeof item.order === 'object' && item.order ? (item.order as { id: number }).id : (item.order as number);
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true }).catch(() => null);
  return order?.staffNotes === 'Automatic renewal';
};

/**
 * The automatic renewal for this expiry, if one was already created. A "Renew now" order the customer started and
 * left unpaid is not one: it may be for several years, and only the customer can choose to pay it.
 */
async function openRenewal(payload: Payload, domain: Domain) {
  const since = new Date(Date.now() - (RENEW_AHEAD_DAYS + 5) * DAY).toISOString();
  const { docs } = await payload.find({
    collection: 'order-items',
    where: { kind: { equals: 'domain_renew' }, label: { equals: domain.name }, createdAt: { greater_than: since }, status: { not_in: ['cancelled', 'refunded'] } },
    sort: '-createdAt', limit: 10, depth: 0, overrideAccess: true,
  });
  for (const d of docs) if (await isAutomatic(payload, d)) return d;
  return null;
}

async function charge(payload: Payload, orderId: number, domain: Domain) {
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true });
  const org = await payload.findByID({ collection: 'organisations', id: order.organisation as number, depth: 0, overrideAccess: true });
  const attempts = (order.chargeAttempts ?? 0) + 1;
  await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { chargeAttempts: attempts, lastChargeAt: new Date().toISOString() } });
  const result = await chargeSavedCard(payload, order, org);
  if (result === 'paid' || result === 'test') {
    await audit(payload, { action: 'billing.renewal_charged', actorType: 'system', entity: 'orders', entityId: String(order.id), meta: { domain: domain.name, total: order.total, test: result === 'test' } });
    return true;
  }
  await audit(payload, { action: 'billing.renewal_failed', actorType: 'system', entity: 'orders', entityId: String(order.id), meta: { domain: domain.name, reason: result.failed, attempts } });
  await notifyCustomer(payload, org.id, `Action needed: renew ${domain.name}`, renewalFailedHtml(domain.name, domain.expiresAt, result.failed, order.reference));
  if (attempts >= MAX_CHARGES) await notifyStaff(payload, `Renewal unpaid: ${domain.name}`, `Charging the saved card failed ${attempts} times (${result.failed}). The domain expires ${domain.expiresAt ?? 'soon'}.`, { order: order.id });
  return false;
}

export async function runDomainRenewals(payload: Payload) {
  const now = Date.now();
  const { docs: due } = await payload.find({
    collection: 'domains',
    where: { status: { equals: 'active' }, autoRenew: { equals: true }, expiresAt: { less_than_equal: new Date(now + RENEW_AHEAD_DAYS * DAY).toISOString() } },
    limit: 500, depth: 0, overrideAccess: true,
  });
  let created = 0, retried = 0;
  for (const d of due) {
    const open = await openRenewal(payload, d);
    if (open) {
      // Unpaid renewal: try the card again every few days
      if (open.status !== 'awaiting_payment') continue;
      const order = await payload.findByID({ collection: 'orders', id: open.order as number, depth: 0, overrideAccess: true });
      const last = order.lastChargeAt ? new Date(order.lastChargeAt).getTime() : 0;
      if ((order.chargeAttempts ?? 0) < MAX_CHARGES && now - last > RETRY_EVERY_DAYS * DAY) { await charge(payload, order.id, d); retried++; }
      continue;
    }
    const price = await renewalPrice(payload, d.name);
    if (price == null) { await notifyStaff(payload, `No renewal price for ${d.name}`, `${tldOf(d.name)} has no renew price in Pricing, so ${d.name} can't be renewed automatically.`); continue; }
    const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: d.organisation as number, total: price, status: 'awaiting_payment', staffNotes: 'Automatic renewal' } });
    await payload.create({
      collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
      data: { order: order.id, organisation: d.organisation as number, kind: 'domain_renew', label: d.name, years: 1, amount: price, status: 'awaiting_payment', domain: d.id, details: { domainId: d.id, priorExpiry: d.expiresAt ?? undefined, auto: true } as never },
    });
    created++;
    await charge(payload, order.id, d);
  }
  return { created, retried };
}

/** Reminders for domains that won't renew by themselves, and marking expired ones. */
export async function runDomainReminders(payload: Payload) {
  const now = Date.now();
  const { docs } = await payload.find({ collection: 'domains', where: { status: { in: ['active', 'expired'] }, expiresAt: { exists: true } }, limit: 2000, depth: 0, overrideAccess: true });
  let sent = 0;
  for (const d of docs) {
    const exp = new Date(d.expiresAt!).getTime();
    const keys = new Set((d.remindersSent as string[] | null) ?? []);
    const key = (k: string) => `${d.expiresAt}:${k}`;
    const add = async (k: string) => { keys.add(key(k)); await payload.update({ collection: 'domains', id: d.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { remindersSent: [...keys] } }); };

    if (exp < now) {
      if (d.status === 'active') await payload.update({ collection: 'domains', id: d.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { status: 'expired' } });
      if (!keys.has(key('expired'))) { await notifyCustomer(payload, d.organisation as number, `${d.name} has expired`, expiredHtml(d.name)); await add('expired'); sent++; }
      continue;
    }
    const open = d.autoRenew ? await openRenewal(payload, d) : null;
    const willRenew = d.autoRenew && open?.status !== 'awaiting_payment'; // unpaid renewals already email on each failed try
    const daysLeft = Math.ceil((exp - now) / DAY);
    // The most urgent reminder that applies (5 days left → the 7-day one), once; larger ones count as sent
    const r = [...REMINDERS].sort((a, b) => a - b).find((x) => daysLeft <= x);
    if (r != null && !keys.has(key(String(r)))) {
      // Auto-renewing domains only get the 30-day heads-up; the others get every reminder
      if (!willRenew || r === 30) { await notifyCustomer(payload, d.organisation as number, `${d.name} expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`, expiryReminderHtml(d.name, d.expiresAt, !!d.autoRenew)); sent++; }
      for (const x of REMINDERS.filter((x) => x >= r)) keys.add(key(String(x)));
      await add(String(r));
    }
  }
  return sent;
}

/** One email renewal: an order that's already paid (by Stripe or in test mode), which the order engine renews at the supplier. */
export async function renewEmailService(payload: Payload, service: Service, opts: { stripeInvoiceId?: string; amount?: number; paymentIntentId?: string } = {}) {
  if (opts.stripeInvoiceId) {
    const { totalDocs } = await payload.count({ collection: 'orders', where: { stripeInvoiceId: { equals: opts.stripeInvoiceId } }, overrideAccess: true });
    if (totalDocs) return null; // this invoice was already handled
  }
  const amount = opts.amount ?? 0;
  const order = await payload.create({ collection: 'orders', overrideAccess: true, depth: 0, data: { reference: reference(), organisation: service.organisation as number, total: amount, status: 'awaiting_payment', staffNotes: service.product === 'workspace' ? 'Google Workspace renewal' : 'Email plan renewal', ...(opts.stripeInvoiceId ? { stripeInvoiceId: opts.stripeInvoiceId } : {}) } });
  await payload.create({
    collection: 'order-items', overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: { order: order.id, organisation: service.organisation as number, kind: service.product === 'workspace' ? 'workspace_renew' : 'email_renew', label: service.domain ?? service.label, quantity: service.quantity ?? 1, years: 1, amount, status: 'awaiting_payment', service: service.id, details: { months: service.interval === 'year' ? 12 : 1, priorExpiry: service.currentPeriodEnd ?? undefined } },
  });
  await markOrderPaid(payload, order.id, { paymentIntentId: opts.paymentIntentId });
  return order;
}

/** Test mode only (no Stripe): email plans renew themselves when due. */
async function runTestEmailRenewals(payload: Payload) {
  if (process.env.ALLOW_MOCK_SUPPLIER !== 'true' || process.env.STRIPE_SECRET_KEY) return 0;
  const { docs } = await payload.find({ collection: 'services', where: { product: { in: ['email', 'workspace'] }, status: { equals: 'active' }, stripeSubscriptionId: { exists: false }, cancelAtPeriodEnd: { not_equals: true }, currentPeriodEnd: { less_than_equal: new Date(Date.now() + DAY).toISOString() } }, limit: 100, depth: 1, overrideAccess: true });
  let n = 0;
  for (const s of docs) {
    const since = new Date(Date.now() - 5 * DAY).toISOString();
    const { totalDocs } = await payload.count({ collection: 'order-items', where: { kind: { in: ['email_renew', 'workspace_renew'] }, service: { equals: s.id }, createdAt: { greater_than: since } }, overrideAccess: true });
    if (totalDocs) continue;
    const plan = typeof s.emailPlan === 'object' ? s.emailPlan : null;
    const unit = s.interval === 'year' ? plan?.priceYearly : plan?.priceMonthly;
    await renewEmailService(payload, s, { amount: Math.round((unit ?? 0) * (s.quantity ?? 1) * 100) / 100 });
    n++;
  }
  return n;
}

export async function runBilling(payload: Payload) {
  // One process at a time: during a deploy two instances run their workers side by side, and both would charge
  const result = await withDbLock(payload, 'billing-run', () => runBillingNow(payload));
  return result ?? { renewals: { created: 0, retried: 0 }, reminders: 0, emails: 0 };
}

async function runBillingNow(payload: Payload) {
  const renewals = await runDomainRenewals(payload);
  const reminders = await runDomainReminders(payload);
  const emails = await runTestEmailRenewals(payload);
  if (renewals.created || renewals.retried || reminders || emails) payload.logger.info({ renewals, reminders, emails }, 'billing run');
  return { renewals, reminders, emails };
}

