import type { Payload } from 'payload';
import type { Service } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { getEntitlements, overLimits } from './entitlements';
import { launchpadAppsOf, notBuildSite } from './build-sites';

/**
 * Keeps Launchpad in step with billing (docs/launchpad/BILLING_SYNC.md).
 * Called when a Launchpad subscription changes (Stripe webhooks via lib/billing/fulfil.ts) and from the
 * worker every minute (grace expiry, retention warnings). Safe to run any number of times.
 *
 * The decisions are a pure function (billingDecision) so they can be tested without Stripe or a database.
 */

const DAY = 86_400_000;
export const SUSPEND_REASONS = ['Payment overdue', 'Subscription ended', 'Subscription paused'] as const;
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export type BillingState = {
  status: Service['status'];
  prevStatus: Service['status'] | null;
  planId: number | null;
  prevPlanId: number | null;
  graceEndsAt?: string | null;
  suspendedAt?: string | null;
  deleteAfter?: string | null;
  notices: Record<string, boolean>;
  /** Apps of the account are paused by billing (possibly by an earlier, ended subscription). */
  orgSuspended?: boolean;
};
export type Action =
  | 'applyLimits' | 'startGrace' | 'suspend' | 'resume' | 'scheduleDeletion'
  | 'warnGrace' | 'warnSuspended' | 'warnDeletion7' | 'warnDeletion1' | 'markEligible' | 'warnResumed';

export function billingDecision(s: BillingState, now: number, cfg: { graceDays: number; retentionDays: number }): { actions: Action[]; patch: Partial<Record<'graceEndsAt' | 'suspendedAt' | 'deleteAfter', string | null>> } {
  const actions: Action[] = [];
  const patch: Partial<Record<'graceEndsAt' | 'suspendedAt' | 'deleteAfter', string | null>> = {};
  const iso = (t: number) => new Date(t).toISOString();
  const good = s.status === 'active' || s.status === 'provisioning';

  if (good) {
    // Paid (again): lift billing suspensions, clear grace, apply the plan's limits (upgrade = immediate)
    // Includes a new subscription after an old one ended: its apps were paused by the old one, and must start again
    if (s.suspendedAt || s.deleteAfter || s.orgSuspended) { actions.push('resume'); if (s.suspendedAt || s.orgSuspended) actions.push('warnResumed'); }
    if (s.graceEndsAt || s.suspendedAt || s.deleteAfter) Object.assign(patch, { graceEndsAt: null, suspendedAt: null, deleteAfter: null });
    if (s.prevStatus !== s.status || s.planId !== s.prevPlanId || s.suspendedAt || s.orgSuspended) actions.push('applyLimits');
    return { actions, patch };
  }

  if (s.status === 'past_due') {
    if (!s.graceEndsAt) { patch.graceEndsAt = iso(now + cfg.graceDays * DAY); actions.push('startGrace'); if (!s.notices.grace) actions.push('warnGrace'); }
    const graceEnd = new Date(patch.graceEndsAt ?? s.graceEndsAt!).getTime();
    if (graceEnd <= now && !s.suspendedAt) { actions.push('suspend'); patch.suspendedAt = iso(now); if (!s.notices.suspended) actions.push('warnSuspended'); }
    return { actions, patch };
  }

  if (s.status === 'suspended' || s.status === 'cancelled') {
    if (!s.suspendedAt) { actions.push('suspend'); patch.suspendedAt = iso(now); if (!s.notices.suspended) actions.push('warnSuspended'); }
    if (s.status === 'cancelled') {
      if (!s.deleteAfter) { patch.deleteAfter = iso(now + cfg.retentionDays * DAY); actions.push('scheduleDeletion'); }
      const del = new Date(patch.deleteAfter ?? s.deleteAfter!).getTime();
      if (del - now <= 7 * DAY && del > now && !s.notices.deletion7) actions.push('warnDeletion7');
      if (del - now <= DAY && del > now && !s.notices.deletion1) actions.push('warnDeletion1');
      if (del <= now && !s.notices.eligible) actions.push('markEligible');
    }
  }
  return { actions, patch };
}

/* ---------------- doing it ---------------- */

async function settings(payload: Payload) {
  const s = await payload.findGlobal({ slug: 'launchpad-settings', depth: 0, overrideAccess: true }).catch(() => null);
  return { graceDays: s?.graceDays ?? 7, retentionDays: s?.retentionDays ?? 30 };
}

async function notify(payload: Payload, orgId: number, subject: string, text: string) {
  const { notifyCustomer } = await import('@/lib/billing/notify');
  const html = `<p>${text}</p><p><a href="${process.env.NEXT_PUBLIC_PORTAL_URL || 'https://portal.remotegeeks.com'}/launchpad">Open Launchpad</a> · <a href="${process.env.NEXT_PUBLIC_PORTAL_URL || 'https://portal.remotegeeks.com'}/billing">Billing &amp; Payments</a></p>`;
  await notifyCustomer(payload, orgId, subject, html).catch((err) => console.error('[launchpad] billing email failed', err));
}

/** Stops every app and database of the organisation (data kept), marks them suspended by billing. */
export async function suspendOrganisation(payload: Payload, orgId: number, reason: string) {
  const { getProvider } = await import('./provider');
  const provider = getProvider();
  const apps = await payload.find({ collection: 'launchpad-apps', where: { and: [{ organisation: { equals: orgId } }, notBuildSite, { status: { not_equals: 'suspended' } }] }, limit: 500, depth: 0, overrideAccess: true });
  const failed: string[] = [];
  for (const a of apps.docs) {
    // A build in progress would start the app again when it finishes: cancel it first
    const inFlight = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: a.id } }, { status: { in: ['queued', 'building', 'deploying'] } }] }, limit: 20, depth: 0, overrideAccess: true });
    for (const d of inFlight.docs) {
      if (d.providerRef) await provider.cancelDeployment(d.providerRef).catch((err) => console.error('[launchpad] suspend cancel failed', a.ref, err));
      await payload.update({ collection: 'launchpad-deployments', id: d.id, overrideAccess: true, data: { status: 'cancelled', finishedAt: new Date().toISOString() } });
    }
    if (a.providerRef) await provider.stop(a.providerRef).catch((err) => { failed.push(a.ref); console.error('[launchpad] suspend stop failed', a.ref, err); });
    await payload.update({ collection: 'launchpad-apps', id: a.id, overrideAccess: true, data: { status: 'suspended', suspendedReason: reason, suspendedBy: 'billing' } });
  }
  const dbs = await payload.find({ collection: 'launchpad-databases', where: { and: [{ organisation: { equals: orgId } }, { status: { equals: 'running' } }] }, limit: 200, depth: 0, overrideAccess: true });
  for (const d of dbs.docs) {
    if (d.providerRef) await provider.stopDatabase(d.providerRef).catch((err) => console.error('[launchpad] suspend db stop failed', d.id, err));
    await payload.update({ collection: 'launchpad-databases', id: d.id, overrideAccess: true, data: { status: 'suspended' } });
  }
  if (failed.length) {
    const { notifyStaff } = await import('@/lib/orders/notify');
    await notifyStaff(payload, 'Launchpad: apps still running after suspension', `These apps could not be stopped (${reason}): ${failed.join(', ')}. Stop them on the server by hand.`).catch(() => undefined);
  }
  const { setDomainsEnabled } = await import('./domains');
  await setDomainsEnabled(payload, orgId, false, reason);
  await audit(payload, { action: 'launchpad.billing_suspended', actorType: 'system', entity: 'organisations', entityId: String(orgId), meta: { reason, apps: apps.docs.length, databases: dbs.docs.length } });
}

/** Restarts what billing suspended (not what staff suspended). */
export async function resumeOrganisation(payload: Payload, orgId: number) {
  const { getProvider } = await import('./provider');
  const provider = getProvider();
  const dbs = await payload.find({ collection: 'launchpad-databases', where: { and: [{ organisation: { equals: orgId } }, { status: { equals: 'suspended' } }] }, limit: 200, depth: 0, overrideAccess: true });
  for (const d of dbs.docs) {
    if (d.providerRef) await provider.startDatabase(d.providerRef).catch((err) => console.error('[launchpad] resume db start failed', d.id, err));
    await payload.update({ collection: 'launchpad-databases', id: d.id, overrideAccess: true, data: { status: 'running' } });
  }
  const apps = await payload.find({ collection: 'launchpad-apps', where: { and: [{ organisation: { equals: orgId } }, { status: { equals: 'suspended' } }, { suspendedBy: { equals: 'billing' } }] }, limit: 500, depth: 0, overrideAccess: true });
  for (const a of apps.docs) {
    if (a.providerRef && a.currentDeployment) await provider.start(a.providerRef).catch((err) => console.error('[launchpad] resume start failed', a.ref, err));
    await payload.update({ collection: 'launchpad-apps', id: a.id, overrideAccess: true, data: { status: a.currentDeployment ? 'live' : 'created', suspendedReason: null, suspendedBy: null } });
  }
  const { setDomainsEnabled } = await import('./domains');
  for (const r of SUSPEND_REASONS) await setDomainsEnabled(payload, orgId, true, r);
  await audit(payload, { action: 'launchpad.billing_resumed', actorType: 'system', entity: 'organisations', entityId: String(orgId), meta: { apps: apps.docs.length, databases: dbs.docs.length } });
}

/** Applies the current allowance: CPU/RAM limits on every app, custom domains on or off. */
export async function applyLimits(payload: Payload, orgId: number) {
  const { getProvider } = await import('./provider');
  const provider = getProvider();
  const ent = await getEntitlements(orgId);
  const apps = await payload.find({ collection: 'launchpad-apps', where: launchpadAppsOf(orgId), limit: 500, depth: 0, overrideAccess: true });
  for (const a of apps.docs) {
    if (a.limits?.cpus === ent.cpus && a.limits?.memoryMb === ent.memoryMb) continue;
    if (a.providerRef) await provider.setResourceLimits(a.providerRef, { cpus: ent.cpus, memoryMb: ent.memoryMb }).catch((err) => console.error('[launchpad] limits failed', a.ref, err));
    await payload.update({ collection: 'launchpad-apps', id: a.id, overrideAccess: true, data: { limits: { cpus: ent.cpus, memoryMb: ent.memoryMb } } });
  }
  const { setDomainsEnabled } = await import('./domains');
  await setDomainsEnabled(payload, orgId, ent.customDomains, 'Not included in your plan');
  return ent;
}

/** Runs the decision for one Launchpad service and carries it out. */
export async function onLaunchpadServiceChange(payload: Payload, service: Service, previous: Service | null) {
  const orgId = idOf(service.organisation);
  const lb = service.launchpadBilling ?? {};
  const notices = { ...((lb.notices ?? {}) as Record<string, boolean>) };
  const cfg = await settings(payload);
  const { actions, patch } = billingDecision({
    status: service.status, prevStatus: previous?.status ?? null,
    planId: service.plan ? idOf(service.plan) : null, prevPlanId: previous?.plan ? idOf(previous.plan) : null,
    graceEndsAt: lb.graceEndsAt, suspendedAt: lb.suspendedAt, deleteAfter: lb.deleteAfter, notices,
    orgSuspended: (service.status === 'active' || service.status === 'provisioning') && !lb.suspendedAt
      ? (await payload.count({ collection: 'launchpad-apps', where: { and: [{ organisation: { equals: orgId } }, { status: { equals: 'suspended' } }, { suspendedBy: { equals: 'billing' } }] }, overrideAccess: true })).totalDocs > 0
      : false,
  }, Date.now(), cfg);
  const reachedPending = !!lb.pendingPlan && !!service.plan && idOf(lb.pendingPlan) === idOf(service.plan);
  if (!actions.length && !Object.keys(patch).length && !reachedPending) return;

  // The new billing state is saved before acting on it: the allowance read below (resume, limits) must already see
  // the suspension lifted, or a customer who just paid would get "nothing included" limits
  if (Object.keys(patch).length) await payload.update({ collection: 'services', id: service.id, overrideAccess: true, context: { skipAudit: true }, data: { launchpadBilling: { ...lb, ...patch } } });
  for (const a of actions) {
    switch (a) {
      case 'resume': await resumeOrganisation(payload, orgId); break;
      case 'suspend': await suspendOrganisation(payload, orgId, service.status === 'cancelled' ? 'Subscription ended' : service.status === 'suspended' ? 'Subscription paused' : 'Payment overdue'); break;
      case 'applyLimits': {
        const ent = await applyLimits(payload, orgId);
        const over = await overLimits(orgId, ent);
        if (over.toRemove.length && !notices[`over-${service.plan ? idOf(service.plan) : 0}`]) {
          await notify(payload, orgId, 'Your Launchpad plan changed', `Your account now uses more than the ${ent.plan} plan includes: please remove ${over.toRemove.join(', ')}. Nothing has been deleted, but you can’t add more until you’re within the plan.`);
          notices[`over-${service.plan ? idOf(service.plan) : 0}`] = true;
        }
        break;
      }
      case 'warnGrace': await notify(payload, orgId, 'Payment failed: your Launchpad apps are still running', `We couldn’t take payment for Launchpad. Your apps keep running until ${new Date(patch.graceEndsAt!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}; after that they’ll be paused until payment is made. Please update your card in Billing & Payments.`); notices.grace = true; break;
      case 'warnSuspended': await notify(payload, orgId, 'Your Launchpad apps are paused', service.status === 'cancelled' ? 'Your Launchpad subscription has ended, so your apps and databases are paused. Your code, settings and data are kept for now; pick a plan to switch them back on.' : 'We still couldn’t take payment, so your Launchpad apps and databases are paused. Nothing has been deleted. They start again automatically as soon as payment goes through.'); notices.suspended = true; break;
      case 'warnResumed': await notify(payload, orgId, 'Your Launchpad apps are running again', 'Thanks: payment went through and your apps and databases have been started again.'); delete notices.grace; delete notices.suspended; break;
      case 'warnDeletion7': await notify(payload, orgId, 'Your Launchpad data will be deleted in 7 days', `Your subscription ended. Your apps’ settings, variables and databases will be deleted after ${new Date((patch.deleteAfter ?? lb.deleteAfter)!).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Pick a plan before then to keep them.`); notices.deletion7 = true; break;
      case 'warnDeletion1': await notify(payload, orgId, 'Last reminder: your Launchpad data will be deleted tomorrow', 'Pick a plan today to keep your apps, variables and databases.'); notices.deletion1 = true; break;
      case 'markEligible': await audit(payload, { action: 'launchpad.data_eligible_for_deletion', actorType: 'system', entity: 'services', entityId: String(service.id), meta: { organisation: orgId } }); notices.eligible = true; break;
      case 'startGrace': case 'scheduleDeletion': break; // recorded via patch below
    }
  }
  await payload.update({ collection: 'services', id: service.id, overrideAccess: true, context: { skipAudit: true }, data: { launchpadBilling: { ...lb, ...patch, notices, ...(reachedPending ? { pendingPlan: null } : {}) } } });
  await audit(payload, { action: 'launchpad.billing_sync', actorType: 'system', entity: 'services', entityId: String(service.id), meta: { status: service.status, actions } });
}

/** Worker tick: grace expiry and retention reminders happen with time, not just on Stripe events. */
export async function billingTick(payload: Payload) {
  const { docs } = await payload.find({ collection: 'services', where: { and: [{ product: { equals: 'launchpad' } }, { status: { in: ['past_due', 'cancelled', 'suspended'] } }] }, limit: 200, depth: 0, overrideAccess: true });
  const { launchpadService } = await import('./entitlements');
  for (const s of docs) {
    // An ended subscription replaced by a newer one: no more grace, suspension or deletion notices from the old one
    const current = await launchpadService(idOf(s.organisation));
    if (current && current.id !== s.id) continue;
    await onLaunchpadServiceChange(payload, s, s).catch((err) => console.error('[launchpad] billing tick failed', s.id, err));
  }
}
