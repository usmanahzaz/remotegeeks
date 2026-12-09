import type { Payload } from 'payload';

/* The RemoteGeeks Build plans as first created (scripts/seed.ts). No 'server-only': the seed script runs outside Next. */

/** The approved packages (December 2026). Created once where Build is open; afterwards the admin owns them. */
export const BUILD_PLAN_SEEDS = [
  { slug: 'build-basic', name: 'Basic', monthlyPrice: 1.99, cta: 'Start for $1.99', blurb: 'One website, built and changed with 10 messages a month.', features: ['10 messages a month', '1 website, live on name.remotegeeks.online', 'Works on phones', '“Built with RemoteGeeks” badge'], build: { messages: 10, liveSites: 1, mobileApps: 0, engineerHours: 0, code: false, database: false, customDomain: false, badge: true, costCapUsd: 1.25 } },
  { slug: 'build-starter', name: 'Starter', monthlyPrice: 20, cta: 'Choose Starter', blurb: 'Real sites and apps with a database, your own domain and your code.', features: ['100 messages a month', 'Unlimited projects, 3 live sites', 'Database and user sign-in', 'Your own domain', 'Your code: download and GitHub', 'No badge'], build: { messages: 100, liveSites: 3, mobileApps: 0, engineerHours: 0, code: true, database: true, customDomain: true, badge: false, costCapUsd: 16 } },
  { slug: 'build-pro', name: 'Pro', monthlyPrice: 50, cta: 'Choose Pro', featured: true, blurb: 'More messages, more live sites and a phone app.', features: ['250 messages a month', 'Unlimited projects, 10 live sites', 'Everything in Starter', 'iPhone and Android app (10 App Store builds a month)', 'Priority builds'], build: { messages: 250, liveSites: 10, mobileApps: 1, engineerHours: 0, code: true, database: true, customDomain: true, badge: false, costCapUsd: 42 } },
  { slug: 'build-business', name: 'Business', monthlyPrice: 100, cta: 'Choose Business', blurb: 'For teams with many sites and apps.', features: ['500 messages a month', 'Unlimited live sites (fair use)', 'Everything in Pro', '3 mobile apps', 'Team members, priority human help'], build: { messages: 500, liveSites: 0, mobileApps: 3, engineerHours: 0, code: true, database: true, customDomain: true, badge: false, costCapUsd: 85 } },
  { slug: 'build-geeks', name: 'Geeks', monthlyPrice: 299, cta: 'Choose Geeks', blurb: 'The builder plus real engineers, 5 hours a month.', features: ['600 messages a month', 'Real engineers, 5 hours a month', 'Everything in Business', 'App Store and Google Play publishing done for you', '5 mobile apps, monthly call'], build: { messages: 600, liveSites: 0, mobileApps: 5, engineerHours: 5, code: true, database: true, customDomain: true, badge: false, costCapUsd: 95 } },
] as const;

/**
 * Plans not offered right now (December 2026: Pro is paused). Hidden on the site and in the portal, and checkout and
 * upgrades refuse them. Anyone already on one keeps it. Remove a slug here to offer it again.
 */
export const PAUSED_PLANS: readonly string[] = ['build-pro'];

/** While a plan is paused, lines that point at it ("Everything in Pro") point at the plan below it instead. */
export function withoutPaused(features: string[]): string[] {
  if (!PAUSED_PLANS.includes('build-pro')) return features;
  return features.flatMap((f) => (f === 'Everything in Pro' ? ['Everything in Starter', 'iPhone and Android app', 'Priority builds'] : [f]));
}

/** Creates the Build plans that don't exist yet (by slug). Stripe products are made when a plan is first bought or saved in the admin. */
export async function seedBuildPlans(payload: Payload): Promise<number> {
  let created = 0;
  for (const [i, p] of BUILD_PLAN_SEEDS.entries()) {
    const { docs } = await payload.find({ collection: 'plans', where: { slug: { equals: p.slug } }, limit: 1, depth: 0, overrideAccess: true });
    if (docs[0]) {
      // The money-back promise was dropped (December 2026): take it off plans created before that
      const features = (docs[0].features ?? []) as { text?: string | null }[];
      const kept = features.filter((f) => !/money back/i.test(f.text ?? ''));
      if (kept.length !== features.length) await payload.update({ collection: 'plans', id: docs[0].id, overrideAccess: true, context: { skipStripeSync: true }, data: { features: kept } as never });
      continue;
    }
    await payload.create({
      collection: 'plans', overrideAccess: true, context: { skipStripeSync: true },
      data: { ...p, features: p.features.map((text) => ({ text })), build: { ...p.build }, product: 'build', active: true, sortOrder: 80 + i } as never,
    });
    created++;
  }
  return created;
}
