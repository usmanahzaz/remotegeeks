/** Dev only: adds placeholder Launchpad plans (no Stripe sync) so /launchpad pricing can be previewed locally. Run: npx tsx --env-file=.env scripts/dev/launchpad-plans.ts */
if (process.env.NODE_ENV === 'production') throw new Error('Dev fixture only');
import { getPayload } from 'payload';
import config from '../../payload.config';
const payload = await getPayload({ config });
const plans = [
  { slug: 'launchpad-free', name: 'Free', monthlyPrice: 0, cta: 'Start free', blurb: 'Try Launchpad with one small app.', features: ['1 app', '512 MB RAM · 0.5 vCPU', '5 GB bandwidth', 'Launchpad subdomain', 'Sleeps when idle'] },
  { slug: 'launchpad-starter', name: 'Starter', monthlyPrice: 9, cta: 'Choose Starter', featured: true, blurb: 'For side projects and small business sites.', features: ['3 apps', '1 GB RAM per app', 'Custom domains + HTTPS', '50 GB bandwidth'] },
  { slug: 'launchpad-pro', name: 'Pro', monthlyPrice: 29, cta: 'Choose Pro', blurb: 'For production apps and teams.', features: ['10 apps', '2 GB RAM per app', 'Preview deployments', 'Managed databases', '200 GB bandwidth', 'More AI assistant usage'] },
];
for (const [i, p] of plans.entries()) {
  const ex = await payload.find({ collection: 'plans', where: { slug: { equals: p.slug } }, limit: 1, overrideAccess: true });
  if (ex.docs.length) continue;
  await payload.create({ collection: 'plans', overrideAccess: true, context: { skipStripeSync: true }, data: { ...p, product: 'launchpad', active: true, sortOrder: 50 + i, features: p.features.map((text) => ({ text })) } as never });
  console.log('created', p.slug);
}
process.exit(0);
