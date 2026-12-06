/**
 * Claiming a Stripe event before handling it, so each event is handled once.
 *
 * The claim is a row in `stripe-events` with a unique event id. Only a claim that already exists means "duplicate
 * delivery, acknowledge it". Any other failure to write the claim (database down, connection lost) is thrown, so the
 * webhook answers 500 and Stripe sends the event again later; treating it as a duplicate would lose the payment.
 */
type ClaimStore = {
  create: (args: { collection: 'stripe-events'; overrideAccess: true; data: { eventId: string; type: string } }) => Promise<{ id: number | string }>;
  find: (args: { collection: 'stripe-events'; where: { eventId: { equals: string } }; limit: 1; depth: 0; overrideAccess: true }) => Promise<{ docs: unknown[] }>;
};

export type Claim = { status: 'claimed'; id: number | string } | { status: 'duplicate' };

export async function claimStripeEvent(store: ClaimStore, event: { id: string; type: string }): Promise<Claim> {
  try {
    const claim = await store.create({ collection: 'stripe-events', overrideAccess: true, data: { eventId: event.id, type: event.type } });
    return { status: 'claimed', id: claim.id };
  } catch (err) {
    const existing = await store.find({ collection: 'stripe-events', where: { eventId: { equals: event.id } }, limit: 1, depth: 0, overrideAccess: true });
    if (existing.docs.length > 0) return { status: 'duplicate' };
    throw err;
  }
}
