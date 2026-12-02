import { test } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { couponProblem, couponTerms, syncCoupon, type CouponInput } from '../../lib/billing/coupons';

/* A fake Stripe that keeps coupons and promotion codes in memory and records every call. */
function fakeStripe(seed: { promos?: Array<{ id: string; code: string; active: boolean; metadata?: Record<string, string> }>; failPromoCreate?: string } = {}) {
  const calls: string[] = [];
  const coupons = new Map<string, Record<string, unknown>>();
  const promos = new Map((seed.promos ?? []).map((p) => [p.id, { ...p, metadata: p.metadata ?? {}, times_redeemed: 0 }]));
  let n = 0;
  const stripe = {
    coupons: {
      create: async (p: Record<string, unknown>) => { const id = `co_${++n}`; coupons.set(id, p); calls.push(`coupons.create ${JSON.stringify(p)}`); return { id, ...p }; },
      del: async (id: string) => { coupons.delete(id); calls.push(`coupons.del ${id}`); return { id, deleted: true }; },
    },
    promotionCodes: {
      list: async (p: { code: string; active?: boolean }) => {
        calls.push(`promos.list ${p.code}`);
        return { data: [...promos.values()].filter((x) => x.code.toLowerCase() === p.code.toLowerCase() && (p.active === undefined || x.active === p.active)) };
      },
      retrieve: async (id: string) => { calls.push(`promos.retrieve ${id}`); return promos.get(id)!; },
      update: async (id: string, p: { active?: boolean }) => { calls.push(`promos.update ${id} ${JSON.stringify(p)}`); Object.assign(promos.get(id)!, p); return promos.get(id); },
      create: async (p: { code: string; active: boolean; metadata: Record<string, string> } & Record<string, unknown>) => {
        calls.push(`promos.create ${JSON.stringify(p)}`);
        if (seed.failPromoCreate) throw new Error(seed.failPromoCreate);
        const id = `promo_${++n}`;
        promos.set(id, { id, code: p.code, active: p.active, metadata: p.metadata, times_redeemed: 0 });
        return promos.get(id);
      },
    },
  };
  return { stripe: stripe as unknown as Stripe, calls, coupons, promos };
}

const base: CouponInput = { id: 7, code: 'welcomebeena10', active: true, discountType: 'percent', percentOff: 90, duration: 'once' };

test('new coupon: 90% off the first payment, one Stripe coupon and one promotion code', async () => {
  const f = fakeStripe();
  const r = await syncCoupon(f.stripe, base, []);
  const coupon = f.coupons.get(r.stripeCouponId)!;
  assert.equal(coupon.percent_off, 90);
  assert.equal(coupon.duration, 'once');
  assert.equal(coupon.applies_to, undefined, 'no plan limit means every plan');
  const promo = f.promos.get(r.stripePromotionCodeId)!;
  assert.equal(promo.code, 'welcomebeena10');
  assert.equal(promo.active, true);
  assert.equal(promo.metadata.managedBy, 'remotegeeks');
  assert.equal(r.stripeTerms, couponTerms(base, []));
});

test('fixed amount, months, plan limit, uses, expiry and new-customers-only all reach Stripe', async () => {
  const f = fakeStripe();
  const expiresAt = new Date(Date.now() + 86400_000).toISOString();
  const c: CouponInput = { ...base, discountType: 'amount', amountOff: 4.5, duration: 'repeating', durationMonths: 3, maxRedemptions: 10, expiresAt, firstTimeOnly: true };
  const r = await syncCoupon(f.stripe, c, ['prod_b', 'prod_a']);
  const coupon = f.coupons.get(r.stripeCouponId)!;
  assert.equal(coupon.amount_off, 450);
  assert.equal(coupon.currency, 'usd');
  assert.equal(coupon.duration_in_months, 3);
  assert.deepEqual(coupon.applies_to, { products: ['prod_b', 'prod_a'] });
  const create = f.calls.find((x) => x.startsWith('promos.create'))!;
  assert.match(create, /"max_redemptions":10/);
  assert.match(create, new RegExp(`"expires_at":${Math.floor(new Date(expiresAt).getTime() / 1000)}`));
  assert.match(create, /"first_time_transaction":true/);
});

test('saving again with the same terms only flips the on/off switch, nothing new is created', async () => {
  const f = fakeStripe();
  const first = await syncCoupon(f.stripe, base, []);
  f.calls.length = 0;
  const again = await syncCoupon(f.stripe, { ...base, ...first }, []);
  assert.deepEqual(again, first);
  assert.ok(!f.calls.some((x) => x.includes('create')), f.calls.join('\n'));
  await syncCoupon(f.stripe, { ...base, ...first, active: false }, []);
  assert.equal(f.promos.get(first.stripePromotionCodeId)!.active, false);
  assert.ok(!f.calls.some((x) => x.includes('create')));
});

test('changing the discount makes a new coupon + code and switches the old code off', async () => {
  const f = fakeStripe();
  const first = await syncCoupon(f.stripe, base, []);
  const second = await syncCoupon(f.stripe, { ...base, ...first, percentOff: 50 }, []);
  assert.notEqual(second.stripeCouponId, first.stripeCouponId);
  assert.notEqual(second.stripePromotionCodeId, first.stripePromotionCodeId);
  assert.equal(f.promos.get(first.stripePromotionCodeId)!.active, false);
  assert.equal(f.promos.get(second.stripePromotionCodeId)!.active, true);
  assert.equal(f.coupons.get(second.stripeCouponId)!.percent_off, 50);
});

test('a code someone made by hand in Stripe is a clash: nothing is created', async () => {
  const f = fakeStripe({ promos: [{ id: 'promo_manual', code: 'WELCOMEBEENA10', active: true }] });
  await assert.rejects(syncCoupon(f.stripe, base, []), /already in use in Stripe/);
  assert.equal(f.coupons.size, 0);
  assert.equal(f.promos.get('promo_manual')!.active, true);
});

test('a leftover code of ours with the same text is switched off and replaced', async () => {
  const f = fakeStripe({ promos: [{ id: 'promo_old', code: 'welcomebeena10', active: true, metadata: { managedBy: 'remotegeeks' } }] });
  const r = await syncCoupon(f.stripe, base, []);
  assert.equal(f.promos.get('promo_old')!.active, false);
  assert.equal(f.promos.get(r.stripePromotionCodeId)!.active, true);
});

test('if Stripe refuses the new code, the old code is switched back on and the new coupon removed', async () => {
  const ok = fakeStripe();
  const first = await syncCoupon(ok.stripe, base, []);
  const f = fakeStripe({ promos: [{ id: first.stripePromotionCodeId, code: 'welcomebeena10', active: true, metadata: { managedBy: 'remotegeeks' } }], failPromoCreate: 'boom' });
  await assert.rejects(syncCoupon(f.stripe, { ...base, ...first, percentOff: 20 }, []), /boom/);
  assert.equal(f.promos.get(first.stripePromotionCodeId)!.active, true);
  assert.equal(f.coupons.size, 0);
});

test('admin checks catch bad input before Stripe is called', () => {
  assert.equal(couponProblem(base), null);
  assert.match(couponProblem({ ...base, code: 'has space' })!, /letters and numbers/);
  assert.match(couponProblem({ ...base, code: 'ab' })!, /3–40/);
  assert.match(couponProblem({ ...base, percentOff: 0 })!, /between 1 and 100/);
  assert.match(couponProblem({ ...base, percentOff: 120 })!, /between 1 and 100/);
  assert.match(couponProblem({ ...base, discountType: 'amount', amountOff: null })!, /amount off/);
  assert.match(couponProblem({ ...base, duration: 'repeating', durationMonths: null })!, /how many months/);
  assert.match(couponProblem({ ...base, expiresAt: new Date(Date.now() - 1000).toISOString() })!, /in the past/);
});
