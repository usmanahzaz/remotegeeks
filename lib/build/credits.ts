import 'server-only';
import type { Payload } from 'payload';

/**
 * Build credits: every message that builds or changes something uses one. The balance is the sum of the ledger
 * (build-credits). Plans add their monthly allowance with a "grant" row (payments come in the next step).
 * On staging and local, a new account gets test credits so the builder can be tried without paying.
 */

const isLive = () => (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() === 'live';
export const TEST_CREDITS = 25;
const month = () => new Date().toISOString().slice(0, 7);

export async function creditBalance(payload: Payload, organisationId: number): Promise<number> {
  const { docs } = await payload.find({ collection: 'build-credits', where: { organisation: { equals: organisationId } }, limit: 5000, depth: 0, pagination: false, overrideAccess: true, select: { amount: true } });
  return docs.reduce((n, d) => n + (d.amount ?? 0), 0);
}

/** Staging and local only: the first visit to the builder adds test credits once. */
export async function ensureTestCredits(payload: Payload, organisationId: number) {
  if (isLive()) return;
  const { totalDocs } = await payload.count({ collection: 'build-credits', where: { organisation: { equals: organisationId } }, overrideAccess: true });
  if (totalDocs === 0) await payload.create({ collection: 'build-credits', overrideAccess: true, data: { organisation: organisationId, kind: 'grant', amount: TEST_CREDITS, reason: 'Test credits (staging)', period: month() } });
}

export async function spendCredits(payload: Payload, a: { organisationId: number; amount: number; messageId: number; reason: string }) {
  if (a.amount <= 0) return;
  await payload.create({ collection: 'build-credits', overrideAccess: true, data: { organisation: a.organisationId, kind: 'spend', amount: -a.amount, reason: a.reason.slice(0, 120), message: a.messageId, period: month() } });
}

/**
 * The balance split in two: plan messages (reset each month) and top-up messages (kept while the plan lasts).
 * Messages are used from the plan first, then from top-ups; anything taken away (an expiry, a staff adjustment)
 * also comes off the plan first. `topupUsedSince`: top-up messages used since that moment.
 */
export async function creditPools(payload: Payload, organisationId: number, since?: Date): Promise<{ plan: number; topup: number; topupUsedSince: number }> {
  const { docs } = await payload.find({ collection: 'build-credits', where: { organisation: { equals: organisationId } }, sort: ['createdAt', 'id'], limit: 10000, depth: 0, pagination: false, overrideAccess: true, select: { amount: true, kind: true, createdAt: true } });
  let plan = 0;
  let topup = 0;
  let topupUsedSince = 0;
  for (const d of docs) {
    const amount = d.amount ?? 0;
    if (amount >= 0) {
      if (d.kind === 'topup') topup += amount;
      else plan += amount;
      continue;
    }
    const take = -amount;
    const fromPlan = Math.min(Math.max(plan, 0), take);
    plan -= fromPlan;
    const fromTopup = Math.min(topup, take - fromPlan);
    topup -= fromTopup;
    plan -= take - fromPlan - fromTopup; // more than there was: shows as a debt on the plan side
    if (d.kind === 'spend' && since && new Date(d.createdAt) >= since) topupUsedSince += fromTopup;
  }
  return { plan, topup, topupUsedSince };
}
