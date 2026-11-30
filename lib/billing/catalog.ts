import 'server-only';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import type { Plan as DisplayPlan } from '@/components/interactive';
import { PLAN_SEEDS } from '@/content/plans';
import { formatMoney, toCents } from './stripe';

/** A plan as the website and checkout need it, regardless of where it came from. */
export type CatalogPlan = {
  id?: number;
  slug: string;
  name: string;
  product: 'web' | 'cloud' | 'launchpad';
  blurb: string;
  monthlyPrice: number;
  yearlyPrice?: number | null;
  usageBased?: boolean | null;
  cta: string;
  featured?: boolean | null;
  features: string[];
  stripeMonthlyPriceId?: string | null;
  stripeYearlyPriceId?: string | null;
};

/** Active plans from the CMS, falling back to content/plans.ts if the CMS is empty or unreachable. */
export const getCatalog = cache(async (): Promise<CatalogPlan[]> => {
  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({ collection: 'plans', where: { active: { equals: true } }, sort: 'sortOrder', limit: 100, depth: 0 });
    if (docs.length) {
      return docs.map((p) => ({
        id: p.id, slug: p.slug, name: p.name, product: p.product, blurb: p.blurb, monthlyPrice: p.monthlyPrice, yearlyPrice: p.yearlyPrice,
        usageBased: p.usageBased, cta: p.cta, featured: p.featured, features: (p.features ?? []).map((f) => f.text),
        stripeMonthlyPriceId: p.stripeMonthlyPriceId, stripeYearlyPriceId: p.stripeYearlyPriceId,
      }));
    }
  } catch (err) {
    console.error('[billing] using default plans', err);
  }
  return PLAN_SEEDS;
});

export const plansFor = async (product: CatalogPlan['product']) => (await getCatalog()).filter((p) => p.product === product);

export const checkoutHref = (slug: string, interval: 'month' | 'year') => `/panel/checkout?plan=${encodeURIComponent(slug)}&interval=${interval}`;

/**
 * Plan card data for one billing interval. Yearly shows the per-month equivalent
 * ("$9 /mo, billed yearly"); plans without a yearly price fall back to monthly.
 */
export function toDisplay(plan: CatalogPlan, interval: 'month' | 'year', units?: { month?: string; year?: string }): DisplayPlan {
  const yearly = interval === 'year' && plan.yearlyPrice ? plan.yearlyPrice : null;
  const cents = yearly ? Math.round(toCents(yearly) / 12) : toCents(plan.monthlyPrice);
  const baseUnit = yearly ? units?.year ?? '/mo, billed yearly' : units?.month ?? '/mo';
  return {
    name: plan.name,
    blurb: plan.blurb,
    price: formatMoney(cents),
    unit: plan.usageBased && !baseUnit.includes('usage') ? `${baseUnit} + usage` : baseUnit,
    cta: plan.cta,
    href: checkoutHref(plan.slug, yearly ? 'year' : 'month'),
    featured: !!plan.featured,
    features: plan.features,
  };
}
