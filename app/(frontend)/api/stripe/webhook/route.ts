import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { fulfilCheckoutSession, syncSubscription, upsertInvoice } from '@/lib/billing/fulfil';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';

/**
 * Stripe webhooks. Verifies the signature, handles each event exactly once
 * (recorded in `stripe-events`), and lets Stripe retry if handling fails.
 * Local testing: `stripe listen --forward-to localhost:3000/api/stripe/webhook`
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!isStripeConfigured() || !secret) return NextResponse.json({ error: 'billing not configured' }, { status: 503 });

  const signature = req.headers.get('stripe-signature');
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature ?? '', secret);
  } catch {
    return NextResponse.json({ error: 'invalid signature' }, { status: 400 });
  }

  const payload = await getPayload({ config });

  // Claim the event; a duplicate delivery hits the unique index and is acknowledged without reprocessing
  let claimId: number | string;
  try {
    const claim = await payload.create({ collection: 'stripe-events', overrideAccess: true, data: { eventId: event.id, type: event.type } });
    claimId = claim.id;
  } catch {
    return NextResponse.json({ received: true, duplicate: true });
  }

  try {
    await handle(payload, event);
  } catch (err) {
    payload.logger.error({ err, type: event.type, id: event.id }, 'stripe webhook failed');
    await payload.delete({ collection: 'stripe-events', id: claimId, overrideAccess: true }).catch(() => {}); // let Stripe retry
    return NextResponse.json({ error: 'handler failed' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}

async function handle(payload: Awaited<ReturnType<typeof getPayload>>, event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.metadata?.orderId) {
        // Portal orders (domains, email): payment confirmed → the order engine takes over
        const { fulfilOrderSession } = await import('@/lib/orders/payments');
        await fulfilOrderSession(payload, session.id);
      } else {
        await fulfilCheckoutSession(payload, session.id);
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      await syncSubscription(payload, event.data.object as Stripe.Subscription);
      break;
    case 'invoice.created':
    case 'invoice.finalized':
    case 'invoice.updated':
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.voided':
    case 'invoice.marked_uncollectible': {
      const inv = event.data.object as Stripe.Invoice;
      await upsertInvoice(payload, inv);
      if (event.type === 'invoice.payment_failed') {
        await audit(payload, { action: 'billing.payment_failed', actorType: 'system', entity: 'invoices', entityId: inv.id, meta: { attempt: inv.attempt_count, amountDue: inv.amount_due } });
      }
      break;
    }
    default:
      break; // other events are acknowledged and ignored
  }
}
