/**
 * Starting plan catalogue, loaded into the CMS "Plans" collection by `npm run seed`.
 * Prices are EXAMPLE values for testing — set the real ones in the admin (Billing → Plans).
 * [N] placeholders in features come from the design; fill them in the admin too.
 */
export type PlanSeed = {
  slug: string;
  name: string;
  product: 'web' | 'cloud';
  blurb: string;
  monthlyPrice: number;
  yearlyPrice?: number;
  usageBased?: boolean;
  cta: string;
  featured?: boolean;
  features: string[];
};

export const PLAN_SEEDS: PlanSeed[] = [
  {
    slug: 'web-starter', name: 'Starter', product: 'web', monthlyPrice: 5, yearlyPrice: 48, cta: 'Choose Starter',
    blurb: 'For a personal site, portfolio or landing page.',
    features: ['1 website', '[N] GB NVMe storage', 'Free SSL certificate', 'cPanel control panel', '[N] email accounts', 'Weekly backups'],
  },
  {
    slug: 'web-business', name: 'Business', product: 'web', monthlyPrice: 12, yearlyPrice: 108, cta: 'Choose Business', featured: true,
    blurb: 'For growing businesses and WordPress sites.',
    features: ['[N] websites', '[N] GB NVMe storage', 'One-click WordPress + staging', '[N] business email accounts', 'Daily backups', 'Free website migration'],
  },
  {
    slug: 'web-agency', name: 'Agency', product: 'web', monthlyPrice: 29, yearlyPrice: 276, cta: 'Choose Agency',
    blurb: 'For agencies managing many client websites.',
    features: ['[N] websites', '[N] GB NVMe storage', 'Unlimited SSL certificates', '[N] business email accounts', 'Daily backups', 'Priority technical support'],
  },
  {
    slug: 'cloud-hobby', name: 'Hobby', product: 'cloud', monthlyPrice: 5, usageBased: true, cta: 'Start building',
    blurb: 'For side projects, prototypes and experiments.',
    features: ['Deploy from GitHub', 'Node.js, Python, PHP, React', 'Custom domains + SSL', '[N] vCPU · [N] GB RAM per service', 'Community support'],
  },
  {
    slug: 'cloud-pro', name: 'Pro', product: 'cloud', monthlyPrice: 20, usageBased: true, cta: 'Choose Pro', featured: true,
    blurb: 'For production apps, APIs and AI workloads.',
    features: ['Everything in Hobby', 'Docker deployments', 'Managed PostgreSQL + MySQL', 'Horizontal scaling', 'Automated database backups'],
  },
  {
    slug: 'cloud-team', name: 'Team', product: 'cloud', monthlyPrice: 50, usageBased: true, cta: 'Choose Team',
    blurb: 'For teams shipping many services together.',
    features: ['Everything in Pro', 'Shared team workspace', '[N] vCPU · [N] GB RAM per service', 'Usage alerts and limits', 'Priority technical support'],
  },
];
