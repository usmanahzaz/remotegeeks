/** Dev only: placeholder Launchpad plans with allowances (no Stripe sync), for previewing /launchpad and the portal Plans page locally. Run: npx tsx --env-file=.env scripts/dev/launchpad-plans.ts */
if (process.env.NODE_ENV === 'production') throw new Error('Dev fixture only');
import { getPayload } from 'payload';
import config from '../../payload.config';
const payload = await getPayload({ config });
const plans = [
  {
    slug: 'launchpad-free', name: 'Free', monthlyPrice: 0, cta: 'Start free', blurb: 'Try Launchpad with one small app.',
    features: ['1 app', '512 MB RAM · 0.5 vCPU', '5 GB bandwidth', 'Launchpad subdomain', 'Sleeps when idle'],
    launchpad: { maxApps: 1, cpus: 0.5, memoryMb: 512, bandwidthGb: 5, buildMinutes: 100, aiRequestsPerMonth: 20, maxDatabases: 0, customDomains: false, previewDeploys: false, sleepWhenIdle: true, allowOverage: false },
  },
  {
    slug: 'launchpad-starter', name: 'Starter', monthlyPrice: 9, yearlyPrice: 90, cta: 'Choose Starter', featured: true, blurb: 'For side projects and small business sites.',
    features: ['3 apps', '1 GB RAM per app', 'Custom domains + HTTPS', '50 GB bandwidth'],
    launchpad: { maxApps: 3, cpus: 1, memoryMb: 1024, bandwidthGb: 50, buildMinutes: 500, aiRequestsPerMonth: 100, maxDatabases: 1, customDomains: true, previewDeploys: false, sleepWhenIdle: false, allowOverage: true, overageBandwidthPerGb: 0.1, overageBuildMinute: 0.01, overageAiRequest: 0.05 },
  },
  {
    slug: 'launchpad-pro', name: 'Pro', monthlyPrice: 29, yearlyPrice: 290, cta: 'Choose Pro', blurb: 'For production apps and teams.',
    features: ['10 apps', '2 GB RAM per app', 'Preview deployments', 'Managed databases', '200 GB bandwidth', 'More AI assistant usage'],
    launchpad: { maxApps: 10, cpus: 2, memoryMb: 2048, bandwidthGb: 200, buildMinutes: 2000, aiRequestsPerMonth: 500, maxDatabases: 5, customDomains: true, previewDeploys: true, sleepWhenIdle: false, allowOverage: true, overageBandwidthPerGb: 0.08, overageBuildMinute: 0.008, overageAiRequest: 0.04 },
  },
];
for (const [i, p] of plans.entries()) {
  const data = { ...p, product: 'launchpad', active: true, sortOrder: 50 + i, features: p.features.map((text) => ({ text })) } as never;
  const ex = await payload.find({ collection: 'plans', where: { slug: { equals: p.slug } }, limit: 1, overrideAccess: true });
  if (ex.docs[0]) await payload.update({ collection: 'plans', id: ex.docs[0].id, overrideAccess: true, context: { skipStripeSync: true }, data });
  else await payload.create({ collection: 'plans', overrideAccess: true, context: { skipStripeSync: true }, data });
  console.log(ex.docs[0] ? 'updated' : 'created', p.slug);
}
process.exit(0);
