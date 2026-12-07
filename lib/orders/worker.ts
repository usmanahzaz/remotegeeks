import { getPayload } from 'payload';
import config from '@payload-config';
import { tick } from './sync';
import { withDbLock } from '../db-lock';

/** Background worker: every minute, process due orders and run supplier syncs. Started from instrumentation.ts. */
export function startWorker() {
  const g = globalThis as { __rgWorker?: NodeJS.Timeout };
  if (g.__rgWorker) return; // dev hot-reload / double registration
  const run = async () => {
    try { await tick(await getPayload({ config })); } catch (err) { console.error('[worker] tick failed', err); }
    // Launchpad jobs change billing state and report usage to Stripe: one server process at a time (deploys overlap)
    try {
      const payload = await getPayload({ config });
      await withDbLock(payload, 'launchpad-worker', async () => {
        const { syncActiveDeployments } = await import('../launchpad/service'); await syncActiveDeployments();
        const { checkPendingDomains } = await import('../launchpad/domains'); await checkPendingDomains();
        const { billingTick } = await import('../launchpad/billing-sync'); await billingTick(payload);
        const g2 = globalThis as { __lpMeterAt?: number };
        if (!g2.__lpMeterAt || Date.now() - g2.__lpMeterAt > 3_600_000) { g2.__lpMeterAt = Date.now(); const { meterAll } = await import('../launchpad/metering'); await meterAll(payload); }
      });
    } catch (err) { console.error('[worker] launchpad sync failed', err); }
  };
  g.__rgWorker = setInterval(run, 60_000);
  setTimeout(run, 15_000); // first run shortly after start-up
  console.log('[worker] order and supplier worker started');
}
