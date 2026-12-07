import type { Payload } from 'payload';
import { getStripe } from '../billing/stripe';
import { markOrderPaid } from './engine';

/** A paid Stripe Checkout session for a portal order (metadata.orderId). Safe to call more than once. */
export async function fulfilOrderSession(payload: Payload, sessionId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  const orderId = Number(session.metadata?.orderId);
  if (!orderId) return false;
  if (session.status !== 'complete' || session.payment_status !== 'paid') return false;
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true });
  if (order.stripeCheckoutSessionId && order.stripeCheckoutSessionId !== sessionId) {
    // An older checkout for the same order was paid: accept it once (markOrderPaid ignores repeats)
    payload.logger.warn({ orderId, sessionId }, 'payment from an earlier checkout session');
  }
  const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  // Email plans are subscriptions: remember it so the service can follow renewals and cancellations
  const sub = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  // ...and the invoice that paid this order, so a refund goes back to this payment (not a later renewal's)
  const invoice = typeof session.invoice === 'string' ? session.invoice : session.invoice?.id;
  const link = { ...(sub && order.stripeSubscriptionId !== sub ? { stripeSubscriptionId: sub } : {}), ...(sub && invoice && !order.stripeInvoiceId ? { stripeInvoiceId: invoice } : {}) };
  if (Object.keys(link).length) await payload.update({ collection: 'orders', id: orderId, data: link, overrideAccess: true, depth: 0 });
  return markOrderPaid(payload, orderId, { sessionId, paymentIntentId: pi });
}
