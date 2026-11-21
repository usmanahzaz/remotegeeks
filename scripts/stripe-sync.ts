/**
 * Push every plan to Stripe (products + prices) and update the Billing Portal setups.
 * Run after adding Stripe keys, or any time Stripe and the CMS might disagree:
 *   npm run stripe:sync
 */
import { getPayload } from 'payload';
import config from '@payload-config';
import { syncBillingPortal, syncPlanToStripe } from '../lib/billing/sync';
import { isStripeConfigured } from '../lib/billing/stripe';

if (!isStripeConfigured()) {
  console.error('STRIPE_SECRET_KEY is empty in .env — add your test key first.');
  process.exit(1);
}
const payload = await getPayload({ config });
const { docs } = await payload.find({ collection: 'plans', limit: 100, overrideAccess: true, sort: 'sortOrder' });
for (const plan of docs) {
  await syncPlanToStripe(payload, plan);
  const fresh = await payload.findByID({ collection: 'plans', id: plan.id, overrideAccess: true });
  console.log(fresh.stripeSyncError ? `✗ ${plan.name}: ${fresh.stripeSyncError}` : `✓ ${plan.name} → ${fresh.stripeProductId}`);
}
const portals = await syncBillingPortal(payload);
console.log('✓ Billing portal setups:', Object.entries(portals).map(([k, v]) => `${k}=${v}`).join(', '));
process.exit(0);
