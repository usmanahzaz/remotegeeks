import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { fulfilCheckoutSession, syncSubscription, upsertInvoice } from '@/lib/billing/fulfil';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';
import { claimStripeEvent } from '@/lib/billing/webhook-claim';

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

  // Claim the event; a duplicate delivery finds the existing claim and is acknowledged without reprocessing.
  // Any other failure (database unavailable) answers 500 so Stripe retries instead of the event being lost.
  let claimId: number | string;
  try {
    const claim = await claimStripeEvent(payload as never, event);
    if (claim.status === 'duplicate') return NextResponse.json({ received: true, duplicate: true });
    if (claim.status === 'busy') return NextResponse.json({ error: 'already being handled' }, { status: 409 }); // Stripe retries later
    claimId = claim.id;
  } catch (err) {
    payload.logger.error({ err, type: event.type, id: event.id }, 'stripe webhook: could not record the event');
    return NextResponse.json({ error: 'could not record event' }, { status: 500 });
  }

  try {
    await handle(payload, event);
  } catch (err) {
    payload.logger.error({ err, type: event.type, id: event.id }, 'stripe webhook failed');
    await payload.delete({ collection: 'stripe-events', id: claimId, overrideAccess: true }).catch(() => {}); // let Stripe retry
    return NextResponse.json({ error: 'handler failed' }, { status: 500 });
  }
  await payload.update({ collection: 'stripe-events', id: claimId, overrideAccess: true, data: { handledAt: new Date().toISOString() } as never }).catch((err) => payload.logger.error({ err, id: event.id }, 'stripe webhook: could not mark event handled'));
  return NextResponse.json({ received: true });
}

async function handle(payload: Awaited<ReturnType<typeof getPayload>>, event: Stripe.Event) {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === 'setup') {
        // A card added after a declined payment ("Use another card"): make it the default; nothing was bought
        const { applyNewCard, isNewCardSession } = await import('@/lib/billing/new-card');
        if (isNewCardSession(session)) await applyNewCard(session.id);
      } else if (session.metadata?.orderId) {
        // Portal orders (domains, email): payment confirmed → the order engine takes over
        const { fulfilOrderSession } = await import('@/lib/orders/payments');
        await fulfilOrderSession(payload, session.id);
      } else if (session.metadata?.product === 'build-topup') {
        // RemoteGeeks Build extra messages (one-off payment)
        const { fulfilTopUp } = await import('@/lib/build/plans');
        await fulfilTopUp(payload, await getStripe().checkout.sessions.retrieve(session.id));
      } else {
        await fulfilCheckoutSession(payload, session.id);
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      // Events can arrive late or out of order: always apply the subscription as it is now, not as the event saw it
      const seen = event.data.object as Stripe.Subscription;
      const current = await getStripe().subscriptions.retrieve(seen.id).catch((err) => {
        if ((err as { code?: string }).code === 'resource_missing') return seen; // deleted for good: the event is the last word
        throw err; // Stripe unreachable: let Stripe retry the event
      });
      await syncSubscription(payload, current);
      break;
    }
    case 'invoice.created':
    case 'invoice.finalized':
    case 'invoice.updated':
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.voided':
    case 'invoice.marked_uncollectible': {
      const seenInv = event.data.object as Stripe.Invoice;
      // The invoice as it is now (a late "created" event must not turn a paid invoice back into a draft)
      const inv = seenInv.id ? await getStripe().invoices.retrieve(seenInv.id) : seenInv;
      await upsertInvoice(payload, inv);
      const subId = (inv as unknown as { subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } }).subscription;
      const subscription = typeof subId === 'string' ? subId : subId?.id ?? (inv as unknown as { parent?: { subscription_details?: { subscription?: string } } }).parent?.subscription_details?.subscription;
      const service = subscription
        ? (await payload.find({ collection: 'services', where: { stripeSubscriptionId: { equals: subscription } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
        : undefined;
      if (event.type === 'invoice.payment_failed') {
        await audit(payload, { action: 'billing.payment_failed', actorType: 'system', entity: 'invoices', entityId: inv.id, meta: { attempt: inv.attempt_count, amountDue: inv.amount_due } });
        if (service) {
          const { notifyCustomer } = await import('@/lib/billing/notify');
          const { paymentFailedHtml } = await import('@/cms/emails');
          await notifyCustomer(payload, service.organisation as number, `Payment failed for ${service.label}`, paymentFailedHtml(service.label, inv.hosted_invoice_url));
        }
      }
      // RemoteGeeks Build: a paid month adds that month's messages
      if (event.type === 'invoice.paid' && service?.product === 'build') await (await import('@/lib/build/plans')).grantForInvoice(payload, inv, service);
      // A subscription period was paid: renew the email plan at the supplier
      if (event.type === 'invoice.paid' && (service?.product === 'email' || service?.product === 'workspace') && inv.billing_reason === 'subscription_cycle') {
        const { renewEmailService } = await import('@/lib/billing/renewals');
        await renewEmailService(payload, service, { stripeInvoiceId: inv.id, amount: (inv.amount_paid ?? 0) / 100 });
      }
      break;
    }
    case 'payment_intent.succeeded': {
      // Renewals charged off-session (or confirmed later by the customer's bank)
      const pi = event.data.object as Stripe.PaymentIntent;
      if (pi.metadata?.orderId) {
        const { markOrderPaid } = await import('@/lib/orders/engine');
        await markOrderPaid(payload, Number(pi.metadata.orderId), { paymentIntentId: pi.id });
        if (pi.metadata.taxCalculation) {
          // A renewal the bank confirmed later: record its tax (a repeat of one already recorded is refused, which is fine)
          await getStripe().tax.transactions.createFromCalculation({ calculation: pi.metadata.taxCalculation, reference: `renewal-order-${pi.metadata.orderId}` }).catch(() => undefined);
        }
      }
      break;
    }
    default:
      break; // other events are acknowledged and ignored
  }
}
