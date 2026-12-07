import type Stripe from 'stripe';

/**
 * Changing the number of mailboxes or Workspace users on a subscription, paid before the supplier is asked.
 *
 *  - More seats: Stripe invoices the prorated difference straight away and charges the saved card
 *    (`always_invoice` + `error_if_incomplete`). If the card fails, Stripe leaves the subscription as it was and we
 *    stop: nothing is bought from the supplier.
 *  - Fewer seats: unused time is credited to the next invoice (`create_prorations`).
 *  - If the supplier then refuses, the quantity goes back with prorations, so the customer is credited for what was
 *    just charged instead of paying for seats they didn't get.
 */
export type SeatChange = { previous: number; itemId: string } | null;

export const seatProration = (from: number, to: number) =>
  to > from
    ? ({ proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' } as const)
    : ({ proration_behavior: 'create_prorations' } as const);

export async function chargeSeatChange(stripe: Stripe, subscriptionId: string, seats: number, fallbackQuantity: number): Promise<SeatChange> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const item = sub.items.data[0];
  const previous = item.quantity ?? fallbackQuantity;
  await stripe.subscriptionItems.update(item.id, { quantity: seats, ...seatProration(previous, seats) });
  return { previous, itemId: item.id };
}

/** Puts the quantity back after the supplier refused, crediting anything that was charged for the change. */
export async function undoSeatChange(stripe: Stripe, change: SeatChange) {
  if (!change) return;
  await stripe.subscriptionItems.update(change.itemId, { quantity: change.previous, proration_behavior: 'create_prorations' });
}

/** The customer-facing reason a seat change couldn't be paid for. */
export function seatPaymentError(err: unknown): string {
  const e = err as { type?: string; code?: string; message?: string };
  if (e?.type === 'StripeCardError' || e?.code === 'card_declined' || /declined|insufficient|payment/i.test(e?.message ?? ''))
    return 'Your card was declined, so nothing changed. Update your card on the Billing page and try again.';
  return 'We couldn’t take the payment for the extra seats, so nothing changed. Please try again in a moment.';
}
