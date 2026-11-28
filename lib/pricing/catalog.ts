import 'server-only';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import { activePromo } from './rules';
import { TIER_INFO, type Tier } from '../email/titan-plans';

/**
 * Customer-facing prices. Read on the server only (costs never leave it): the portal and checkout
 * take every price from here, i.e. from the admin's Pricing section.
 */
export type DomainPrice = { extension: string; register: number; renew: number; transfer: number | null; promo: number | null; popular: boolean; minYears: number; maxYears: number };
export type EmailPlanPrice = { slug: string; name: string; tier: Tier | null; blurb: string | null; featured: boolean; storageGb: number | null; minMailboxes: number; monthly: number; yearly: number | null; features: string[] };

export const getDomainPrices = cache(async (): Promise<DomainPrice[]> => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({ collection: 'tlds', where: { enabled: { equals: true } }, sort: 'sortOrder', limit: 1000, depth: 0, overrideAccess: true });
  return docs
    .filter((d) => d.priceRegister != null && d.priceRenew != null)
    .map((d) => ({
      extension: d.extension,
      register: d.priceRegister!,
      renew: d.priceRenew!,
      transfer: d.priceTransfer ?? null,
      promo: activePromo(d.promo),
      popular: !!d.popular,
      minYears: d.minYears ?? 1,
      maxYears: d.maxYears ?? 10,
    }));
});

export const getEmailPlanPrices = cache(async (): Promise<EmailPlanPrice[]> => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({ collection: 'email-plans', where: { enabled: { equals: true } }, sort: ['sortOrder', 'priceMonthly'], limit: 50, depth: 0, overrideAccess: true });
  return docs
    .filter((d) => d.priceMonthly != null)
    .map((d) => {
      // Details come from the tier unless staff wrote their own
      const info = d.tier ? TIER_INFO[d.tier] : null;
      const own = (d.features ?? []).map((f) => f.text);
      return {
        slug: d.slug,
        name: d.name,
        tier: d.tier ?? null,
        blurb: d.blurb || info?.tagline || null,
        featured: !!d.featured,
        storageGb: d.storageGb ?? info?.storageGb ?? null,
        minMailboxes: d.minMailboxes ?? 1,
        monthly: d.priceMonthly!,
        yearly: d.priceYearly ?? null,
        features: own.length ? own : (info?.highlights ?? []),
      };
    });
});
