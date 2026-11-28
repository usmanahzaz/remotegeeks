import type { Payload, PayloadRequest } from 'payload';
import type Stripe from 'stripe';
import { audit, actorFrom } from '../../cms/audit';
import { refundHtml } from '../../cms/emails';
import { getStripe, isStripeConfigured, toCents } from './stripe';
import { notifyCustomer } from './notify';
import { refreshOrderStatus } from '../orders/engine';
import type { OrderItem } from '@/cms/payload-types';

/**
 * Refund one order item (staff tick "Refund now" in the admin). Refunds go back through Stripe to the
 * card that paid; without Stripe (test mode) the item is just marked refunded. Never refunds more than paid.
 */
export async function refundItem(payload: Payload, item: OrderItem, req?: PayloadRequest): Promise<{ ok: true; amount: number } | { error: string }> {
  if (item.refund?.refundedAt) return { error: 'Already refunded' };
  if (item.status === 'awaiting_payment' || item.status === 'cancelled') return { error: 'This item was never paid' };
  const amount = Math.round((item.refund?.amount ?? item.amount) * 100) / 100;
  if (!(amount > 0) || amount > item.amount) return { error: `Refund must be between $0.01 and $${item.amount.toFixed(2)}` };

  const order = await payload.findByID({ collection: 'orders', id: item.order as number, depth: 0, overrideAccess: true, req });
  let stripeRefundId: string | undefined;
  if (isStripeConfigured()) {
    const stripe = getStripe();
    let paymentIntent = order.stripePaymentIntentId ?? undefined;
    if (!paymentIntent && order.stripeSubscriptionId) {
      // Email plans: refund the subscription's latest invoice payment
      const sub = await stripe.subscriptions.retrieve(order.stripeSubscriptionId, { expand: ['latest_invoice.payment_intent'] });
      const inv = sub.latest_invoice as (Stripe.Invoice & { payment_intent?: string | Stripe.PaymentIntent }) | null;
      paymentIntent = typeof inv?.payment_intent === 'string' ? inv.payment_intent : inv?.payment_intent?.id;
    }
    if (!paymentIntent) return { error: 'No Stripe payment found for this order' };
    const refund = await stripe.refunds.create(
      { payment_intent: paymentIntent, amount: toCents(amount), reason: 'requested_by_customer', metadata: { orderId: String(order.id), orderItemId: String(item.id) } },
      { idempotencyKey: `refund-item-${item.id}` },
    );
    stripeRefundId = refund.id;
  } else if (process.env.ALLOW_MOCK_SUPPLIER !== 'true') {
    return { error: 'Stripe is not configured' };
  }

  const now = new Date().toISOString();
  await payload.update({
    collection: 'order-items', id: item.id, overrideAccess: true, depth: 0, req, context: { skipAudit: true, skipRefund: true },
    data: { status: amount >= item.amount ? 'refunded' : item.status, nextAttemptAt: null, refund: { ...item.refund, requested: false, refundedAmount: amount, refundedAt: now, stripeRefundId } },
  });
  await audit(payload, { action: 'billing.refund', entity: 'order-items', entityId: String(item.id), meta: { amount, order: order.reference, stripeRefundId, test: !stripeRefundId }, ...actorFrom(req) });
  await refreshOrderStatus(payload, order.id);
  await notifyCustomer(payload, item.organisation as number, `Refund for ${item.label}`, refundHtml(item.label, amount));
  return { ok: true, amount };
}
