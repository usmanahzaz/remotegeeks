import type { Payload, PayloadRequest } from 'payload';
import type Stripe from 'stripe';
import type { Plan } from '@/cms/payload-types';
import { CURRENCY, automaticTax, getStripe, isStripeConfigured, toCents } from './stripe';

/**
 * Make Stripe match a plan: one Product per plan, one recurring Price per interval.
 * Stripe prices can't change amount, so a new price is created and the old one archived
 * (existing subscribers keep their old price until they change plan).
 */
/**
 * `req` must be passed when called from a hook: the plan row is locked by the save's transaction, so writing it back on
 * another connection would wait for that transaction forever (every admin Save of a plan used to hang).
 */
export async function syncPlanToStripe(payload: Payload, plan: Plan, req?: PayloadRequest) {
  if (!isStripeConfigured()) return;
  const stripe = getStripe();
  try {
    const productData = {
      name: `${plan.product === 'web' ? 'Web Hosting' : plan.product === 'launchpad' ? 'Launchpad' : plan.product === 'build' ? 'RemoteGeeks Build' : 'Cloud Hosting'} — ${plan.name}`,
      description: plan.blurb,
      active: plan.active !== false,
      metadata: { planId: String(plan.id), planSlug: plan.slug, product: plan.product },
      ...(automaticTax() ? { tax_code: 'txcd_10000000' } : {}), // general electronically supplied services
    };
    const product = plan.stripeProductId
      ? await stripe.products.update(plan.stripeProductId, productData)
      : await stripe.products.create(productData);

    const monthly = await ensurePrice(stripe, product.id, plan.stripeMonthlyPriceId, plan.monthlyPrice, 'month', plan);
    const yearly =
      typeof plan.yearlyPrice === 'number' && plan.yearlyPrice > 0
        ? await ensurePrice(stripe, product.id, plan.stripeYearlyPriceId, plan.yearlyPrice, 'year', plan)
        : await archivePrice(stripe, plan.stripeYearlyPriceId);
    const overage = plan.product === 'launchpad' ? await (await import('@/lib/launchpad/stripe-meters')).syncOveragePrices(stripe, payload, plan) : undefined;

    await payload.update({
      collection: 'plans',
      id: plan.id,
      req,
      context: { skipStripeSync: true, skipAudit: true },
      overrideAccess: true,
      data: {
        stripeProductId: product.id,
        stripeMonthlyPriceId: monthly,
        stripeYearlyPriceId: yearly,
        ...(overage !== undefined ? { launchpad: { ...plan.launchpad, stripeOveragePrices: overage } } : {}),
        stripeSyncedAt: new Date().toISOString(),
        stripeSyncError: null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    payload.logger.error({ err, plan: plan.slug }, 'Stripe sync failed');
    await payload.update({ collection: 'plans', id: plan.id, req, context: { skipStripeSync: true, skipAudit: true }, overrideAccess: true, data: { stripeSyncError: message.slice(0, 300) } });
  }
}

async function ensurePrice(stripe: Stripe, productId: string, currentId: string | null | undefined, dollars: number, interval: 'month' | 'year', plan: Plan) {
  const amount = toCents(dollars);
  if (currentId) {
    const current = await stripe.prices.retrieve(currentId);
    if (current.active && current.unit_amount === amount && current.currency === CURRENCY && current.product === productId) return currentId;
    await stripe.prices.update(currentId, { active: false });
  }
  const price = await stripe.prices.create({
    product: productId,
    currency: CURRENCY,
    unit_amount: amount,
    recurring: { interval },
    tax_behavior: 'exclusive',
    lookup_key: `${plan.slug}-${interval}`,
    transfer_lookup_key: true,
    metadata: { planId: String(plan.id), interval },
  });
  return price.id;
}

async function archivePrice(stripe: Stripe, id: string | null | undefined) {
  if (id) await stripe.prices.update(id, { active: false }).catch(() => {});
  return null;
}

export type PortalScope = 'general' | 'web' | 'cloud';

/**
 * Customer Billing Portal setups, managed from code:
 *   general → payment methods, invoices, billing details, cancel at period end
 *   web / cloud → the same, plus switching between plans *of that product only*
 * Re-run after changing plans (`npm run stripe:sync`).
 */
export async function syncBillingPortal(payload: Payload): Promise<Record<PortalScope, string>> {
  const stripe = getStripe();
  const { docs } = await payload.find({ collection: 'plans', where: { active: { equals: true } }, limit: 100, overrideAccess: true });
  const productsFor = (product: 'web' | 'cloud') =>
    docs
      .filter((p) => p.product === product && p.stripeProductId && p.stripeMonthlyPriceId)
      .map((p) => ({ product: p.stripeProductId!, prices: [p.stripeMonthlyPriceId!, ...(p.stripeYearlyPriceId ? [p.stripeYearlyPriceId] : [])] }));

  const base = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
  const make = (scope: PortalScope): Stripe.BillingPortal.ConfigurationCreateParams => {
    const products = scope === 'general' ? [] : productsFor(scope);
    return {
      business_profile: { headline: 'RemoteGeeks billing' },
      default_return_url: `${base}/panel/billing`,
      features: {
        customer_update: { enabled: true, allowed_updates: ['email', 'address', 'tax_id', 'name'] },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: 'at_period_end',
          cancellation_reason: { enabled: true, options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'other'] },
        },
        subscription_update: products.length
          ? { enabled: true, default_allowed_updates: ['price'], proration_behavior: 'create_prorations', products }
          : { enabled: false },
      },
      metadata: { managedBy: 'remotegeeks', scope },
    };
  };

  const existing = await stripe.billingPortal.configurations.list({ limit: 50, active: true });
  const ids = {} as Record<PortalScope, string>;
  for (const scope of ['general', 'web', 'cloud'] as const) {
    const ours = existing.data.find((c) => c.metadata?.managedBy === 'remotegeeks' && c.metadata?.scope === scope);
    const params = make(scope);
    const result = ours ? await stripe.billingPortal.configurations.update(ours.id, params) : await stripe.billingPortal.configurations.create(params);
    ids[scope] = result.id;
  }
  return ids;
}

/** Find our portal configuration for a scope (created by syncBillingPortal). */
export async function portalConfigurationId(scope: PortalScope) {
  const stripe = getStripe();
  const list = await stripe.billingPortal.configurations.list({ limit: 50, active: true });
  return list.data.find((c) => c.metadata?.managedBy === 'remotegeeks' && c.metadata?.scope === scope)?.id;
}
