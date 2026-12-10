import 'server-only';
import type { Payload } from 'payload';
import type Stripe from 'stripe';
import type { Plan, Service } from '@/cms/payload-types';
import { audit } from '@/cms/audit';
import { creditBalance, creditPools } from './credits';

/**
 * RemoteGeeks Build plans: monthly messages and what the account may do (live sites, code, database, own domain).
 * The plans live in the CMS (product "build", see cms/collections/Plans.ts); a Stripe subscription becomes a
 * "services" row like every other product, and each paid invoice adds that month's messages to the credit ledger.
 * Unused monthly messages don't carry over: they expire when the next month's arrive, or when the plan ends.
 */

const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/* ---------- What an account may do ---------- */

export type BuildEntitlements = {
  /** The plan's slug and name, or null without a plan */
  plan: { id: number; slug: string; name: string; monthlyPrice: number } | null;
  /** active: paid up; grace: payment overdue (messages already granted still work); none: no plan */
  state: 'active' | 'grace' | 'none';
  serviceId: number | null;
  /** When the current paid month ends (the hidden cost ceiling resets then), or null without a plan */
  periodEnd: string | null;
  messages: number;
  /** Infinity = unlimited (fair use) */
  liveSites: number;
  code: boolean;
  database: boolean;
  customDomain: boolean;
  badge: boolean;
  /** Hidden monthly ceiling on real AI cost, in millionths of a dollar (0 = none set) */
  costCapMicros: number;
};

const NONE: Omit<BuildEntitlements, 'plan' | 'state' | 'serviceId' | 'periodEnd'> = { messages: 0, liveSites: 0, code: false, database: false, customDomain: false, badge: true, costCapMicros: 0 };

/** The organisation's current Build subscription (newest first; ended ones ignored). */
export async function buildService(payload: Payload, organisationId: number): Promise<Service | null> {
  const { docs } = await payload.find({
    collection: 'services',
    where: { and: [{ organisation: { equals: organisationId } }, { product: { equals: 'build' } }, { status: { in: ['active', 'provisioning', 'past_due', 'pending_payment'] } }] },
    sort: '-createdAt', limit: 1, depth: 1, overrideAccess: true,
  });
  return docs[0] ?? null;
}

export function allowanceOf(plan: Plan): Omit<BuildEntitlements, 'plan' | 'state' | 'serviceId' | 'periodEnd'> {
  const b = plan.build ?? {};
  return {
    messages: b.messages ?? 0,
    liveSites: b.liveSites === 0 ? Infinity : b.liveSites ?? 1,
    code: !!b.code, database: !!b.database, customDomain: !!b.customDomain, badge: b.badge !== false,
    costCapMicros: Math.round((b.costCapUsd ?? 0) * 1_000_000),
  };
}

export async function buildEntitlements(payload: Payload, organisationId: number): Promise<BuildEntitlements> {
  const service = await buildService(payload, organisationId);
  const plan = service && typeof service.plan === 'object' && service.plan ? service.plan : null;
  if (!service || !plan || service.status === 'pending_payment') return { plan: null, state: 'none', serviceId: null, periodEnd: null, ...NONE };
  return {
    plan: { id: plan.id, slug: plan.slug, name: plan.name, monthlyPrice: plan.monthlyPrice },
    state: service.status === 'past_due' ? 'grace' : 'active',
    serviceId: service.id,
    periodEnd: service.currentPeriodEnd ?? null,
    ...allowanceOf(plan),
  };
}

/* ---------- Monthly messages ---------- */

const GRANTED_ON = ['subscription_create', 'subscription_cycle'];

async function addEntry(payload: Payload, data: { organisation: number; kind: 'grant' | 'topup' | 'expire' | 'adjust'; amount: number; reason: string; period: string; ref: string }) {
  try {
    await payload.create({ collection: 'build-credits', overrideAccess: true, data });
    return true;
  } catch (err) {
    // Already added (the same invoice from the webhook and from the checkout return page): fine
    const dup = await payload.count({ collection: 'build-credits', where: { ref: { equals: data.ref } }, overrideAccess: true });
    if (dup.totalDocs) return false;
    throw err;
  }
}

/** Takes away messages left over: at a new month only the plan's (top-ups are kept); when the plan ends, all. */
async function expireLeftover(payload: Payload, organisationId: number, ref: string, period: string, reason: string, planOnly = false) {
  const left = planOnly ? (await creditPools(payload, organisationId)).plan : await creditBalance(payload, organisationId);
  if (left > 0) await addEntry(payload, { organisation: organisationId, kind: 'expire', amount: -left, reason, period, ref });
}

/* ---------- Top-ups ---------- */

/**
 * A paid top-up checkout adds its messages, once (called from the return page and from the Stripe webhook).
 * Returns the organisation it was for, or null if the session isn't a paid top-up.
 */
export async function fulfilTopUp(payload: Payload, session: Stripe.Checkout.Session): Promise<number | null> {
  const meta = session.metadata ?? {};
  if (meta.product !== 'build-topup' || session.mode !== 'payment') return null;
  if (session.status !== 'complete' || session.payment_status !== 'paid') return null;
  const organisationId = Number(meta.organisationId);
  const messages = Number(meta.messages);
  if (!Number.isInteger(organisationId) || organisationId < 1 || !Number.isInteger(messages) || messages < 1) throw new Error(`Top-up session ${session.id} has bad metadata`);
  // Staging and local share one Stripe test account, so a session can come from another copy of the site: only an
  // account whose Stripe customer paid gets the messages (never a different account with the same number)
  const org = await payload.findByID({ collection: 'organisations', id: organisationId, depth: 0, overrideAccess: true }).catch(() => null);
  const paidBy = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  if (!org || !paidBy || org.stripeCustomerId !== paidBy) {
    payload.logger.warn(`[build] top-up ${session.id} ignored: it was paid by a Stripe customer that isn't account ${organisationId}'s here`);
    return null;
  }
  const added = await addEntry(payload, { organisation: organisationId, kind: 'topup', amount: messages, reason: `Top-up: ${messages} messages`, period: new Date().toISOString().slice(0, 7), ref: `topup:${session.id}` });
  if (added) await audit(payload, { action: 'build.topup_added', actorType: 'system', entity: 'organisations', entityId: String(organisationId), meta: { messages, session: session.id, amount: session.amount_total } });
  return organisationId;
}

/**
 * A paid Build invoice adds the month's messages: the first one when the plan starts, then one each month. Safe to
 * call more than once for the same invoice. Called from the Stripe webhook and from the checkout return page.
 */
export async function grantForInvoice(payload: Payload, inv: Stripe.Invoice, service?: Service | null): Promise<void> {
  if (inv.status !== 'paid' || !inv.id || !GRANTED_ON.includes(inv.billing_reason ?? '')) return;
  const svc = service ?? null;
  if (!svc || svc.product !== 'build') return;
  const plan = typeof svc.plan === 'object' && svc.plan ? svc.plan : await payload.findByID({ collection: 'plans', id: idOf(svc.plan), depth: 0, overrideAccess: true }).catch(() => null);
  if (!plan) return;
  const organisationId = idOf(svc.organisation);
  const already = await payload.count({ collection: 'build-credits', where: { ref: { equals: `invoice:${inv.id}` } }, overrideAccess: true });
  if (already.totalDocs) return;
  const period = new Date(((inv.period_end || inv.created) ?? Date.now() / 1000) * 1000).toISOString().slice(0, 7);
  if (inv.billing_reason === 'subscription_cycle') await expireLeftover(payload, organisationId, `expire:${inv.id}`, period, 'Unused messages from last month', true);
  const { messages } = allowanceOf(plan);
  if (messages > 0 && (await addEntry(payload, { organisation: organisationId, kind: 'grant', amount: messages, reason: `${plan.name} plan: ${messages} messages`, period, ref: `invoice:${inv.id}` }))) {
    await audit(payload, { action: 'build.messages_granted', actorType: 'system', entity: 'services', entityId: String(svc.id), meta: { plan: plan.slug, messages, invoice: inv.id } });
  }
}

/**
 * The Build service changed (from the Stripe subscription): an upgrade adds the difference in messages for the rest of
 * the month; a plan that ended takes the remaining messages away.
 */
export async function onBuildServiceChange(payload: Payload, service: Service, previous: Service | null): Promise<void> {
  const organisationId = idOf(service.organisation);
  const period = new Date().toISOString().slice(0, 7);
  if (service.status === 'cancelled' && previous && previous.status !== 'cancelled') {
    await expireLeftover(payload, organisationId, `ended:${service.id}:${service.updatedAt}`, period, 'Plan ended');
    return;
  }
  const before = previous?.plan ? idOf(previous.plan) : null;
  const after = service.plan ? idOf(service.plan) : null;
  if (!before || !after || before === after) return;
  const [oldPlan, newPlan] = await Promise.all([
    payload.findByID({ collection: 'plans', id: before, depth: 0, overrideAccess: true }).catch(() => null),
    payload.findByID({ collection: 'plans', id: after, depth: 0, overrideAccess: true }).catch(() => null),
  ]);
  if (!oldPlan || !newPlan) return;
  // Own domains on Geekie sites follow the Geekie plan (Launchpad's plan doesn't touch them)
  if (allowanceOf(newPlan).customDomain !== allowanceOf(oldPlan).customDomain) {
    const { setBuildSiteDomainsEnabled } = await import('@/lib/launchpad/domains');
    await setBuildSiteDomainsEnabled(payload, organisationId, allowanceOf(newPlan).customDomain, 'Not included in your Geekie plan');
  }
  const extra = allowanceOf(newPlan).messages - allowanceOf(oldPlan).messages;
  if (extra > 0) await addEntry(payload, { organisation: organisationId, kind: 'grant', amount: extra, reason: `Upgraded to ${newPlan.name}: ${extra} more messages this month`, period, ref: `upgrade:${service.id}:${after}:${service.currentPeriodEnd ?? period}` });
}
