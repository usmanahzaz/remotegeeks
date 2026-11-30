import 'server-only';
import { cache } from 'react';
import { getPayloadClient } from '@/lib/panel/session';
import { providerName } from './provider';

/**
 * Whether customers see Launchpad in the portal (Launchpad settings → "Launchpad in the customer portal").
 * Automatic: hidden on the live site while deployments are simulated, shown everywhere else (staging, local).
 * Railway sets RAILWAY_ENVIRONMENT_NAME ("live" / "staging") on every service.
 */
const isLiveSite = () => (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() === 'live';

/**
 * Whether customers can buy a Launchpad plan. On the live site only once real servers are connected
 * (DEPLOYMENT_PROVIDER=coolify), so nobody pays for simulated hosting. Staging and local can always test checkout.
 */
export const launchpadSalesOpen = () => !(isLiveSite() && providerName() === 'mock');

export const launchpadVisible = cache(async (): Promise<boolean> => {
  let mode = 'auto';
  try {
    const payload = await getPayloadClient();
    const s = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true });
    mode = s?.portalAccess ?? 'auto';
  } catch { /* settings unreadable: fall back to automatic */ }
  if (mode === 'everyone') return true;
  if (mode === 'hidden') return false;
  return !(isLiveSite() && providerName() === 'mock');
});
