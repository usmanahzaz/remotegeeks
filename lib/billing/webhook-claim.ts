/**
 * Claiming a Stripe event before handling it, so each event is handled once.
 *
 * The claim is a row in `stripe-events` with a unique event id; `handledAt` is set once handling finished.
 *  - no row: the event is new and is ours to handle
 *  - a row with handledAt: a repeat delivery, acknowledged without doing anything
 *  - a row without handledAt, recent: another delivery is being handled right now; Stripe is asked to retry later
 *  - a row without handledAt, older than STALE_MS: the handler that claimed it died mid-way (crash, deploy); we take it over
 * Any other failure to write the claim (database down) is thrown, so the webhook answers 500 and Stripe retries.
 */
export const STALE_MS = 10 * 60_000;

type Row = { id: number | string; handledAt?: string | null; createdAt?: string | null };
type ClaimStore = {
  create: (args: { collection: 'stripe-events'; overrideAccess: true; data: { eventId: string; type: string } }) => Promise<{ id: number | string }>;
  find: (args: { collection: 'stripe-events'; where: { eventId: { equals: string } }; limit: 1; depth: 0; overrideAccess: true }) => Promise<{ docs: unknown[] }>;
};

export type Claim = { status: 'claimed'; id: number | string } | { status: 'duplicate' } | { status: 'busy' };

export async function claimStripeEvent(store: ClaimStore, event: { id: string; type: string }, now = Date.now()): Promise<Claim> {
  try {
    const claim = await store.create({ collection: 'stripe-events', overrideAccess: true, data: { eventId: event.id, type: event.type } });
    return { status: 'claimed', id: claim.id };
  } catch (err) {
    const existing = (await store.find({ collection: 'stripe-events', where: { eventId: { equals: event.id } }, limit: 1, depth: 0, overrideAccess: true })).docs[0] as Row | undefined;
    if (!existing) throw err;
    if (existing.handledAt) return { status: 'duplicate' };
    const age = existing.createdAt ? now - new Date(existing.createdAt).getTime() : Infinity;
    return age > STALE_MS ? { status: 'claimed', id: existing.id } : { status: 'busy' };
  }
}
