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
    const { docs } = await payload.find({ collection: 'plans', where: { and: [{ active: { equals: true } }, { product: { not_equals: 'build' } }] }, sort: 'sortOrder', limit: 100, depth: 0 });
    if (docs.length) {
      return docs.flatMap((p) => (p.product === 'build' ? [] : [{ ...p, product: p.product }])).map((p) => ({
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

/** Contact form opened on the right topic with the plan named in the message. */
export const contactHref = (plan: Pick<CatalogPlan, 'slug' | 'product'>) => `/contact?topic=${plan.product === 'cloud' ? 'cloud' : 'sales'}&plan=${encodeURIComponent(plan.slug)}`;

export const checkoutHref = (slug: string, interval: 'month' | 'year') => `/panel/checkout?plan=${encodeURIComponent(slug)}&interval=${interval}`;

/**
 * Plan card data for one billing interval. Yearly shows the per-month equivalent
 * ("$9 /mo, billed yearly"); plans without a yearly price fall back to monthly.
 */
export function toDisplay(plan: CatalogPlan, interval: 'month' | 'year', units?: { month?: string; year?: string }): DisplayPlan {
  const yearly = interval === 'year' && plan.yearlyPrice ? plan.yearlyPrice : null;
  const cents = yearly ? Math.round(toCents(yearly) / 12) : toCents(plan.monthlyPrice);
  // Web and Cloud Hosting can be ordered online only once the plan has a price in Stripe (saving the plan in the admin
  // with Stripe connected creates it). Until then the button leads to the contact form, with the plan already filled
  // in, not to a checkout that can only say "not ready". Launchpad plans have their own buying page.
  const askUs = plan.product !== 'launchpad' && !(yearly ? plan.stripeYearlyPriceId : plan.stripeMonthlyPriceId);
  const baseUnit = yearly ? units?.year ?? '/mo, billed yearly' : units?.month ?? '/mo';
  return {
    name: plan.name,
    blurb: plan.blurb,
    price: formatMoney(cents),
    unit: plan.usageBased && !baseUnit.includes('usage') ? `${baseUnit} + usage` : baseUnit,
    cta: askUs ? 'Contact us' : plan.cta,
    // Launchpad plans are bought on their own page in the portal (plan picker, then payment)
    href: askUs ? contactHref(plan) : plan.product === 'launchpad' ? `/panel/launchpad/plans?plan=${encodeURIComponent(plan.slug)}&interval=${yearly ? 'year' : 'month'}` : checkoutHref(plan.slug, yearly ? 'year' : 'month'),
    featured: !!plan.featured,
    features: plan.features,
  };
}
