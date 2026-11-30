import 'server-only';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import { activePromo } from './rules';
import { TIER_INFO, type Tier } from '../email/titan-plans';
import { GW_TIER_INFO, type GwTier } from '../workspace/plans';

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

/** Premium Email (Titan) plans on sale. */
export const getEmailPlanPrices = cache(async (): Promise<EmailPlanPrice[]> => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({ collection: 'email-plans', where: { and: [{ enabled: { equals: true } }, { or: [{ family: { equals: 'titan' } }, { family: { exists: false } }] }] }, sort: ['sortOrder', 'priceMonthly'], limit: 50, depth: 0, overrideAccess: true });
  return docs
    .filter((d) => d.priceMonthly != null)
    .map((d) => {
      // Details come from the tier unless staff wrote their own
      const tier = d.tier && d.tier in TIER_INFO ? (d.tier as Tier) : null;
      const info = tier ? TIER_INFO[tier] : null;
      const own = (d.features ?? []).map((f) => f.text);
      return {
        slug: d.slug,
        name: d.name,
        tier,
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

export type WorkspacePlanPrice = Omit<EmailPlanPrice, 'tier'> & {
  id: number; tier: GwTier | null; storage: string | null; meet: string | null;
  /** Introductory offer on monthly billing: % off for the first N months, then the regular monthly price. */
  intro: { percent: number; months: number } | null;
  /** "Let's talk" — shown on the page, not sold in checkout. */
  contactSales: boolean;
};

/** First-period monthly price per user when an intro offer applies. */
export const introMonthly = (p: { monthly: number; intro: { percent: number } | null }) => (p.intro ? Math.round(p.monthly * (1 - p.intro.percent / 100) * 100) / 100 : p.monthly);

/** Google Workspace plans on sale (prices per user). */
export const getWorkspacePlanPrices = cache(async (): Promise<WorkspacePlanPrice[]> => {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({ collection: 'email-plans', where: { and: [{ enabled: { equals: true } }, { family: { equals: 'google' } }] }, sort: ['sortOrder', 'priceMonthly'], limit: 20, depth: 0, overrideAccess: true });
  return docs
    .filter((d) => d.priceMonthly != null)
    .map((d) => {
      const tier = d.tier && d.tier in GW_TIER_INFO ? (d.tier as GwTier) : null;
      const info = tier ? GW_TIER_INFO[tier] : null;
      const own = (d.features ?? []).map((f) => f.text);
      return {
        id: d.id,
        slug: d.slug,
        name: d.name,
        tier,
        blurb: d.blurb || info?.tagline || null,
        featured: !!d.featured,
        storageGb: d.storageGb ?? info?.storageGb ?? null,
        storage: info?.storage ?? null,
        meet: info?.meet ?? null,
        minMailboxes: d.minMailboxes ?? 1,
        monthly: d.priceMonthly!,
        yearly: d.priceYearly ?? null,
        features: own.length ? own : (info?.highlights ?? []),
        intro: d.introPercent && d.introPercent > 0 && d.introMonths ? { percent: d.introPercent, months: d.introMonths } : null,
        contactSales: !!d.contactSales,
      };
    });
});
