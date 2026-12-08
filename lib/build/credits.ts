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
