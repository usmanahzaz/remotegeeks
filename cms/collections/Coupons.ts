import type { CollectionConfig } from 'payload';
import { APIError } from 'payload';
import { staff } from '../access';
import { auditHooks } from '../audit';
import { CODE_RE, couponProblem, type CouponInput } from '@/lib/billing/coupons';

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/**
 * Discount codes customers type at checkout ("Add promotion code" on the Stripe payment page).
 * Saving a coupon creates or updates it in Stripe first; if Stripe refuses, nothing is saved and the reason is shown.
 */
export const Coupons: CollectionConfig = {
  slug: 'coupons',
  admin: {
    group: 'Billing',
    useAsTitle: 'code',
    defaultColumns: ['code', 'percentOff', 'amountOff', 'duration', 'active', 'expiresAt'],
    description: 'Discount codes. Customers enter them on the payment page under “Add promotion code”.',
  },
  access: { read: staff('admin', 'billing'), create: staff('admin', 'billing'), update: staff('admin', 'billing'), delete: staff('admin', 'billing') },
  hooks: {
    ...auditHooks('coupons'),
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const c = { ...(originalDoc ?? {}), ...data } as CouponInput & { plans?: unknown[] };
        c.code = String(c.code ?? '').trim();
        data.code = c.code;
        const problem = couponProblem(c);
        if (problem) throw new APIError(problem, 400, undefined, true);
        const similar = await req.payload.find({ collection: 'coupons', where: { code: { like: c.code } }, limit: 50, depth: 0, overrideAccess: true, req });
        if (similar.docs.some((d) => d.id !== originalDoc?.id && d.code.toLowerCase() === c.code.toLowerCase())) {
          throw new APIError(`There’s already a coupon with the code ${c.code.toUpperCase()} (codes aren’t case-sensitive).`, 400, undefined, true);
        }

        const { isStripeConfigured, getStripe } = await import('@/lib/billing/stripe');
        if (!isStripeConfigured()) {
          data.stripeSyncError = 'Stripe isn’t connected in this environment, so this code won’t work at checkout here.';
          return data;
        }
        const planIds = (c.plans ?? []).map(idOf).filter(Boolean);
        const plans = planIds.length
          ? (await req.payload.find({ collection: 'plans', where: { id: { in: planIds } }, limit: 100, depth: 0, overrideAccess: true, req })).docs
          : [];
        const missing = plans.filter((p) => !p.stripeProductId).map((p) => p.name);
        if (missing.length) throw new APIError(`These plans aren’t in Stripe yet: ${missing.join(', ')}. Save them first.`, 400, undefined, true);

        const { syncCoupon } = await import('@/lib/billing/coupons');
        try {
          const synced = await syncCoupon(getStripe(), c, plans.map((p) => p.stripeProductId!));
          Object.assign(data, synced, { stripeSyncedAt: new Date().toISOString(), stripeSyncError: null });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          req.payload.logger.error({ err, code: c.code }, 'coupon sync failed');
          throw new APIError(`Stripe: ${message}`, 400, undefined, true);
        }
        return data;
      },
    ],
    afterRead: [
      // How many times the code was used, straight from Stripe (single coupon view only, to keep lists fast)
      async ({ doc, findMany, req }) => {
        if (findMany || !doc?.stripePromotionCodeId || req.user?.collection !== 'users') return doc;
        try {
          const { getStripe, isStripeConfigured } = await import('@/lib/billing/stripe');
          if (!isStripeConfigured()) return doc;
          const promo = await getStripe().promotionCodes.retrieve(doc.stripePromotionCodeId);
          doc.timesRedeemed = promo.times_redeemed;
        } catch { /* Stripe unreachable: show the saved count */ }
        return doc;
      },
    ],
    afterDelete: [
      ...auditHooks('coupons').afterDelete,
      async ({ doc, req }) => {
        const { getStripe, isStripeConfigured } = await import('@/lib/billing/stripe');
        if (!isStripeConfigured()) return;
        const { retireCoupon } = await import('@/lib/billing/coupons');
        await retireCoupon(getStripe(), doc?.stripePromotionCodeId).catch((err) => req.payload.logger.error({ err }, 'coupon retire failed'));
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'code',
          type: 'text',
          required: true,
          unique: true,
          index: true,
          validate: (v: unknown) => (CODE_RE.test(String(v ?? '').trim()) ? true : 'Use 3–40 letters and numbers, no spaces'),
          admin: { description: 'What customers type at checkout. Not case-sensitive.' },
        },
        { name: 'active', type: 'checkbox', defaultValue: true, admin: { description: 'Untick to stop new customers using it. Anyone already discounted keeps their discount.' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'discountType', type: 'select', required: true, defaultValue: 'percent', label: 'Discount', options: [{ label: 'Percentage off', value: 'percent' }, { label: 'Fixed amount off (USD)', value: 'amount' }] },
        { name: 'percentOff', type: 'number', min: 1, max: 100, label: 'Percent off', admin: { step: 1, condition: (d) => d?.discountType !== 'amount' } },
        { name: 'amountOff', type: 'number', min: 0.01, label: 'Amount off (USD)', admin: { step: 0.01, condition: (d) => d?.discountType === 'amount' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'duration', type: 'select', required: true, defaultValue: 'once', label: 'For how long', options: [{ label: 'First payment only', value: 'once' }, { label: 'A number of months', value: 'repeating' }, { label: 'Every payment (forever)', value: 'forever' }] },
        { name: 'durationMonths', type: 'number', min: 1, max: 36, label: 'Months', admin: { condition: (d) => d?.duration === 'repeating' } },
      ],
    },
    { name: 'plans', type: 'relationship', relationTo: 'plans', hasMany: true, label: 'Only for these plans', admin: { description: 'Leave empty to allow it on every plan.' } },
    {
      type: 'row',
      fields: [
        { name: 'maxRedemptions', type: 'number', min: 1, label: 'Max uses', admin: { description: 'Leave empty for no limit' } },
        { name: 'expiresAt', type: 'date', label: 'Expires', admin: { description: 'Leave empty to never expire', date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'firstTimeOnly', type: 'checkbox', label: 'New customers only', admin: { description: 'Only customers who have never paid us before' } },
      ],
    },
    { name: 'note', type: 'textarea', admin: { description: 'Internal: who it’s for, why it exists' } },
    {
      type: 'collapsible',
      label: 'Stripe',
      admin: { position: 'sidebar', initCollapsed: false },
      fields: [
        { name: 'timesRedeemed', type: 'number', virtual: true, label: 'Times used', admin: { readOnly: true } },
        { name: 'stripeCouponId', type: 'text', admin: { readOnly: true } },
        { name: 'stripePromotionCodeId', type: 'text', admin: { readOnly: true } },
        { name: 'stripeTerms', type: 'text', admin: { hidden: true } },
        { name: 'stripeSyncedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'stripeSyncError', type: 'text', admin: { readOnly: true } },
      ],
    },
  ],
};
