import type { Payload } from 'payload';
import type Stripe from 'stripe';
import type { Plan } from '@/cms/payload-types';
import { CURRENCY, automaticTax } from '@/lib/billing/stripe';

/**
 * Usage-based billing for Launchpad overage, with Stripe Billing Meters.
 * Three meters (bandwidth GB, build minutes, assistant requests) are created once and shared by all
 * plans; each plan that allows overage gets a monthly metered price per meter, each on its own Stripe product
 * ("Launchpad — extra bandwidth", per GB, "only above the 50 GB included") so checkout and invoices say what the
 * line is, not the plan's name four times. Usage is sent as meter events by lib/launchpad/metering.ts, only for the
 * part above the plan's allowance.
 * Overage applies to monthly billing (Stripe bills every item in a subscription on the same interval).
 */

export const METERS = {
  bandwidth: { event: 'launchpad_bandwidth_gb', name: 'Launchpad bandwidth (GB)', field: 'overageBandwidthPerGb', allowance: 'bandwidthGb', title: 'extra bandwidth', unit: 'GB', units: 'GB' },
  buildMinutes: { event: 'launchpad_build_minutes', name: 'Launchpad build minutes', field: 'overageBuildMinute', allowance: 'buildMinutes', title: 'extra build minutes', unit: 'minute', units: 'build minutes' },
  aiRequests: { event: 'launchpad_ai_requests', name: 'Launchpad assistant requests', field: 'overageAiRequest', allowance: 'aiRequestsPerMonth', title: 'extra AI assistant requests', unit: 'request', units: 'AI assistant requests' },
} as const;
export type MeterKey = keyof typeof METERS;
export type MeterIds = Partial<Record<MeterKey, string>>;
export type OveragePrices = Partial<Record<MeterKey, { priceId: string; usd: number; productId?: string }>>;

/** The Stripe product a usage charge is shown as, e.g. "Launchpad — extra bandwidth · Only if you use more than the 50 GB included in Starter each month · per GB". */
export function overageProduct(plan: Plan, key: MeterKey) {
  const m = METERS[key];
  const included = Number(plan.launchpad?.[m.allowance] ?? 0);
  return {
    name: `Launchpad — ${m.title}`,
    description: `Only if you use more than the ${included.toLocaleString('en-US')} ${m.units} included in ${plan.name} each month.`,
    unit_label: m.unit,
    active: true,
    metadata: { planId: String(plan.id), planSlug: plan.slug, overage: key, managedBy: 'remotegeeks' },
    ...(automaticTax() ? { tax_code: 'txcd_10000000' } : {}),
  };
}

export async function ensureMeters(stripe: Stripe, payload: Payload): Promise<MeterIds> {
  const settings = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true });
  const stored = (settings.stripeMeters ?? {}) as MeterIds;
  const ids: MeterIds = { ...stored };
  let existing: Stripe.Billing.Meter[] | null = null;
  for (const [key, m] of Object.entries(METERS) as [MeterKey, (typeof METERS)[MeterKey]][]) {
    if (ids[key]) continue;
    existing ??= (await stripe.billing.meters.list({ limit: 100, status: 'active' })).data;
    const found = existing.find((x) => x.event_name === m.event);
    ids[key] = found?.id ?? (await stripe.billing.meters.create({
      display_name: m.name,
      event_name: m.event,
      default_aggregation: { formula: 'sum' },
      customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
      value_settings: { event_payload_key: 'value' },
    })).id;
  }
  if (JSON.stringify(ids) !== JSON.stringify(stored)) {
    await payload.updateGlobal({ slug: 'launchpad-settings', overrideAccess: true, data: { stripeMeters: ids } });
  }
  return ids;
}

/**
 * Creates or replaces the plan's metered overage prices, each on its own product (Stripe prices are immutable, so a new
 * amount or a move to another product makes a new price; the old one is archived and existing subscribers keep it).
 */
export async function syncOveragePrices(stripe: Stripe, payload: Payload, plan: Plan): Promise<OveragePrices> {
  const lp = plan.launchpad;
  const current = (lp?.stripeOveragePrices ?? {}) as OveragePrices;
  const next: OveragePrices = {};
  const meters = lp?.allowOverage ? await ensureMeters(stripe, payload) : {};
  for (const [key, m] of Object.entries(METERS) as [MeterKey, (typeof METERS)[MeterKey]][]) {
    const usd = lp?.allowOverage ? Number(lp?.[m.field] ?? 0) : 0;
    const have = current[key];
    if (usd > 0 && meters[key]) {
      const data = overageProduct(plan, key);
      const productId = have?.productId ? (await stripe.products.update(have.productId, data)).id : (await stripe.products.create(data)).id;
      if (have && have.usd === usd && have.productId === productId) { next[key] = have; continue; }
      if (have) await stripe.prices.update(have.priceId, { active: false }).catch(() => undefined);
      const price = await stripe.prices.create({
        product: productId,
        currency: CURRENCY,
        unit_amount_decimal: String(Math.round(usd * 100 * 10_000) / 10_000), // cents, fractions allowed
        recurring: { interval: 'month', usage_type: 'metered', meter: meters[key] },
        tax_behavior: 'exclusive',
        nickname: `${plan.name} — ${m.name} overage`,
        metadata: { planId: String(plan.id), overage: key },
      });
      next[key] = { priceId: price.id, usd, productId };
    } else if (have) {
      await stripe.prices.update(have.priceId, { active: false }).catch(() => undefined);
      if (have.productId) await stripe.products.update(have.productId, { active: false }).catch(() => undefined);
    }
  }
  return next;
}

/** Subscription line items for a Launchpad plan: the base price plus metered overage prices (monthly only). */
export function launchpadLineItems(plan: Plan, interval: 'month' | 'year'): { price: string; quantity?: number }[] {
  const base = interval === 'year' ? plan.stripeYearlyPriceId : plan.stripeMonthlyPriceId;
  if (!base) return [];
  const items: { price: string; quantity?: number }[] = [{ price: base, quantity: 1 }];
  if (interval === 'month' && plan.launchpad?.allowOverage) {
    for (const p of Object.values((plan.launchpad.stripeOveragePrices ?? {}) as OveragePrices)) if (p?.priceId) items.push({ price: p.priceId });
  }
  return items;
}
