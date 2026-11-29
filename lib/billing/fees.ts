import type { Payload } from 'payload';
import type Stripe from 'stripe';
import { getStripe, isStripeConfigured } from './stripe';

/**
 * Card processing fees for profit reporting: Stripe's actual fee from the charge's balance transaction,
 * split across the order's items by amount. Best effort — a missing fee never blocks an order.
 */
type Bt = Stripe.BalanceTransaction | string | null | undefined;
const feeOf = (bt: Bt) => (bt && typeof bt === 'object' ? bt.fee : null);

async function chargeFee(stripe: Stripe, ids: { paymentIntentId?: string | null; invoiceId?: string | null; sessionId?: string | null }): Promise<number | null> {
  const fromPi = async (id: string) => {
    const pi = await stripe.paymentIntents.retrieve(id, { expand: ['latest_charge.balance_transaction'] });
    const ch = pi.latest_charge;
    return ch && typeof ch === 'object' ? feeOf(ch.balance_transaction as Bt) : null;
  };
  if (ids.paymentIntentId) return fromPi(ids.paymentIntentId);
  let invoiceId = ids.invoiceId ?? null;
  if (!invoiceId && ids.sessionId) {
    const s = await stripe.checkout.sessions.retrieve(ids.sessionId);
    if (typeof s.payment_intent === 'string') return fromPi(s.payment_intent);
    invoiceId = typeof s.invoice === 'string' ? s.invoice : s.invoice?.id ?? null;
  }
  if (invoiceId) {
    // Newer API versions list invoice payments; older ones have invoice.payment_intent / invoice.charge
    const inv = (await stripe.invoices.retrieve(invoiceId, { expand: ['payments'] }).catch(() => stripe.invoices.retrieve(invoiceId!))) as unknown as {
      payments?: { data?: { payment?: { payment_intent?: string | { id: string } } }[] };
      payment_intent?: string | { id: string } | null;
    };
    const p = inv.payments?.data?.[0]?.payment?.payment_intent ?? inv.payment_intent;
    const piId = typeof p === 'string' ? p : p?.id;
    if (piId) return fromPi(piId);
  }
  return null;
}

export async function recordOrderFees(payload: Payload, orderId: number) {
  if (!isStripeConfigured()) return;
  try {
    const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true });
    const cents = await chargeFee(getStripe(), { paymentIntentId: order.stripePaymentIntentId, invoiceId: order.stripeInvoiceId, sessionId: order.stripeCheckoutSessionId });
    if (cents == null) return;
    const { docs } = await payload.find({ collection: 'order-items', where: { order: { equals: orderId } }, limit: 100, depth: 0, overrideAccess: true });
    const total = docs.reduce((s, i) => s + (i.amount ?? 0), 0);
    if (!total) return;
    for (const i of docs) {
      const share = Math.round(((cents / 100) * ((i.amount ?? 0) / total)) * 100) / 100;
      await payload.update({ collection: 'order-items', id: i.id, data: { paymentFee: share }, overrideAccess: true, depth: 0, context: { skipAudit: true } });
    }
  } catch (err) {
    console.warn(`[billing] processing fee for order ${orderId} not recorded: ${err instanceof Error ? err.message : String(err)}`);
  }
}
