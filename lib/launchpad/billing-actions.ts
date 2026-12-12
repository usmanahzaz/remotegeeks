'use server';

import { launchpadSalesOpen } from './visibility';
import { revalidatePath } from 'next/cache';
import type Stripe from 'stripe';
import type { Plan } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { allowed, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { automaticTax, getStripe, isStripeConfigured, checkoutReturn, checkoutUrl } from '@/lib/billing/stripe';
import { ensureStripeCustomer, syncSubscription } from '@/lib/billing/fulfil';
import { isCardDecline, startNewCardSession } from '@/lib/billing/new-card';
import { launchpadService } from './entitlements';
import { launchpadLineItems } from './stripe-meters';

/*
 * Buying and changing Launchpad plans. Uses the organisation's existing Stripe customer, so Launchpad
 * appears on the same billing page and card as domains and email.
 *  - New subscription: Stripe Checkout (base price + metered overage prices on monthly plans)
 *  - Upgrade (more per month, or monthly → yearly): immediate, prorated, invoiced now
 *  - Downgrade: at the end of the period, with a Stripe subscription schedule (nothing changes until then)
 *  - Cancel: at the end of the period; resume any time before
 */

/** `declined`: the card was refused, so the page offers to try another card. */
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; declined?: boolean };
const canPay = (role: string) => role === 'owner' || role === 'billing';
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));
const perMonth = (p: Plan, interval: 'month' | 'year') => (interval === 'year' && p.yearlyPrice ? p.yearlyPrice / 12 : p.monthlyPrice);

async function ctx() {
  const c = await requirePanel();
  if (!canPay(c.role)) throw new Error('Only account owners and billing members can change the Launchpad plan.');
  if (!isStripeConfigured()) throw new Error('Online payments aren’t switched on yet. Please contact our team.');
  return c;
}
const fail = (err: unknown): { ok: false; error: string; declined?: boolean } => {
  const msg = err instanceof Error ? err.message : '';
  console.error('[launchpad] billing action failed', err);
  if (isCardDecline(err)) return { ok: false, declined: true, error: 'Your card was declined, so your plan hasn’t changed and nothing was charged.' };
  return { ok: false, error: msg && !/stripe|api|request/i.test(msg) ? msg : 'We couldn’t change the plan. Please try again in a moment.' };
};

const SALES_CLOSED = 'Launchpad plans open soon. We’ll email you as soon as you can subscribe.';

async function planBySlug(slug: string) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'plans', where: { and: [{ slug: { equals: slug } }, { product: { equals: 'launchpad' } }, { active: { equals: true } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new Error('That plan isn’t available.');
  return docs[0];
}

export async function startLaunchpadCheckout(slug: string, interval: 'month' | 'year'): Promise<Result<{ url: string }>> {
  try {
    if (!launchpadSalesOpen()) return { ok: false, error: SALES_CLOSED };
    const c = await ctx();
    if (!(await allowed('order', `lpcheckout:${c.organisation.id}`))) return { ok: false, error: TOO_MANY };
    const plan = await planBySlug(slug);
    const existing = await launchpadService(c.organisation.id);
    if (existing && existing.status !== 'pending_payment') return { ok: false, error: 'You already have a Launchpad plan. Change it below instead.' };
    const items = launchpadLineItems(plan, interval === 'year' && plan.yearlyPrice ? 'year' : 'month');
    if (!items.length) return { ok: false, error: 'This plan isn’t ready for online payment yet. Please contact our team.' };
    const payload = await getPayloadClient();
    const customer = await ensureStripeCustomer(payload, c.organisation);
    const origin = await currentOrigin();
    const metadata = { organisationId: String(c.organisation.id), customerId: String(c.customer.id), planId: String(plan.id), interval, label: 'Launchpad', product: 'launchpad' };
    const session = await getStripe().checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: items,
      metadata,
      subscription_data: { metadata },
      client_reference_id: String(c.organisation.id),
      // Free plans don't ask for a card
      payment_method_collection: plan.monthlyPrice === 0 ? 'if_required' : 'always',
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
      automatic_tax: { enabled: automaticTax() },
      allow_promotion_codes: true,
      ...checkoutReturn(`${origin}/panel/launchpad/plans?session_id={CHECKOUT_SESSION_ID}`, `${origin}/panel/launchpad/plans?cancelled=1`),
    }, { idempotencyKey: `lp-checkout-${c.organisation.id}-${plan.id}-${interval}-${Math.floor(Date.now() / 15000)}` });
    await audit(payload, { action: 'launchpad.checkout_started', actorType: 'customer', actorId: String(c.customer.id), entity: 'plans', entityId: String(plan.id), meta: { interval, session: session.id } });
    return { ok: true, url: checkoutUrl(session, '/panel/launchpad/plans?cancelled=1') };
  } catch (err) { return fail(err); }
}

/** Items for a schedule phase, from a live subscription (metered items have no quantity). */
const phaseItems = (sub: Stripe.Subscription) => sub.items.data.map((i) => (i.price.recurring?.usage_type === 'metered' ? { price: i.price.id } : { price: i.price.id, quantity: i.quantity ?? 1 }));

async function releaseSchedule(stripe: Stripe, sub: Stripe.Subscription) {
  const sched = typeof sub.schedule === 'string' ? sub.schedule : sub.schedule?.id;
  if (sched) await stripe.subscriptionSchedules.release(sched).catch(() => undefined);
}

type NextPhase = { items: Stripe.SubscriptionScheduleUpdateParams.Phase.Item[]; metadata: Record<string, string> };

/** The change already scheduled for the end of the period (a downgrade), so it can be put back if an upgrade fails. */
async function scheduledPhase(stripe: Stripe, sub: Stripe.Subscription): Promise<NextPhase | null> {
  const id = typeof sub.schedule === 'string' ? sub.schedule : sub.schedule?.id;
  if (!id) return null;
  const sched = await stripe.subscriptionSchedules.retrieve(id).catch(() => null);
  const last = sched && sched.status === 'active' && sched.phases.length > 1 ? sched.phases[sched.phases.length - 1] : null;
  if (!last) return null;
  return {
    items: last.items.map((i) => ({ price: typeof i.price === 'string' ? i.price : i.price.id, ...(i.quantity != null ? { quantity: i.quantity } : {}) })),
    metadata: Object.fromEntries(Object.entries(last.metadata ?? {}).map(([k, v]) => [k, String(v)])),
  };
}

/** Keep the subscription as it is until the period ends, then switch to `next` (no proration). */
async function scheduleAtPeriodEnd(stripe: Stripe, subscriptionId: string, next: NextPhase) {
  const fresh = await stripe.subscriptions.retrieve(subscriptionId);
  const schedule = await stripe.subscriptionSchedules.create({ from_subscription: fresh.id });
  const phase = schedule.phases[0];
  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: 'release',
    phases: [
      { items: phaseItems(fresh), start_date: phase.start_date, end_date: phase.end_date },
      { items: next.items, proration_behavior: 'none', metadata: next.metadata },
    ],
  });
}

export async function changeLaunchpadPlan(slug: string, interval: 'month' | 'year'): Promise<Result<{ when: 'now' | 'period_end' }>> {
  try {
    if (!launchpadSalesOpen()) return { ok: false, error: SALES_CLOSED };
    const c = await ctx();
    if (!(await allowed('order', `lpchange:${c.organisation.id}`))) return { ok: false, error: TOO_MANY };
    const payload = await getPayloadClient();
    const service = await launchpadService(c.organisation.id);
    if (!service?.stripeSubscriptionId) return { ok: false, error: 'You don’t have a Launchpad plan yet.' };
    const current = typeof service.plan === 'object' && service.plan ? service.plan : await payload.findByID({ collection: 'plans', id: idOf(service.plan), depth: 0, overrideAccess: true });
    const next = await planBySlug(slug);
    const nextInterval = interval === 'year' && next.yearlyPrice ? 'year' : 'month';
    const curInterval = (service.interval ?? 'month') as 'month' | 'year';
    if (next.id === current.id && nextInterval === curInterval) return { ok: false, error: 'That’s your current plan.' };
    const items = launchpadLineItems(next, nextInterval);
    if (!items.length) return { ok: false, error: 'This plan isn’t ready for online payment yet.' };

    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(service.stripeSubscriptionId);
    const scheduled = await scheduledPhase(stripe, sub); // a downgrade already scheduled, kept if this upgrade fails
    await releaseSchedule(stripe, sub); // the subscription can't be changed while a schedule manages it
    const upgrade = perMonth(next, nextInterval) > perMonth(current, curInterval) || (nextInterval === 'year' && curInterval === 'month');

    if (upgrade) {
      let updated: Stripe.Subscription;
      try {
        updated = await stripe.subscriptions.update(sub.id, {
          items: [...sub.items.data.map((i) => ({ id: i.id, deleted: true as const })), ...items],
          proration_behavior: 'always_invoice',
          payment_behavior: 'error_if_incomplete', // declined: nothing changes and nothing is charged
          cancel_at_period_end: false,
          metadata: { ...sub.metadata, planId: String(next.id), interval: nextInterval },
        });
      } catch (err) {
        // Nothing changed, so put back the downgrade that was scheduled (the panel still shows it)
        if (scheduled) await scheduleAtPeriodEnd(stripe, sub.id, scheduled).catch((e) => console.error('[launchpad] could not restore the scheduled downgrade', e));
        throw err;
      }
      await syncSubscription(payload, updated); // apply the new allowance straight away (the webhook repeats it harmlessly)
      await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { launchpadBilling: { ...service.launchpadBilling, pendingPlan: null } } });
    } else {
      await scheduleAtPeriodEnd(stripe, sub.id, { items, metadata: { planId: String(next.id), interval: nextInterval } });
      await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { launchpadBilling: { ...service.launchpadBilling, pendingPlan: next.id } } });
    }
    await audit(payload, { action: upgrade ? 'launchpad.plan_upgraded' : 'launchpad.plan_downgrade_scheduled', actorType: 'customer', actorId: String(c.customer.id), entity: 'services', entityId: String(service.id), meta: { from: current.slug, to: next.slug, interval: nextInterval } });
    revalidatePath('/panel/launchpad', 'layout');
    return { ok: true, when: upgrade ? 'now' : 'period_end' };
  } catch (err) { return fail(err); }
}

/** After a declined upgrade: Stripe's page to add a card, then back to Plans to finish the upgrade. */
export async function addCardForUpgrade(slug: string, interval: 'month' | 'year'): Promise<Result<{ url: string }>> {
  try {
    const c = await ctx();
    if (!(await allowed('order', `lpcard:${c.organisation.id}`))) return { ok: false, error: TOO_MANY };
    const plan = await planBySlug(slug); // only a real plan goes into the return address
    const payload = await getPayloadClient();
    const url = await startNewCardSession(payload, c.organisation, await currentOrigin(), `/panel/launchpad/plans?retry=${encodeURIComponent(plan.slug)}&ri=${interval === 'year' ? 'year' : 'month'}`);
    await audit(payload, { action: 'billing.new_card_started', actorType: 'customer', actorId: String(c.customer.id), entity: 'organisations', entityId: String(c.organisation.id), meta: { for: 'launchpad_upgrade', plan: plan.slug } });
    return { ok: true, url };
  } catch (err) { return fail(err); }
}

export async function setLaunchpadCancellation(cancel: boolean): Promise<Result> {
  try {
    const c = await ctx();
    const payload = await getPayloadClient();
    const service = await launchpadService(c.organisation.id);
    if (!service?.stripeSubscriptionId) return { ok: false, error: 'You don’t have a Launchpad plan.' };
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(service.stripeSubscriptionId);
    if (cancel) await releaseSchedule(stripe, sub);
    const updated = await stripe.subscriptions.update(sub.id, { cancel_at_period_end: cancel });
    await syncSubscription(payload, updated);
    if (cancel) await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { launchpadBilling: { ...service.launchpadBilling, pendingPlan: null } } });
    await audit(payload, { action: cancel ? 'launchpad.cancel_scheduled' : 'launchpad.cancel_undone', actorType: 'customer', actorId: String(c.customer.id), entity: 'services', entityId: String(service.id) });
    revalidatePath('/panel/launchpad', 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}

export async function cancelPendingDowngrade(): Promise<Result> {
  try {
    const c = await ctx();
    const payload = await getPayloadClient();
    const service = await launchpadService(c.organisation.id);
    if (!service?.stripeSubscriptionId) return { ok: false, error: 'You don’t have a Launchpad plan.' };
    const stripe = getStripe();
    await releaseSchedule(stripe, await stripe.subscriptions.retrieve(service.stripeSubscriptionId));
    await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { launchpadBilling: { ...service.launchpadBilling, pendingPlan: null } } });
    revalidatePath('/panel/launchpad', 'layout');
    return { ok: true };
  } catch (err) { return fail(err); }
}
