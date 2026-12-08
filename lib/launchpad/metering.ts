import type { Payload } from 'payload';
import { getEntitlements, launchpadService, type Entitlements } from './entitlements';
import { isBuildSite } from './build-sites';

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

/** Seconds a deployment used the builder: its recorded duration, or start to finish for cancelled/replaced ones. */
export function buildSeconds(d: { durationSec?: number | null; startedAt?: string | null; finishedAt?: string | null; createdAt?: string | null }) {
  if (d.durationSec) return d.durationSec;
  const start = d.startedAt ?? d.createdAt;
  if (!start || !d.finishedAt) return 0;
  return Math.max(0, Math.min(3 * 3600, (new Date(d.finishedAt).getTime() - new Date(start).getTime()) / 1000));
}

async function carried(payload: Payload, orgId: number, periodKey: string) {
  const service = await launchpadService(orgId);
  const c = ((service?.launchpadBilling?.metering ?? {}) as { carried?: { periodKey?: string; buildMinutes?: number } }).carried;
  return c && c.periodKey === periodKey ? c.buildMinutes ?? 0 : 0;
}

/** Before an app is deleted: its build time this month is kept on the account's Launchpad service. */
export async function carryBuildMinutes(payload: Payload, app: { id: number; organisation: unknown }) {
  const orgId = typeof app.organisation === 'object' && app.organisation ? (app.organisation as { id: number }).id : (app.organisation as number);
  const since = monthStart().toISOString();
  const deps = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: app.id } }, { createdAt: { greater_than_equal: since } }] }, limit: 5000, depth: 0, overrideAccess: true });
  const minutes = deps.docs.reduce((a, d) => a + buildSeconds(d), 0) / 60;
  const service = await launchpadService(orgId);
  if (!service || minutes <= 0) return;
  const lb = service.launchpadBilling ?? {};
  const m = (lb.metering ?? {}) as { carried?: { periodKey?: string; buildMinutes?: number } };
  const periodKey = since.slice(0, 7);
  const before = m.carried?.periodKey === periodKey ? m.carried.buildMinutes ?? 0 : 0;
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, context: { skipAudit: true }, data: { launchpadBilling: { ...lb, metering: { ...m, carried: { periodKey, buildMinutes: round(before + minutes, 10) } } } } });
}

/** Usage in the calendar month containing `at` (this month by default). */
export async function usageThisMonth(payload: Payload, orgId: number, at = new Date()): Promise<Usage> {
  const start = monthStart(at);
  const since = start.toISOString();
  const until = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)).toISOString();
  const [deps, ai, apps] = await Promise.all([
    payload.find({ collection: 'launchpad-deployments', where: { and: [{ organisation: { equals: orgId } }, { createdAt: { greater_than_equal: since } }, { createdAt: { less_than: until } }] }, limit: 5000, depth: 0, overrideAccess: true }),
    payload.count({ collection: 'launchpad-ai-messages', where: { and: [{ organisation: { equals: orgId } }, { role: { equals: 'user' } }, { createdAt: { greater_than_equal: since } }, { createdAt: { less_than: until } }] }, overrideAccess: true }),
    payload.find({ collection: 'launchpad-apps', where: { organisation: { equals: orgId } }, limit: 500, depth: 0, overrideAccess: true, select: { providerRef: true, status: true, source: true } }),
  ]);
  // Build sites are paid for by the Build plan: their builds and traffic don't use the Launchpad allowance
  const buildSites = new Set(apps.docs.filter(isBuildSite).map((a) => a.id));
  deps.docs = deps.docs.filter((d) => !buildSites.has(typeof d.app === 'object' && d.app ? d.app.id : (d.app as number)));
  apps.docs = apps.docs.filter((a) => !buildSites.has(a.id));
  // Every build counts, including cancelled and replaced ones (they used the builder too), plus time carried over
  // from apps deleted this month
  const buildMinutes = deps.docs.reduce((a, d) => a + buildSeconds(d), 0) / 60 + (await carried(payload, orgId, since.slice(0, 7)));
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
  // After a downgrade: nothing new is deployed while the account has more apps or databases than the plan includes
  const { overLimits } = await import('./entitlements');
  const over = await overLimits(orgId, e);
  if (over.apps > e.maxApps || over.databases > e.maxDatabases) return { ok: false, reason: `Your ${e.plan} plan includes ${e.maxApps} app${e.maxApps === 1 ? '' : 's'} and ${e.maxDatabases} database${e.maxDatabases === 1 ? '' : 's'}. Remove ${over.toRemove.filter((x) => !x.includes('domain')).join(' and ')} or upgrade to deploy again.` };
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
  if (state.periodKey && state.periodKey !== u.periodKey) {
    // A new month: first bill what the last hour(s) of the previous month added, dated inside that month
    await finishMonth(payload, orgId, service.id, ent, state).catch((err) => console.error('[launchpad] closing the month failed', orgId, err));
  }
  if (state.periodKey !== u.periodKey) state = { periodKey: u.periodKey, reported: {}, warned: {}, ...(((lb.metering ?? {}) as { carried?: unknown }).carried ? { carried: ((lb.metering ?? {}) as { carried?: unknown }).carried } : {}) } as MeterState;
  const items = [
    { key: 'buildMinutes' as const, used: u.buildMinutes, included: ent.buildMinutes, label: 'build minutes' },
    { key: 'aiRequests' as const, used: u.aiRequests, included: ent.aiRequestsPerMonth, label: 'assistant requests' },
    { key: 'bandwidth' as const, used: u.bandwidthGb, included: ent.bandwidthGb, label: 'GB of bandwidth' },
  ];
  // Saved after every step, so a failure halfway (Stripe down) never repeats emails or reports usage twice
  const save = async () => {
    const fresh = await payload.findByID({ collection: 'services', id: service.id, depth: 0, overrideAccess: true });
    const flb = fresh.launchpadBilling ?? {};
    const carriedNow = ((flb.metering ?? {}) as { carried?: unknown }).carried; // written by app deletions meanwhile
    await payload.update({ collection: 'services', id: service.id, overrideAccess: true, context: { skipAudit: true }, data: { launchpadBilling: { ...flb, metering: { ...state, ...(carriedNow ? { carried: carriedNow } : {}) } } } });
  };
  const { notifyCustomer } = await import('@/lib/billing/notify');
  for (const it of items) {
    if (it.included <= 0) continue;
    for (const pct of [80, 100]) {
      const flag = `${it.key}-${pct}`;
      if (it.used >= (it.included * pct) / 100 && !state.warned?.[flag]) {
        const text = pct === 100
          ? `You’ve used all ${it.included} ${it.label} included in your Launchpad plan this month.${ent.allowOverage && it.key !== 'bandwidth' ? ' Extra usage is billed at your plan’s overage price.' : it.key === 'buildMinutes' ? ' New deployments are paused until the 1st, or you can upgrade.' : ''}`
          : `You’ve used ${pct}% of the ${it.included} ${it.label} included in your Launchpad plan this month.`;
        state.warned = { ...state.warned, [flag]: true };
        await save();
        await notifyCustomer(payload, orgId, pct === 100 ? `Launchpad: ${it.label} allowance used up` : `Launchpad: ${pct}% of your ${it.label} used`, `<p>${text}</p>`);
      }
    }
  }

  // Overage → Stripe meter events (monthly plans with overage only). Only measured usage is billed: bandwidth is an
  // estimate (extrapolated from recent metrics), so it is shown and warned about but never charged.
  const { isStripeConfigured, getStripe } = await import('@/lib/billing/stripe');
  if (ent.allowOverage && ent.interval === 'month' && isStripeConfigured()) {
    const org = await payload.findByID({ collection: 'organisations', id: orgId, depth: 0, overrideAccess: true });
    const { METERS } = await import('./stripe-meters');
    if (org.stripeCustomerId) {
      for (const it of items.filter((x) => x.key !== 'bandwidth')) {
        const over = Math.max(0, it.used - it.included);
        const already = state.reported?.[it.key] ?? 0;
        const delta = round(over - already, 1000);
        if (delta <= 0) continue;
        // The identifier names the exact range billed (from → to), so a retry of the same report is ignored by Stripe
        await getStripe().billing.meterEvents.create({
          event_name: METERS[it.key].event,
          payload: { stripe_customer_id: org.stripeCustomerId, value: String(delta) },
          identifier: `lp-${service.id}-${it.key}-${u.periodKey}-${Math.round(already * 1000)}-${Math.round(over * 1000)}`,
        });
        state.reported = { ...state.reported, [it.key]: round(over, 1000) };
        await save();
      }
    }
  }
  await save();
}

/** The previous month's final overage (build minutes and assistant requests), reported once at the month change. */
async function finishMonth(payload: Payload, orgId: number, serviceId: number, ent: Entitlements, state: MeterState) {
  const { isStripeConfigured, getStripe } = await import('@/lib/billing/stripe');
  if (!ent.allowOverage || ent.interval !== 'month' || !isStripeConfigured() || !state.periodKey) return;
  const org = await payload.findByID({ collection: 'organisations', id: orgId, depth: 0, overrideAccess: true });
  if (!org.stripeCustomerId) return;
  const at = new Date(`${state.periodKey}-15T00:00:00Z`);
  const u = await usageThisMonth(payload, orgId, at);
  const lastSecond = Math.floor(new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1)).getTime() / 1000) - 1;
  const { METERS } = await import('./stripe-meters');
  for (const it of [{ key: 'buildMinutes' as const, used: u.buildMinutes, included: ent.buildMinutes }, { key: 'aiRequests' as const, used: u.aiRequests, included: ent.aiRequestsPerMonth }]) {
    const over = Math.max(0, it.used - it.included);
    const already = state.reported?.[it.key] ?? 0;
    const delta = round(over - already, 1000);
    if (delta <= 0) continue;
    await getStripe().billing.meterEvents.create({
      event_name: METERS[it.key].event,
      timestamp: lastSecond,
      payload: { stripe_customer_id: org.stripeCustomerId, value: String(delta) },
      identifier: `lp-${serviceId}-${it.key}-${state.periodKey}-${Math.round(already * 1000)}-${Math.round(over * 1000)}`,
    });
  }
}

export async function meterAll(payload: Payload) {
  const { docs } = await payload.find({ collection: 'services', where: { and: [{ product: { equals: 'launchpad' } }, { status: { in: ['active', 'past_due'] } }] }, limit: 500, depth: 0, overrideAccess: true });
  for (const s of docs) {
    const orgId = typeof s.organisation === 'object' ? s.organisation.id : s.organisation;
    await meterOrganisation(payload, orgId).catch((err) => console.error('[launchpad] metering failed', orgId, err));
  }
}
