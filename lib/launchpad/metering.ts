import type { Payload } from 'payload';
import { getEntitlements, launchpadService, type Entitlements } from './entitlements';

/**
 * Usage metering for Launchpad: build minutes, assistant requests and outgoing bandwidth per
 * organisation, per calendar month (the allowance resets on the 1st).
 *  - Emails at 80% and 100% of each allowance (once per month each).
 *  - Plans with overage: the part above the allowance is sent to Stripe as meter events (deltas,
 *    with idempotent identifiers, so nothing is billed twice).
 *  - Plans without overage: new builds stop at 100% of build minutes (assistant requests are checked
 *    where they're made; bandwidth can't be cut off mid-month, so it's warned about).
 */

export type Usage = { buildMinutes: number; aiRequests: number; bandwidthGb: number; periodStart: string; periodKey: string };

const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const round = (n: number, p = 1000) => Math.round(n * p) / p;

export async function usageThisMonth(payload: Payload, orgId: number): Promise<Usage> {
  const start = monthStart();
  const since = start.toISOString();
  const [deps, ai, apps] = await Promise.all([
    payload.find({ collection: 'launchpad-deployments', where: { and: [{ organisation: { equals: orgId } }, { createdAt: { greater_than_equal: since } }] }, limit: 5000, depth: 0, overrideAccess: true }),
    payload.count({ collection: 'launchpad-ai-messages', where: { and: [{ organisation: { equals: orgId } }, { role: { equals: 'user' } }, { createdAt: { greater_than_equal: since } }] }, overrideAccess: true }),
    payload.find({ collection: 'launchpad-apps', where: { organisation: { equals: orgId } }, limit: 500, depth: 0, overrideAccess: true }),
  ]);
  const buildMinutes = deps.docs.reduce((a, d) => a + (d.durationSec ?? 0), 0) / 60;
  // Bandwidth: from the engine's metrics where available (estimated from the last 24 h, scaled to the month so far)
  const { getProvider } = await import('./provider');
  let bandwidthGb = 0;
  const hours = (Date.now() - start.getTime()) / 3_600_000;
  for (const a of apps.docs.filter((x) => x.providerRef && x.status === 'live')) {
    const m = await getProvider().getMetrics(a.providerRef!, { minutes: 1440 }).catch(() => null);
    if (!m?.points.length) continue;
    const kbPerMin = m.points.reduce((s, p) => s + p.netOutKb, 0) / m.points.length;
    bandwidthGb += (kbPerMin * 60 * Math.min(hours, 24 * 31)) / 1024 / 1024;
  }
  return { buildMinutes: round(buildMinutes, 10), aiRequests: ai.totalDocs, bandwidthGb: round(bandwidthGb, 100), periodStart: since, periodKey: since.slice(0, 7) };
}

/** Blocks a new build when the build-minute allowance is used up and the plan has no overage. */
export async function canBuild(payload: Payload, orgId: number, ent?: Entitlements): Promise<{ ok: true } | { ok: false; reason: string }> {
  const e = ent ?? (await getEntitlements(orgId));
  if (e.state === 'suspended') return { ok: false, reason: 'Your Launchpad account is paused because of billing. Update your payment details to deploy again.' };
  if (e.state === 'none') return { ok: false, reason: 'Pick a Launchpad plan to deploy.' };
  if (e.allowOverage) return { ok: true };
  if (e.buildMinutes <= 0) return { ok: false, reason: 'Your allowance doesn’t include build minutes. Pick a plan to deploy.' };
  const u = await usageThisMonth(payload, orgId);
  if (u.buildMinutes >= e.buildMinutes) return { ok: false, reason: `You’ve used this month’s ${e.buildMinutes} build minutes. They reset on the 1st, or upgrade for more.` };
  return { ok: true };
}

type MeterState = { periodKey?: string; reported?: Partial<Record<'bandwidth' | 'buildMinutes' | 'aiRequests', number>>; warned?: Record<string, boolean> };

/** Hourly: warnings at 80% / 100% and overage reporting to Stripe. */
export async function meterOrganisation(payload: Payload, orgId: number) {
  const service = await launchpadService(orgId);
  if (!service || !['active', 'past_due'].includes(service.status)) return;
  const ent = await getEntitlements(orgId);
  const u = await usageThisMonth(payload, orgId);
  const lb = service.launchpadBilling ?? {};
  let state = (lb.metering ?? {}) as MeterState;
  if (state.periodKey !== u.periodKey) state = { periodKey: u.periodKey, reported: {}, warned: {} };
  const items = [
    { key: 'buildMinutes' as const, used: u.buildMinutes, included: ent.buildMinutes, label: 'build minutes' },
    { key: 'aiRequests' as const, used: u.aiRequests, included: ent.aiRequestsPerMonth, label: 'assistant requests' },
    { key: 'bandwidth' as const, used: u.bandwidthGb, included: ent.bandwidthGb, label: 'GB of bandwidth' },
  ];
  const { notifyCustomer } = await import('@/lib/billing/notify');
  for (const it of items) {
    if (it.included <= 0) continue;
    for (const pct of [80, 100]) {
      const flag = `${it.key}-${pct}`;
      if (it.used >= (it.included * pct) / 100 && !state.warned?.[flag]) {
        const text = pct === 100
          ? `You’ve used all ${it.included} ${it.label} included in your Launchpad plan this month.${ent.allowOverage ? ' Extra usage is billed at your plan’s overage price.' : it.key === 'buildMinutes' ? ' New deployments are paused until the 1st, or you can upgrade.' : ' Consider upgrading to avoid interruptions.'}`
          : `You’ve used ${pct}% of the ${it.included} ${it.label} included in your Launchpad plan this month.`;
        await notifyCustomer(payload, orgId, pct === 100 ? `Launchpad: ${it.label} allowance used up` : `Launchpad: ${pct}% of your ${it.label} used`, `<p>${text}</p>`);
        state.warned = { ...state.warned, [flag]: true };
      }
    }
  }

  // Overage → Stripe meter events (monthly plans with overage only)
  const { isStripeConfigured, getStripe } = await import('@/lib/billing/stripe');
  if (ent.allowOverage && ent.interval === 'month' && isStripeConfigured()) {
    const org = await payload.findByID({ collection: 'organisations', id: orgId, depth: 0, overrideAccess: true });
    const { METERS } = await import('./stripe-meters');
    if (org.stripeCustomerId) {
      for (const it of items) {
        const over = Math.max(0, it.used - it.included);
        const already = state.reported?.[it.key] ?? 0;
        const delta = round(over - already, 1000);
        if (delta <= 0) continue;
        await getStripe().billing.meterEvents.create({
          event_name: METERS[it.key].event,
          payload: { stripe_customer_id: org.stripeCustomerId, value: String(delta) },
          identifier: `lp-${service.id}-${it.key}-${u.periodKey}-${Math.round(over * 1000)}`,
        });
        state.reported = { ...state.reported, [it.key]: round(over, 1000) };
      }
    }
  }
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, context: { skipAudit: true }, data: { launchpadBilling: { ...lb, metering: state } } });
}

export async function meterAll(payload: Payload) {
  const { docs } = await payload.find({ collection: 'services', where: { and: [{ product: { equals: 'launchpad' } }, { status: { in: ['active', 'past_due'] } }] }, limit: 500, depth: 0, overrideAccess: true });
  for (const s of docs) {
    const orgId = typeof s.organisation === 'object' ? s.organisation.id : s.organisation;
    await meterOrganisation(payload, orgId).catch((err) => console.error('[launchpad] metering failed', orgId, err));
  }
}
