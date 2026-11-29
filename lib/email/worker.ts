import type { Payload } from 'payload';
import { autoSetupNewEmail, emailSetup } from './setup';

/**
 * Background DNS follow-up for Premium Email (called from the worker tick):
 *  - until configured once: detect DNS and configure it where we're authorised and it's safe
 *    (no other mail provider in use) — retried each check, every 5 minutes on the first day
 *  - after that: re-verify every 15 minutes for 30 days (then the customer's "Scan again" takes over)
 */
const RECHECK_MS = 15 * 60_000;

export async function followUpEmailDns(payload: Payload) {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ product: { in: ['email', 'workspace'] } }, { status: { equals: 'active' } }, { supplierOrderId: { exists: true } }, { createdAt: { greater_than: since } }, { or: [{ 'emailSetup.stage': { not_equals: 'ready' } }, { 'emailSetup.stage': { exists: false } }] }] },
    sort: 'emailSetup.checkedAt',
    limit: 10,
    depth: 0,
    overrideAccess: true,
  });
  for (const svc of docs) {
    try {
      // brand-new services (e.g. bought with a domain whose DNS is still being created) are retried more often
      const young = Date.now() - new Date(svc.createdAt).getTime() < 86_400_000;
      const due = !svc.emailSetup?.checkedAt || Date.now() - new Date(svc.emailSetup.checkedAt).getTime() > (young ? 5 * 60_000 : RECHECK_MS);
      if (!due) continue;
      // keep trying the safe automatic setup until it has happened once (RemoteGeeks DNS or a connected Cloudflare)
      if (!svc.emailSetup?.autoConfiguredAt) await autoSetupNewEmail(payload, svc);
      else await emailSetup(payload, svc, { force: true });
    } catch (err) {
      console.warn(`[email-dns] follow-up failed for ${svc.domain}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
