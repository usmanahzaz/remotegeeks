import { getPayload } from 'payload';
import config from '@payload-config';
import type { Plan, Service } from '@/cms/payload-types';
import { launchpadAppsOf } from './build-sites';

/**
 * The one place that answers "what is this account allowed to do in Launchpad?".
 * Every action (create app, add domain, create database, assistant request, build) checks it.
 *
 *  - Launchpad subscription active / setting up / payment overdue (grace) → the plan's allowance
 *  - suspended (unpaid after grace, or ended) → nothing new can be created; existing data is kept
 *  - no subscription → the trial allowance (Launchpad settings), or nothing if the trial is off
 */
export type Entitlements = {
  plan: string;
  source: 'plan' | 'trial' | 'none';
  state: 'active' | 'grace' | 'suspended' | 'trial' | 'none';
  serviceId: number | null;
  planId: number | null;
  interval: 'month' | 'year' | null;
  maxApps: number;
  cpus: number;
  memoryMb: number;
  bandwidthGb: number;
  buildMinutes: number;
  customDomains: boolean;
  maxDatabases: number;
  /** Hard disk limit for the whole account (apps' /data + databases), in GB */
  storageGb: number;
  previewDeploys: boolean;
  aiRequestsPerMonth: number;
  sleepWhenIdle: boolean;
  allowOverage: boolean;
  /** Backups of each app's files and databases: kept this many days (0 = none), made every this many hours */
  backupDays: number;
  backupEveryHours: number;
};

const NOTHING = { storageGb: 0, maxApps: 0, cpus: 0.5, memoryMb: 512, bandwidthGb: 0, buildMinutes: 0, customDomains: false, maxDatabases: 0, previewDeploys: false, aiRequestsPerMonth: 0, sleepWhenIdle: false, allowOverage: false, backupDays: 0, backupEveryHours: 24 };
const LIVE = ['active', 'provisioning', 'past_due'] as const;
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/** The organisation's current Launchpad subscription (newest first; ended ones ignored). */
export async function launchpadService(organisationId: number): Promise<Service | null> {
  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ organisation: { equals: organisationId } }, { product: { equals: 'launchpad' } }, { status: { in: [...LIVE, 'suspended', 'pending_payment'] } }] },
    sort: '-createdAt', limit: 1, depth: 1, overrideAccess: true,
  });
  return docs[0] ?? null;
}

export function fromPlan(plan: Plan): Omit<Entitlements, 'source' | 'state' | 'serviceId' | 'planId' | 'interval' | 'plan'> {
  const l = plan.launchpad ?? {};
  return {
    maxApps: l.maxApps ?? 1, cpus: l.cpus ?? 0.5, memoryMb: l.memoryMb ?? 512, bandwidthGb: l.bandwidthGb ?? 0, buildMinutes: l.buildMinutes ?? 0,
    customDomains: !!l.customDomains, maxDatabases: l.maxDatabases ?? 0, storageGb: l.storageGb ?? 1, previewDeploys: !!l.previewDeploys, aiRequestsPerMonth: l.aiRequestsPerMonth ?? 0,
    sleepWhenIdle: !!l.sleepWhenIdle, allowOverage: !!l.allowOverage,
    backupDays: l.backupDays ?? 7, backupEveryHours: l.backupEveryHours ?? 24,
  };
}

export async function getEntitlements(organisationId: number): Promise<Entitlements> {
  const payload = await getPayload({ config });
  const service = await launchpadService(organisationId);
  if (service && service.status !== 'pending_payment') {
    const plan = typeof service.plan === 'object' && service.plan ? service.plan : service.plan ? await payload.findByID({ collection: 'plans', id: idOf(service.plan), depth: 0, overrideAccess: true }).catch(() => null) : null;
    const base = { plan: plan?.name ?? 'Launchpad', source: 'plan' as const, serviceId: service.id, planId: plan?.id ?? null, interval: (service.interval ?? 'month') as 'month' | 'year' };
    if (service.status === 'suspended' || service.launchpadBilling?.suspendedAt) return { ...base, state: 'suspended', ...NOTHING, cpus: plan ? fromPlan(plan).cpus : 0.5, memoryMb: plan ? fromPlan(plan).memoryMb : 512 };
    // Extra usage is only billable on monthly subscriptions (Stripe meters); yearly plans stop at their allowance
    if (plan) { const p = fromPlan(plan); return { ...base, state: service.status === 'past_due' ? 'grace' : 'active', ...p, allowOverage: p.allowOverage && base.interval === 'month' }; }
  }
  const settings = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }).catch(() => null);
  if (settings?.trialEnabled === false) return { plan: 'No plan', source: 'none', state: 'none', serviceId: null, planId: null, interval: null, ...NOTHING };
  const t = settings?.trial ?? {};
  return {
    plan: 'Trial', source: 'trial', state: 'trial', serviceId: null, planId: null, interval: null,
    maxApps: t.maxApps ?? 1, cpus: t.cpus ?? 0.5, memoryMb: t.memoryMb ?? 512, bandwidthGb: t.bandwidthGb ?? 5, buildMinutes: t.buildMinutes ?? 100,
    customDomains: !!t.customDomains, maxDatabases: t.maxDatabases ?? 1, storageGb: t.storageGb ?? 1, previewDeploys: false, aiRequestsPerMonth: t.aiRequestsPerMonth ?? 20, sleepWhenIdle: false, allowOverage: false,
    backupDays: t.backupDays ?? 7, backupEveryHours: 24,
  };
}

/** What the account uses now, compared with an allowance (for downgrades: what must be removed). */
export async function overLimits(organisationId: number, ent: Pick<Entitlements, 'maxApps' | 'maxDatabases' | 'customDomains'>) {
  const payload = await getPayload({ config });
  const [apps, dbs, domains] = await Promise.all([
    payload.count({ collection: 'launchpad-apps', where: launchpadAppsOf(organisationId), overrideAccess: true }),
    payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: organisationId } }, overrideAccess: true }),
    payload.count({ collection: 'launchpad-app-domains', where: { organisation: { equals: organisationId } }, overrideAccess: true }),
  ]);
  const out: string[] = [];
  if (apps.totalDocs > ent.maxApps) out.push(`${apps.totalDocs - ent.maxApps} app${apps.totalDocs - ent.maxApps === 1 ? '' : 's'}`);
  if (dbs.totalDocs > ent.maxDatabases) out.push(`${dbs.totalDocs - ent.maxDatabases} database${dbs.totalDocs - ent.maxDatabases === 1 ? '' : 's'}`);
  if (domains.totalDocs > 0 && !ent.customDomains) out.push(`${domains.totalDocs} custom domain${domains.totalDocs === 1 ? '' : 's'} (not included)`);
  return { apps: apps.totalDocs, databases: dbs.totalDocs, domains: domains.totalDocs, toRemove: out };
}
