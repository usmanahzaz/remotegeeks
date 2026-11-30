import 'server-only';
import { cache } from 'react';
import { getPayloadClient } from '@/lib/panel/session';
import { providerName } from './provider';

/**
 * Whether customers see Launchpad in the portal (Launchpad settings → "Launchpad in the customer portal").
 * Automatic: hidden on the live site while deployments are simulated, shown everywhere else (staging, local).
 * Railway sets RAILWAY_ENVIRONMENT_NAME ("live" / "staging") on every service.
 */
export const launchpadVisible = cache(async (): Promise<boolean> => {
  let mode = 'auto';
  try {
    const payload = await getPayloadClient();
    const s = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true });
    mode = s?.portalAccess ?? 'auto';
  } catch { /* settings unreadable: fall back to automatic */ }
  if (mode === 'everyone') return true;
  if (mode === 'hidden') return false;
  const isLive = (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() === 'live';
  return !(isLive && providerName() === 'mock');
});
