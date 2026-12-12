'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type Stripe from 'stripe';
import { audit } from '@/cms/audit';
import { getPayloadClient, requestMeta, requirePanel } from '@/lib/panel/session';
import type { FormState } from '@/lib/panel/actions';
import { ensureStripeCustomer } from './fulfil';
import { automaticTax, checkoutReturn, checkoutUrl, getStripe, isStripeConfigured } from './stripe';
import { portalConfigurationId, type PortalScope } from './sync';
import { currentOrigin } from '@/lib/panel/url';

const DOMAIN_RE = /^(?=.{3,253}$)(?!-)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/i;
const canPay = (role: string) => role === 'owner' || role === 'billing';

/** Start Stripe Checkout for a plan. Redirects to Stripe on success. */
export async function startCheckout(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await requirePanel();
  const slug = String(fd.get('plan') ?? '');
  const interval = fd.get('interval') === 'year' ? 'year' : 'month';
  const label = String(fd.get('label') ?? '').trim();
  const values = { label };

  if (!canPay(ctx.role)) return { message: 'Only owners and billing members can buy services for this organisation.', values };
  if (!isStripeConfigured()) return { message: 'Online payments aren’t switched on yet. Please contact our team to order.', values };

  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'plans', where: { slug: { equals: slug }, active: { equals: true } }, limit: 1, overrideAccess: true });
  const plan = docs[0];
  // Launchpad and Build have their own checkout (allowances, messages)
  if (!plan || plan.product === 'launchpad' || plan.product === 'build') return { message: 'That plan isn’t available any more.', values };
  // Web and Cloud Hosting are set up by hand: nothing would provision them after an online payment
  if (plan.product === 'web' || plan.product === 'cloud') return { message: 'This plan is set up by our team. Please contact us and we’ll get it ready for you.', values };
  const priceId = interval === 'year' ? plan.stripeYearlyPriceId : plan.stripeMonthlyPriceId;
  if (!priceId) return { message: 'This plan isn’t ready for online payment yet. Please contact our team.', values };

  const domain = plan.product === 'web' ? label.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '') : '';
  if (plan.product === 'web' && !DOMAIN_RE.test(domain)) return { errors: { label: 'Enter a domain like example.com' }, values };
  if (plan.product === 'cloud' && !/^[\w .-]{2,60}$/.test(label)) return { errors: { label: 'Use 2–60 letters, numbers, spaces, dots or dashes.' }, values };

  let url: string | null = null;
  try {
    const stripe = getStripe();
    const customerId = await ensureStripeCustomer(payload, ctx.organisation);
    const metadata = {
      organisationId: String(ctx.organisation.id),
      customerId: String(ctx.customer.id),
      planId: String(plan.id),
      interval,
      label: plan.product === 'web' ? domain : label,
      domain,
    };
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata,
      subscription_data: { metadata },
      client_reference_id: String(ctx.organisation.id),
      allow_promotion_codes: true,
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
      automatic_tax: { enabled: automaticTax() },
      ...checkoutReturn(`${await currentOrigin()}/panel/checkout/success?session_id={CHECKOUT_SESSION_ID}`, `${await currentOrigin()}/panel/checkout?plan=${encodeURIComponent(plan.slug)}&interval=${interval}&cancelled=1`),
    };
    const session = await stripe.checkout.sessions.create(params, { idempotencyKey: `checkout-${ctx.organisation.id}-${plan.id}-${interval}-${encodeURIComponent(metadata.label).slice(0, 80)}-${Math.floor(Date.now() / 15000)}` });
    url = checkoutUrl(session, `/panel/checkout?plan=${encodeURIComponent(plan.slug)}&interval=${interval}&cancelled=1`);
    await audit(payload, { action: 'billing.checkout_started', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'plans', entityId: String(plan.id), meta: { interval, session: session.id }, ...(await requestMeta()) });
  } catch (err) {
    payload.logger.error({ err }, 'checkout failed');
    const msg = err instanceof Error ? err.message : '';
    if (/tax/i.test(msg) && /(origin|head office|address|settings)/i.test(msg)) {
      return { message: 'Payments are almost ready: Stripe Tax needs the business address set in the Stripe dashboard.', values };
    }
    return { message: 'We couldn’t start the payment. Please try again in a moment.', values };
  }
  (await cookies()).delete('rg-intent');
  redirect(url!);
}

/**
 * Open Stripe's Billing Portal. `general` for cards/invoices/details; pass a service to
 * jump straight to changing or cancelling that subscription.
 */
export async function openBillingPortal(fd: FormData) {
  const ctx = await requirePanel();
  if (!canPay(ctx.role) || !isStripeConfigured() || !ctx.organisation.stripeCustomerId) redirect('/panel/billing?portal=unavailable');

  const action = String(fd.get('action') ?? 'general'); // general | change | cancel
  const serviceId = fd.get('service') ? Number(fd.get('service')) : undefined;
  const payload = await getPayloadClient();
  const stripe = getStripe();

  const back = `${await currentOrigin()}/panel/billing`; // the address the customer is on (portal or main site), so they come back signed in
  let scope: PortalScope = 'general';
  let flow: Stripe.BillingPortal.SessionCreateParams.FlowData | undefined;
  if (serviceId && action !== 'general') {
    // Access-checked as the customer: only services of their organisation are found
    const service = await payload.findByID({ collection: 'services', id: serviceId, user: ctx.customer, overrideAccess: false }).catch(() => null);
    if (!service?.stripeSubscriptionId) redirect('/panel/billing?portal=unavailable');
    scope = service.product === 'web' || service.product === 'cloud' ? service.product : 'general';
    // Only web and cloud hosting switch plans in Stripe's portal; the others are changed on their own pages
    if (action === 'change' && scope === 'general') redirect(service.product === 'launchpad' ? '/panel/launchpad/plans' : service.domain && (service.product === 'email' || service.product === 'workspace') ? `/panel/${service.product}/${encodeURIComponent(service.domain)}` : '/panel/billing');
    flow =
      action === 'cancel'
        ? { type: 'subscription_cancel', subscription_cancel: { subscription: service.stripeSubscriptionId }, after_completion: { type: 'redirect', redirect: { return_url: `${back}?updated=1` } } }
        : { type: 'subscription_update', subscription_update: { subscription: service.stripeSubscriptionId }, after_completion: { type: 'redirect', redirect: { return_url: `${back}?updated=1` } } };
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: ctx.organisation.stripeCustomerId,
    return_url: back,
    configuration: (await portalConfigurationId(scope)) ?? undefined,
    ...(flow ? { flow_data: flow } : {}),
  });
  await audit(payload, { action: 'billing.portal_opened', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'organisations', entityId: String(ctx.organisation.id), meta: { action, serviceId }, ...(await requestMeta()) });
  redirect(session.url);
}
