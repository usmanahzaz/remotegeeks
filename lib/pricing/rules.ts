/**
 * Pricing maths, shared by the admin (auto prices, margins) and the portal.
 * All amounts are US dollars with cents (e.g. 12.99). No server-only imports here.
 */
export type Rounding = 'none' | 'cents99' | 'whole';
export type PricingRule = { markupPercent: number; minMarkup: number; rounding: Rounding };

export const DEFAULT_RULE: PricingRule = { markupPercent: 30, minMarkup: 2, rounding: 'cents99' };
export const DEFAULT_MIN_MARGIN_PERCENT = 15;

const cents = (n: number) => Math.round(n * 100) / 100;

/** Selling price from a supplier cost: cost + markup (at least the minimum markup), then rounded up. */
export function priceFromCost(cost: number | null | undefined, rule: PricingRule): number | null {
  if (cost == null || !Number.isFinite(cost) || cost < 0) return null;
  const raw = cents(Math.max(cost * (1 + rule.markupPercent / 100), cost + rule.minMarkup));
  if (rule.rounding === 'whole') return Math.ceil(raw);
  if (rule.rounding === 'cents99') return cents(Math.ceil(raw + 0.01) - 0.01); // 12.40 → 12.99, 12.99 → 12.99
  return raw;
}

/** Profit and margin (% of the selling price). Null when either side is missing. */
export function margin(price: number | null | undefined, cost: number | null | undefined) {
  if (price == null || cost == null || price <= 0) return null;
  const profit = cents(price - cost);
  return { profit, percent: Math.round((profit / price) * 1000) / 10 };
}

/** Promotional first-year price, when one is set and today is inside its dates. */
export function activePromo(promo: { price?: number | null; startsAt?: string | null; endsAt?: string | null } | null | undefined, now = new Date()) {
  if (!promo?.price && promo?.price !== 0) return null;
  if (promo.startsAt && new Date(promo.startsAt) > now) return null;
  if (promo.endsAt && new Date(promo.endsAt) < now) return null;
  return promo.price;
}

export const formatUsd = (n: number | null | undefined) =>
  n == null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
