import type { Payload } from 'payload';
import type Stripe from 'stripe';
import type { Organisation, Plan, Service } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { getStripe } from './stripe';

/**
 * Turning Stripe objects into our records. Every function here is idempotent:
 * the success page and the webhook may both call them, in any order, any number of times.
 */

type Interval = 'month' | 'year';
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === 'string' ? v : v?.id ?? null);
const toDate = (unix?: number | null) => (unix ? new Date(unix * 1000).toISOString() : null);

/* ---------------- customers ---------------- */

export async function ensureStripeCustomer(payload: Payload, org: Organisation): Promise<string> {
  if (org.stripeCustomerId) return org.stripeCustomerId;
  const stripe = getStripe();
  const a = org.billingAddress ?? {};
  const customer = await stripe.customers.create({
    name: org.name,
    email: org.billingEmail ?? undefined,
    address: a.line1 ? { line1: a.line1, line2: a.line2 ?? undefined, city: a.city ?? undefined, postal_code: a.postalCode ?? undefined, country: a.country ?? undefined } : undefined,
    metadata: { organisationId: String(org.id) },
  });
  await payload.update({ collection: 'organisations', id: org.id, overrideAccess: true, context: { skipAudit: true }, data: { stripeCustomerId: customer.id } });
  return customer.id;
}

async function organisationForCustomer(payload: Payload, customerId: string | null) {
  if (!customerId) return null;
  const { docs } = await payload.find({ collection: 'organisations', where: { stripeCustomerId: { equals: customerId } }, limit: 1, overrideAccess: true, depth: 0 });
  return docs[0] ?? null;
}

async function planForPrice(payload: Payload, priceId: string | null | undefined): Promise<{ plan: Plan; interval: Interval } | null> {
  if (!priceId) return null;
  const { docs } = await payload.find({
    collection: 'plans',
    where: { or: [{ stripeMonthlyPriceId: { equals: priceId } }, { stripeYearlyPriceId: { equals: priceId } }] },
    limit: 1,
    overrideAccess: true,
  });
  const plan = docs[0];
  if (plan) return { plan, interval: plan.stripeYearlyPriceId === priceId ? 'year' : 'month' };
  // Archived price (plan price changed since): fall back to the price's metadata
  const price = await getStripe().prices.retrieve(priceId);
  const planId = price.metadata?.planId;
  if (!planId) return null;
  const old = await payload.findByID({ collection: 'plans', id: planId, overrideAccess: true }).catch(() => null);
  return old ? { plan: old, interval: (price.recurring?.interval as Interval) ?? 'month' } : null;
}

/* ---------------- checkout ---------------- */

/** Called from the checkout success page and from `checkout.session.completed`. */
export async function fulfilCheckoutSession(payload: Payload, sessionId: string): Promise<Service | null> {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription', 'invoice'] });
  if (session.status !== 'complete' || (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required')) return null;

  const meta = session.metadata ?? {};
  const organisationId = meta.organisationId;
  const planId = meta.planId;
  if (!organisationId || !planId) throw new Error(`Checkout session ${sessionId} is missing metadata`);

  const existing = await findService(payload, { stripeCheckoutSessionId: sessionId });
  let service = existing;
  if (!service) {
    const plan = await payload.findByID({ collection: 'plans', id: planId, overrideAccess: true });
    try {
      service = await payload.create({
        collection: 'services',
        overrideAccess: true,
        data: {
          label: plan.product === 'launchpad' ? 'Launchpad' : plan.product === 'build' ? 'RemoteGeeks Build' : meta.label || plan.name,
          domain: meta.domain || undefined,
          organisation: Number(organisationId),
          plan: plan.id,
          product: plan.product,
          interval: (meta.interval as Interval) || 'month',
          // Launchpad and Build have nothing to set up at a supplier: the allowance applies as soon as it's paid
          status: plan.product === 'launchpad' || plan.product === 'build' ? 'active' : 'provisioning',
          ...(plan.product === 'launchpad' || plan.product === 'build' ? { activatedAt: new Date().toISOString() } : {}),
          stripeCheckoutSessionId: sessionId,
          stripeSubscriptionId: idOf(session.subscription),
        },
      });
      await audit(payload, { action: 'billing.service_purchased', actorType: 'customer', actorId: meta.customerId, entity: 'services', entityId: String(service.id), meta: { plan: plan.slug, interval: meta.interval } });
      if (service.product === 'launchpad') await (await import('@/lib/launchpad/billing-sync')).onLaunchpadServiceChange(payload, service, null);
    } catch (err) {
      // Lost a race with the webhook (unique session id) — use the record it created
      service = await findService(payload, { stripeCheckoutSessionId: sessionId });
      if (!service) throw err;
    }
  }

  if (session.subscription && typeof session.subscription === 'object') await syncSubscription(payload, session.subscription);
  if (session.invoice && typeof session.invoice === 'object') await upsertInvoice(payload, session.invoice);
  const done = await findService(payload, { stripeCheckoutSessionId: sessionId });
  // Build: the first month's messages (the webhook may have seen the invoice before this service existed)
  if (done?.product === 'build' && session.invoice && typeof session.invoice === 'object') await (await import('@/lib/build/plans')).grantForInvoice(payload, session.invoice, done);
  return done;
}

async function findService(payload: Payload, where: { stripeCheckoutSessionId?: string; stripeSubscriptionId?: string }) {
  const [key, value] = Object.entries(where)[0];
  const { docs } = await payload.find({ collection: 'services', where: { [key]: { equals: value } }, limit: 1, overrideAccess: true, depth: 0 });
  return docs[0] ?? null;
}

/* ---------------- subscriptions ---------------- */

/** Keep a service in step with its Stripe subscription (status, renewal date, plan changes). */
export async function syncSubscription(payload: Payload, sub: Stripe.Subscription) {
  const service = await findService(payload, { stripeSubscriptionId: sub.id });
  if (!service) return null; // created later by checkout fulfilment, which calls this again

  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const periodEnd = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  const matched = await planForPrice(payload, item?.price?.id);

  let status: Service['status'] = service.status;
  switch (sub.status) {
    case 'active':
    case 'trialing':
      // Back in good standing: active again if it was set up before, otherwise still setting up
      if (['past_due', 'suspended', 'pending_payment', 'cancelled'].includes(service.status)) status = service.activatedAt ? 'active' : 'provisioning';
      break;
    case 'past_due':
    case 'unpaid':
      status = 'past_due';
      break;
    case 'canceled':
    case 'incomplete_expired':
      status = 'cancelled';
      break;
    case 'incomplete':
      status = 'pending_payment';
      break;
    case 'paused':
      status = 'suspended';
      break;
  }

  const data: Partial<Service> = {
    status,
    currentPeriodEnd: toDate(sub.cancel_at ?? periodEnd),
    cancelAtPeriodEnd: !!sub.cancel_at_period_end || !!sub.cancel_at,
    ...(matched ? { plan: matched.plan.id, interval: matched.interval } : {}),
  };
  const changed = Object.entries(data).some(([k, v]) => {
    const cur = (service as unknown as Record<string, unknown>)[k];
    return (typeof cur === 'object' && cur ? (cur as { id?: unknown }).id : cur) !== v && !(k === 'currentPeriodEnd' && cur && v && new Date(cur as string).getTime() === new Date(v as string).getTime());
  });
  if (!changed) return service;

  const updated = await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data });
  if (updated.product === 'launchpad') await (await import('@/lib/launchpad/billing-sync')).onLaunchpadServiceChange(payload, updated, service);
  if (updated.product === 'build') await (await import('@/lib/build/plans')).onBuildServiceChange(payload, updated, service);
  if (status !== service.status) {
    await audit(payload, { action: 'billing.service_status', actorType: 'system', entity: 'services', entityId: String(service.id), meta: { from: service.status, to: status, stripeStatus: sub.status } });
  }
  return updated;
}

/* ---------------- invoices ---------------- */

export async function upsertInvoice(payload: Payload, inv: Stripe.Invoice) {
  if (!inv.id) return null;
  const org = await organisationForCustomer(payload, idOf(inv.customer as string | { id: string }));
  if (!org) return null;

  const legacy = inv as unknown as { subscription?: string | { id: string }; tax?: number | null };
  const subscriptionId =
    idOf(inv.parent?.subscription_details?.subscription as string | { id: string } | undefined) ?? idOf(legacy.subscription) ?? null;
  const tax = Array.isArray(inv.total_taxes) ? inv.total_taxes.reduce((sum, t) => sum + (t.amount ?? 0), 0) : legacy.tax ?? 0;

  const data = {
    number: inv.number ?? undefined,
    organisation: org.id,
    stripeInvoiceId: inv.id,
    stripeSubscriptionId: subscriptionId,
    status: (inv.status ?? 'draft') as 'draft' | 'open' | 'paid' | 'void' | 'uncollectible',
    currency: inv.currency,
    total: inv.total,
    amountDue: inv.amount_remaining ?? inv.amount_due,
    tax,
    hostedInvoiceUrl: inv.hosted_invoice_url ?? null,
    invoicePdf: inv.invoice_pdf ?? null,
    issuedAt: toDate(inv.status_transitions?.finalized_at ?? inv.created),
    periodStart: toDate(inv.period_start),
    periodEnd: toDate(inv.period_end),
  };

  const { docs } = await payload.find({ collection: 'invoices', where: { stripeInvoiceId: { equals: inv.id } }, limit: 1, overrideAccess: true, depth: 0 });
  if (docs[0]) return payload.update({ collection: 'invoices', id: docs[0].id, overrideAccess: true, data });
  try {
    return await payload.create({ collection: 'invoices', overrideAccess: true, data });
  } catch {
    // Another event created it first
    const again = await payload.find({ collection: 'invoices', where: { stripeInvoiceId: { equals: inv.id } }, limit: 1, overrideAccess: true, depth: 0 });
    return again.docs[0] ? payload.update({ collection: 'invoices', id: again.docs[0].id, overrideAccess: true, data }) : null;
  }
}
