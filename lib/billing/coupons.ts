import type Stripe from 'stripe';
import { CURRENCY, toCents } from './stripe';

/**
 * Discount codes: a coupon saved in the admin becomes a Stripe coupon (the discount) plus a Stripe promotion code
 * (what the customer types). Every checkout already shows Stripe's "Add promotion code" box.
 *
 * Stripe can't change a coupon's discount or a promotion code's code, limits or expiry once created, so changing any of
 * those makes a fresh coupon + code and switches the old code off. Customers who already redeemed keep their discount.
 */
export type CouponInput = {
  id?: number | string | null;
  code: string;
  active?: boolean | null;
  discountType?: 'percent' | 'amount' | null;
  percentOff?: number | null;
  amountOff?: number | null;
  duration?: 'once' | 'repeating' | 'forever' | null;
  durationMonths?: number | null;
  maxRedemptions?: number | null;
  expiresAt?: string | null;
  firstTimeOnly?: boolean | null;
  stripeCouponId?: string | null;
  stripePromotionCodeId?: string | null;
  stripeTerms?: string | null;
};

export type CouponSync = { stripeCouponId: string; stripePromotionCodeId: string; stripeTerms: string };

export const CODE_RE = /^[A-Za-z0-9]{3,40}$/;
const unix = (iso?: string | null) => (iso ? Math.floor(new Date(iso).getTime() / 1000) : undefined);

/** Everything Stripe can't edit later. A change here means a new coupon + code. */
export function couponTerms(c: CouponInput, productIds: string[]) {
  const amount = c.discountType === 'amount';
  return JSON.stringify({
    code: c.code.toLowerCase(),
    off: amount ? { amount: toCents(c.amountOff ?? 0), currency: CURRENCY } : { percent: c.percentOff ?? 0 },
    duration: c.duration ?? 'once',
    months: c.duration === 'repeating' ? (c.durationMonths ?? 1) : null,
    products: [...productIds].sort(),
    max: c.maxRedemptions ?? null,
    expires: unix(c.expiresAt) ?? null,
    firstTime: !!c.firstTimeOnly,
  });
}

/** Human check before anything is sent to Stripe. Returns an error message, or null when the coupon is usable. */
export function couponProblem(c: CouponInput, now = Date.now()): string | null {
  if (!CODE_RE.test(c.code ?? '')) return 'The code must be 3–40 letters and numbers, with no spaces.';
  if (c.discountType === 'amount') {
    if (!(Number(c.amountOff) > 0)) return 'Enter the amount off in US dollars.';
  } else if (!(Number(c.percentOff) > 0 && Number(c.percentOff) <= 100)) return 'Enter a percentage between 1 and 100.';
  if (c.duration === 'repeating' && !(Number(c.durationMonths) >= 1)) return 'Enter how many months the discount lasts.';
  if (c.maxRedemptions != null && !(Number(c.maxRedemptions) >= 1)) return 'Max uses must be at least 1 (or empty for no limit).';
  const exp = unix(c.expiresAt);
  if (exp && exp * 1000 <= now) return 'The expiry date is in the past.';
  return null;
}

/** Make Stripe match the coupon. Throws with Stripe's message if Stripe refuses (the admin shows it and nothing is saved). */
export async function syncCoupon(stripe: Stripe, c: CouponInput, productIds: string[]): Promise<CouponSync> {
  const terms = couponTerms(c, productIds);
  const active = c.active !== false;

  // Same terms: only the on/off switch can differ
  if (c.stripeCouponId && c.stripePromotionCodeId && c.stripeTerms === terms) {
    const promo = await stripe.promotionCodes.retrieve(c.stripePromotionCodeId);
    if (promo.active !== active) await stripe.promotionCodes.update(promo.id, { active });
    return { stripeCouponId: c.stripeCouponId, stripePromotionCodeId: promo.id, stripeTerms: terms };
  }

  // A code can only be active once in Stripe. Codes are unique in the admin, so an active code we made is an older
  // version of this coupon (switched off below); anyone else's is a clash.
  const stale = new Set<string>(c.stripePromotionCodeId ? [c.stripePromotionCodeId] : []);
  const wasOn: string[] = []; // switched back on if Stripe refuses the new code
  const same = await stripe.promotionCodes.list({ code: c.code, active: true, limit: 10 });
  for (const p of same.data) {
    const ours = p.id === c.stripePromotionCodeId || p.metadata?.managedBy === 'remotegeeks';
    if (!ours) {
      if (active) throw new Error(`The code ${c.code.toUpperCase()} is already in use in Stripe. Choose another code.`);
      continue;
    }
    stale.add(p.id);
    wasOn.push(p.id);
  }

  const amount = c.discountType === 'amount';
  const coupon = await stripe.coupons.create({
    name: c.code.toUpperCase().slice(0, 40),
    ...(amount ? { amount_off: toCents(c.amountOff ?? 0), currency: CURRENCY } : { percent_off: c.percentOff ?? 0 }),
    duration: c.duration ?? 'once',
    ...(c.duration === 'repeating' ? { duration_in_months: c.durationMonths ?? 1 } : {}),
    ...(productIds.length ? { applies_to: { products: productIds } } : {}),
    metadata: { managedBy: 'remotegeeks', ...(c.id != null ? { couponId: String(c.id) } : {}) },
  });

  for (const id of stale) await stripe.promotionCodes.update(id, { active: false }).catch(() => undefined);

  try {
    const exp = unix(c.expiresAt);
    const promo = await stripe.promotionCodes.create({
      promotion: { type: 'coupon', coupon: coupon.id },
      code: c.code,
      active,
      ...(c.maxRedemptions ? { max_redemptions: c.maxRedemptions } : {}),
      ...(exp ? { expires_at: exp } : {}),
      ...(c.firstTimeOnly ? { restrictions: { first_time_transaction: true } } : {}),
      metadata: { managedBy: 'remotegeeks', ...(c.id != null ? { couponId: String(c.id) } : {}) },
    });
    return { stripeCouponId: coupon.id, stripePromotionCodeId: promo.id, stripeTerms: terms };
  } catch (err) {
    // Leave things as they were: the old code back on, the unused coupon gone
    for (const id of wasOn) await stripe.promotionCodes.update(id, { active: true }).catch(() => undefined);
    await stripe.coupons.del(coupon.id).catch(() => undefined);
    throw err;
  }
}

/** Switch a code off in Stripe (coupon deleted in the admin). Existing discounts are unaffected. */
export async function retireCoupon(stripe: Stripe, promotionCodeId?: string | null) {
  if (promotionCodeId) await stripe.promotionCodes.update(promotionCodeId, { active: false }).catch(() => undefined);
}
