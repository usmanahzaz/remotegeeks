import type { Payload } from 'payload';
import type Stripe from 'stripe';
import { ensureStripeCustomer } from '../billing/fulfil';
import { automaticTax, checkoutReturn, checkoutUrl, CURRENCY, getStripe, isStripeConfigured, toCents } from '../billing/stripe';
import { markOrderPaid } from './engine';
import type { Order, OrderItem, Organisation } from '@/cms/payload-types';

/**
 * Starting payment for an order, shared by checkout, "Pay now" on unpaid orders, and renewals.
 *  - one-off items (domains): Stripe Checkout in payment mode, card saved for renewals, invoice PDF issued
 *  - email plans: Stripe Checkout in subscription mode (quantity = mailboxes)
 *  - no Stripe: test payment where the mock supplier is allowed (local, staging), otherwise refused
 */
/**
 * Free "test payments" (no card) only where nothing real can be bought: the mock supplier is allowed, Stripe isn't set
 * up, and this is not the live site. A misconfigured live site refuses payment instead of giving orders away.
 */
export const testPaymentsAllowed = () =>
  process.env.ALLOW_MOCK_SUPPLIER === 'true' && !isStripeConfigured() && (process.env.RAILWAY_ENVIRONMENT_NAME ?? '').toLowerCase() !== 'live';

export type PaymentStart = { url: string } | { error: string };

const label = (i: OrderItem) =>
  i.kind === 'domain_transfer' ? `${i.label} — transfer (includes 1 year)`
  : i.kind === 'domain_renew' ? `${i.label} — renewal, ${i.years ?? 1} year${(i.years ?? 1) > 1 ? 's' : ''}`
  : i.kind === 'email_new' ? `Premium Email (${i.label})`
  : i.kind === 'workspace_new' ? `Google Workspace (${i.label})`
  : `${i.label} — registration, ${i.years ?? 1} year${(i.years ?? 1) > 1 ? 's' : ''}`;

export async function startOrderPayment(payload: Payload, order: Order, items: OrderItem[], org: Organisation, origin: string): Promise<PaymentStart> {
  const orderUrl = `/panel/orders/${order.reference}`;
  if (isStripeConfigured()) {
    const stripe = getStripe();
    const customer = await ensureStripeCustomer(payload, org);
    const email = items.find((i) => i.kind === 'email_new' || i.kind === 'workspace_new');
    let params: Stripe.Checkout.SessionCreateParams;
    if (email) {
      const d = (email.details ?? {}) as { interval?: 'month' | 'year'; planName?: string; intro?: { percent: number; months: number }; regularUnit?: number };
      const seats = email.quantity ?? 1;
      // Intro offer: bill the regular price with a coupon for the first N months, so renewal at full price is automatic
      const intro = d.intro && (d.interval ?? 'month') === 'month' && d.regularUnit ? d.intro : null;
      const unitAmount = intro ? toCents(d.regularUnit!) : toCents(email.amount / seats);
      const discounts = intro ? [{ coupon: await introCoupon(stripe, intro.percent, intro.months) }] : undefined;
      params = {
        mode: 'subscription',
        customer,
        line_items: [{ quantity: seats, price_data: { currency: CURRENCY, unit_amount: unitAmount, tax_behavior: 'exclusive', recurring: { interval: d.interval ?? 'month' }, product_data: { name: `${email.kind === 'workspace_new' ? 'Google Workspace' : 'Premium Email'}${d.planName ? ` — ${d.planName}` : ''} (${email.label})`, ...(automaticTax() ? { tax_code: 'txcd_10000000' } : {}) } } }],
        subscription_data: { metadata: { orderId: String(order.id), domain: email.label } },
        ...(discounts ? { discounts } : {}),
      };
    } else {
      params = {
        mode: 'payment',
        customer,
        line_items: items.map((i) => ({ quantity: 1, price_data: { currency: CURRENCY, unit_amount: toCents(i.amount), tax_behavior: 'exclusive', product_data: { name: label(i), ...(automaticTax() ? { tax_code: 'txcd_10000000' } : {}) } } })),
        payment_intent_data: { metadata: { orderId: String(order.id) }, setup_future_usage: 'off_session' }, // keep the card for renewals
        invoice_creation: { enabled: true, invoice_data: { metadata: { orderId: String(order.id) }, description: `Order ${order.reference}` } },
      };
    }
    // A previous unpaid checkout for this order must not stay payable
    if (order.stripeCheckoutSessionId) await stripe.checkout.sessions.expire(order.stripeCheckoutSessionId).catch(() => {});
    const session = await stripe.checkout.sessions.create({
      ...params,
      // Tax on domains and email the same way as on plans and Launchpad (Stripe Tax; the address decides the rate)
      automatic_tax: { enabled: automaticTax() },
      ...(automaticTax() ? { billing_address_collection: 'required' as const, customer_update: { address: 'auto' as const, name: 'auto' as const } } : {}),
      metadata: { orderId: String(order.id), organisationId: String(org.id) },
      ...checkoutReturn(`${origin}${orderUrl}?paid=1`, `${origin}${orderUrl}?cancelled=1`),
    });
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { stripeCheckoutSessionId: session.id } });
    return { url: checkoutUrl(session, `${orderUrl}?cancelled=1`) };
  }
  if (testPaymentsAllowed()) {
    await markOrderPaid(payload, order.id);
    await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { staffNotes: 'Test payment — no card was charged (Stripe not configured)' } });
    return { url: `${orderUrl}?paid=test` };
  }
  return { error: 'Online payments aren’t set up yet. Please contact us to complete this order.' };
}

/**
 * Renewals: charge the organisation's saved card without the customer present.
 * Returns 'paid', 'test' (no Stripe, test mode), or a reason it couldn't be charged.
 */
export async function chargeSavedCard(payload: Payload, order: Order, org: Organisation): Promise<'paid' | 'test' | { failed: string }> {
  if (!isStripeConfigured()) {
    if (testPaymentsAllowed()) {
      await markOrderPaid(payload, order.id);
      await payload.update({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0, data: { staffNotes: 'Test renewal — no card was charged (Stripe not configured)' } });
      return 'test';
    }
    return { failed: 'Online payments are not set up' };
  }
  if (!org.stripeCustomerId) return { failed: 'No saved card' };
  const stripe = getStripe();
  const cust = (await stripe.customers.retrieve(org.stripeCustomerId)) as Stripe.Customer;
  const dpm = cust.invoice_settings?.default_payment_method;
  const pm = (typeof dpm === 'string' ? dpm : dpm?.id) ?? (await stripe.paymentMethods.list({ customer: org.stripeCustomerId, type: 'card', limit: 1 })).data[0]?.id;
  if (!pm) return { failed: 'No saved card' };
  // Tax, the same way checkout adds it: Stripe Tax works it out from the customer's saved billing address
  const net = toCents(order.total);
  const taxed = await renewalTax(stripe, payload, order, org.stripeCustomerId, net);
  try {
    const pi = await stripe.paymentIntents.create(
      {
        amount: taxed?.total ?? net,
        currency: CURRENCY,
        customer: org.stripeCustomerId,
        payment_method: pm,
        off_session: true,
        confirm: true,
        description: `Renewal — order ${order.reference}`,
        metadata: { orderId: String(order.id), ...(taxed ? { tax: String(taxed.tax), taxCalculation: taxed.id } : {}) },
      },
      { idempotencyKey: `renewal-${order.id}-${taxed?.total ?? net}` }, // never charged twice for the same order and amount
    );
    if (pi.status === 'succeeded') {
      if (taxed) {
        // Recorded with Stripe Tax so it appears in the tax reports (a repeat for the same order is refused, which is fine)
        await stripe.tax.transactions
          .createFromCalculation({ calculation: taxed.id, reference: `renewal-order-${order.id}`, metadata: { orderId: String(order.id), paymentIntent: pi.id } })
          .catch((err) => payload.logger.warn({ err, order: order.reference }, 'renewal: could not record the tax transaction'));
      }
      await markOrderPaid(payload, order.id, { paymentIntentId: pi.id });
      return 'paid';
    }
    return { failed: pi.status === 'requires_action' ? 'Your bank needs you to confirm this payment' : `Payment ${pi.status}` };
  } catch (err) {
    const e = err as { code?: string; message?: string };
    return { failed: e.code === 'authentication_required' ? 'Your bank needs you to confirm this payment' : e.message ?? 'Card was declined' };
  }
}

/**
 * The tax on a renewal, from Stripe Tax and the customer's saved billing address. Null when automatic tax is off,
 * or when it can't be worked out (no address on file, Stripe Tax unavailable): the renewal is then charged without
 * tax rather than failing, and the reason is logged for staff.
 */
async function renewalTax(stripe: Stripe, payload: Payload, order: Order, customer: string, net: number): Promise<{ id: string; tax: number; total: number } | null> {
  if (!automaticTax() || net <= 0) return null;
  try {
    const calc = await stripe.tax.calculations.create({
      currency: CURRENCY,
      customer,
      line_items: [{ amount: net, reference: `order-${order.reference}`, tax_behavior: 'exclusive', tax_code: 'txcd_10000000' }],
    });
    if (!calc.id) return null;
    return { id: calc.id, tax: calc.tax_amount_exclusive, total: calc.amount_total };
  } catch (err) {
    payload.logger.warn({ err, order: order.reference }, 'renewal: tax could not be calculated; charging without tax');
    return null;
  }
}

/** A reusable Stripe coupon for an introductory offer, e.g. 10% off for 12 months (created once, then reused). */
async function introCoupon(stripe: Stripe, percent: number, months: number): Promise<string> {
  const id = `rg-intro-${percent}pct-${months}m`;
  try { await stripe.coupons.retrieve(id); return id; } catch { /* not created yet */ }
  try {
    await stripe.coupons.create({ id, percent_off: percent, duration: 'repeating', duration_in_months: months, name: `${percent}% off for ${months} months` });
  } catch (err) {
    // created by a parallel checkout a moment ago is fine
    if (!(err instanceof Error && /already exists/i.test(err.message))) throw err;
  }
  return id;
}
