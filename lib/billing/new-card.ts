import type { Payload } from 'payload';
import type Stripe from 'stripe';
import type { Organisation } from '@/cms/payload-types';
import { ensureStripeCustomer } from './fulfil';
import { checkoutReturn, checkoutUrl, getStripe } from './stripe';

/*
 * "Use another card" after a declined payment.
 *  1. startNewCardSession: Stripe Checkout in setup mode (card details stay with Stripe, the bank can ask
 *     the customer to confirm the card there), then back to the page they came from with ?card_session=…
 *  2. applyNewCard: the new card becomes the default for the customer AND for each of their subscriptions
 *     (subscriptions bought through Checkout keep their own card, which would otherwise still be charged).
 *     Runs when they come back and again from the webhook; doing it twice changes nothing.
 */

const PURPOSE = 'new_card';

/** Is this Stripe error a refused payment (declined, expired, needs the bank's confirmation…)? */
export function isCardDecline(err: unknown): boolean {
  const e = (err ?? {}) as { type?: string; code?: string; message?: string };
  if (e.type === 'StripeCardError') return true;
  if (/^(card_declined|expired_card|incorrect_cvc|incorrect_number|insufficient_funds|processing_error|authentication_required|subscription_payment_intent_requires_action|payment_intent_authentication_failure|payment_intent_payment_attempt_failed|invoice_payment_intent_requires_action)$/.test(e.code ?? '')) return true;
  const msg = e.message ?? '';
  return /card|payment/i.test(msg) && /declin|fail|insufficient|authenticat|requires (additional )?(user )?action/i.test(msg);
}

/** A Stripe page where the customer adds a card. `returnPath` is a panel path, e.g. /panel/launchpad/plans?retry=pro. */
export async function startNewCardSession(payload: Payload, org: Organisation, origin: string, returnPath: string): Promise<string> {
  const customer = await ensureStripeCustomer(payload, org);
  const back = `${origin}${returnPath}${returnPath.includes('?') ? '&' : '?'}`;
  const session = await getStripe().checkout.sessions.create({
    mode: 'setup',
    customer,
    payment_method_types: ['card'],
    metadata: { organisationId: String(org.id), purpose: PURPOSE },
    setup_intent_data: { metadata: { organisationId: String(org.id), purpose: PURPOSE } },
    ...checkoutReturn(`${back}card_session={CHECKOUT_SESSION_ID}`, `${back}card_cancelled=1`),
  });
  return checkoutUrl(session, `${back}card_cancelled=1`);
}

/** Is this finished Checkout session one of ours for adding a card? (The webhook uses this to route it.) */
export const isNewCardSession = (s: Pick<Stripe.Checkout.Session, 'mode' | 'metadata'>) => s.mode === 'setup' && s.metadata?.purpose === PURPOSE;

/**
 * Make the card from a finished "add a card" session the default everywhere.
 * With `organisationId`, only a session of that organisation is accepted (the return page passes the signed-in one).
 * Returns the card's brand and last four digits, or null when the session isn't a finished one of ours.
 */
export async function applyNewCard(sessionId: string, organisationId?: number): Promise<{ brand: string; last4: string } | null> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return null;
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['setup_intent.payment_method'] });
  if (!isNewCardSession(session) || session.status !== 'complete') return null;
  if (organisationId !== undefined && session.metadata?.organisationId !== String(organisationId)) return null;
  const customer = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  const si = session.setup_intent as Stripe.SetupIntent | null;
  const pm = si && typeof si.payment_method === 'object' ? si.payment_method : null;
  if (!customer || !pm || si?.status !== 'succeeded') return null;

  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } });
  for (const status of ['active', 'past_due', 'trialing', 'unpaid'] as const) {
    const { data } = await stripe.subscriptions.list({ customer, status, limit: 100 });
    for (const sub of data) {
      const current = typeof sub.default_payment_method === 'string' ? sub.default_payment_method : sub.default_payment_method?.id;
      if (current !== pm.id) await stripe.subscriptions.update(sub.id, { default_payment_method: pm.id });
    }
  }
  return { brand: pm.card?.brand ?? 'card', last4: pm.card?.last4 ?? '' };
}
