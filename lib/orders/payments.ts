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
  if (order.stripeCheckoutSessionId && order.stripeCheckoutSessionId !== sessionId) throw new Error(`Session ${sessionId} does not belong to order ${orderId}`);
  const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
  return markOrderPaid(payload, orderId, { sessionId, paymentIntentId: pi });
}
