import type { Payload } from 'payload';
import { autoSetupNewEmail, emailSetup } from './setup';

/**
 * Background DNS follow-up for Premium Email (called from the worker tick):
 *  - new services: detect DNS and configure it where we're authorised and it's safe
 *  - unfinished ones: re-verify every 15 minutes for 30 days (then the customer's "Scan again" takes over)
 */
const RECHECK_MS = 15 * 60_000;

export async function followUpEmailDns(payload: Payload) {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ product: { equals: 'email' } }, { status: { equals: 'active' } }, { supplierOrderId: { exists: true } }, { createdAt: { greater_than: since } }, { or: [{ 'emailSetup.stage': { not_equals: 'ready' } }, { 'emailSetup.stage': { exists: false } }] }] },
    sort: 'emailSetup.checkedAt',
    limit: 10,
    depth: 0,
    overrideAccess: true,
  });
  for (const svc of docs) {
    try {
      if (!svc.emailSetup?.autoConfiguredAt && !svc.emailSetup?.checkedAt) await autoSetupNewEmail(payload, svc);
      else if (!svc.emailSetup?.checkedAt || Date.now() - new Date(svc.emailSetup.checkedAt).getTime() > RECHECK_MS) await emailSetup(payload, svc, { force: true });
    } catch (err) {
      console.warn(`[email-dns] follow-up failed for ${svc.domain}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
