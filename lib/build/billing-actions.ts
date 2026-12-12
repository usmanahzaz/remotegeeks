'use server';

import type { Plan } from '@/cms/payload-types';
import { PAUSED_PLANS } from './plan-seeds';
import { audit } from '@/cms/audit';
import { allowed, clientIp, TOO_MANY } from '@/lib/rate-limit';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { currentOrigin } from '@/lib/panel/url';
import { automaticTax, checkoutReturn, checkoutUrl, getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { ensureStripeCustomer, syncSubscription } from '@/lib/billing/fulfil';
import { isCardDecline } from '@/lib/billing/new-card';
import { syncPlanToStripe } from '@/lib/billing/sync';
import { buildOpen } from './flags';
import { buildEntitlements, buildService } from './plans';
import { topUpFor } from './topups';

/*
 * Buying a Geekie plan, on the organisation's existing Stripe customer (one card and one billing page for
 * every product).
 *  - New plan: Stripe Checkout, monthly. The cheap Basic plan is a target for card testing, so: signed-in, confirmed
 *    accounts only, rate limits per account and per address, 3D Secure on every card where the bank supports it,
 *    and Stripe Radar on every payment.
 *  - Upgrade: immediate, prorated and invoiced now; the extra messages for this month are added straight away.
 *  - Downgrade or cancel: from Billing (cancel at period end). Plan downgrades arrive later.
 */

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; declined?: boolean };
const canPay = (role: string) => role === 'owner' || role === 'billing';
const NOT_ALLOWED = 'Only account owners and billing members can choose a plan.';
const OFF = 'Online payment isn’t switched on yet. Please contact our team.';

function fail(err: unknown): { ok: false; error: string; declined?: boolean } {
  console.error('[build] billing action failed', err);
  if (isCardDecline(err)) return { ok: false, declined: true, error: 'Your card was declined, so your plan hasn’t changed and nothing was charged.' };
  return { ok: false, error: 'We couldn’t reach our payment provider. Please try again in a moment.' };
}

async function buildPlan(slug: string): Promise<Plan | null> {
  if (PAUSED_PLANS.includes(String(slug))) return null;
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'plans', where: { and: [{ slug: { equals: String(slug) } }, { product: { equals: 'build' } }, { active: { equals: true } }] }, limit: 1, depth: 0, overrideAccess: true });
  let plan = docs[0] ?? null;
  // Plans are created without Stripe (scripts/seed.ts); the first purchase makes the Stripe product and price
  if (plan && !plan.stripeMonthlyPriceId) {
    await syncPlanToStripe(payload, plan);
    plan = await payload.findByID({ collection: 'plans', id: plan.id, depth: 0, overrideAccess: true });
  }
  return plan;
}

/** Stripe Checkout for a new Geekie plan. `projectId` / `toBuild` (the idea waiting on /build): where to come back to afterwards. */
export async function startBuildCheckout(slug: string, projectId?: number | null, toBuild = false): Promise<Result<{ url: string }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const c = await requirePanel();
    if (!canPay(c.role)) return { ok: false, error: NOT_ALLOWED };
    if (!isStripeConfigured()) return { ok: false, error: OFF };
    if (!(await allowed('buildcheckout', `org:${c.organisation.id}`)) || !(await allowed('buildcheckout', `ip:${await clientIp()}`))) return { ok: false, error: TOO_MANY };
    const existing = await buildService(await getPayloadClient(), c.organisation.id);
    if (existing && existing.status !== 'pending_payment') return { ok: false, error: 'You already have a Geekie plan. Change it below instead.' };
    const plan = await buildPlan(slug);
    if (!plan) return { ok: false, error: 'That plan isn’t available.' };
    if (!plan.stripeMonthlyPriceId) return { ok: false, error: 'This plan isn’t ready for online payment yet. Please contact our team.' };

    const payload = await getPayloadClient();
    const customer = await ensureStripeCustomer(payload, c.organisation);
    const origin = await currentOrigin();
    const back = (Number.isInteger(Number(projectId)) && Number(projectId) > 0 ? `&project=${Number(projectId)}` : '') + (toBuild ? '&next=build' : '');
    const metadata = { organisationId: String(c.organisation.id), customerId: String(c.customer.id), planId: String(plan.id), interval: 'month', label: 'Geekie', product: 'build' };
    const session = await getStripe().checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price: plan.stripeMonthlyPriceId, quantity: 1 }],
      metadata,
      subscription_data: { metadata },
      client_reference_id: String(c.organisation.id),
      payment_method_collection: 'always',
      // 3D Secure whenever the card's bank supports it: stops most card testing on the $1.99 plan
      payment_method_options: { card: { request_three_d_secure: 'any' } },
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
      automatic_tax: { enabled: automaticTax() },
      allow_promotion_codes: true,
      ...checkoutReturn(`${origin}/panel/build/plans?session_id={CHECKOUT_SESSION_ID}${back}`, `${origin}/panel/build/plans?cancelled=1${back}`),
    }, { idempotencyKey: `build-checkout-${c.organisation.id}-${plan.id}-${Math.floor(Date.now() / 15000)}` });
    await audit(payload, { action: 'build.checkout_started', actorType: 'customer', actorId: String(c.customer.id), entity: 'plans', entityId: String(plan.id), meta: { session: session.id } });
    return { ok: true, url: checkoutUrl(session, `/panel/build/plans?cancelled=1${back}`) };
  } catch (err) {
    return fail(err);
  }
}

/** Stripe Checkout for extra messages (a one-off payment). Needs a paid-up Geekie plan: top-ups last as long as it does. */
export async function startTopUp(projectId?: number | null): Promise<Result<{ url: string }>> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const c = await requirePanel();
    if (!canPay(c.role)) return { ok: false, error: 'Only account owners and billing members can buy messages.' };
    if (!isStripeConfigured()) return { ok: false, error: OFF };
    if (!(await allowed('buildcheckout', `org:${c.organisation.id}`)) || !(await allowed('buildcheckout', `ip:${await clientIp()}`))) return { ok: false, error: TOO_MANY };
    const payload = await getPayloadClient();
    const ent = await buildEntitlements(payload, c.organisation.id);
    if (!ent.plan) return { ok: false, error: 'Choose a plan first: extra messages are added on top of it.' };
    if (ent.state !== 'active') return { ok: false, error: 'Your plan has a payment overdue. Update your card in Billing first.' };
    const t = topUpFor(ent.plan.slug);

    const customer = await ensureStripeCustomer(payload, c.organisation);
    const origin = await currentOrigin();
    const back = Number.isInteger(Number(projectId)) && Number(projectId) > 0 ? `&project=${Number(projectId)}` : '';
    const metadata = { product: 'build-topup', organisationId: String(c.organisation.id), customerId: String(c.customer.id), messages: String(t.messages), plan: ent.plan.slug };
    const session = await getStripe().checkout.sessions.create({
      mode: 'payment',
      customer,
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: t.priceCents, tax_behavior: 'exclusive', product_data: { name: `Geekie — ${t.messages} extra messages`, description: 'Kept from month to month while your plan lasts.' } } }],
      metadata,
      payment_intent_data: { metadata, description: `Geekie: ${t.messages} extra messages` },
      client_reference_id: String(c.organisation.id),
      payment_method_options: { card: { request_three_d_secure: 'any' } },
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      automatic_tax: { enabled: automaticTax() },
      invoice_creation: { enabled: true, invoice_data: { metadata } },
      ...checkoutReturn(`${origin}/panel/build/plans?topup_session={CHECKOUT_SESSION_ID}${back}`, `${origin}/panel/build/plans?cancelled=1${back}`),
    }, { idempotencyKey: `build-topup-${c.organisation.id}-${Math.floor(Date.now() / 15000)}` });
    await audit(payload, { action: 'build.topup_started', actorType: 'customer', actorId: String(c.customer.id), entity: 'organisations', entityId: String(c.organisation.id), meta: { session: session.id, messages: t.messages } });
    return { ok: true, url: checkoutUrl(session, `/panel/build/plans?cancelled=1${back}`) };
  } catch (err) {
    return fail(err);
  }
}

/** Moves to a bigger plan now: prorated, charged now, and this month's extra messages added at once. */
export async function upgradeBuildPlan(slug: string): Promise<Result> {
  if (!buildOpen()) return { ok: false, error: 'Coming soon.' };
  try {
    const c = await requirePanel();
    if (!canPay(c.role)) return { ok: false, error: NOT_ALLOWED };
    if (!isStripeConfigured()) return { ok: false, error: OFF };
    if (!(await allowed('buildcheckout', `org:${c.organisation.id}`))) return { ok: false, error: TOO_MANY };
    const payload = await getPayloadClient();
    const service = await buildService(payload, c.organisation.id);
    if (!service?.stripeSubscriptionId || service.status === 'pending_payment') return { ok: false, error: 'You don’t have a Geekie plan yet. Choose one below.' };
    const current = typeof service.plan === 'object' && service.plan ? service.plan : null;
    const plan = await buildPlan(slug);
    if (!plan?.stripeMonthlyPriceId) return { ok: false, error: 'That plan isn’t available.' };
    if (current?.id === plan.id) return { ok: false, error: 'You’re already on this plan.' };
    if (current && plan.monthlyPrice <= current.monthlyPrice) return { ok: false, error: 'Moving to a smaller plan isn’t available online yet. Contact support and we’ll change it for you.' };

    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(service.stripeSubscriptionId);
    const item = sub.items.data[0];
    const updated = await stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, price: plan.stripeMonthlyPriceId }],
      proration_behavior: 'always_invoice',
      // Nothing changes unless the difference is paid now
      payment_behavior: 'error_if_incomplete',
      metadata: { ...sub.metadata, planId: String(plan.id) },
    }, { idempotencyKey: `build-upgrade-${service.id}-${plan.id}-${Math.floor(Date.now() / 15000)}` });
    await syncSubscription(payload, updated);
    await audit(payload, { action: 'build.plan_upgraded', actorType: 'customer', actorId: String(c.customer.id), entity: 'services', entityId: String(service.id), meta: { from: current?.slug ?? null, to: plan.slug } });
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
