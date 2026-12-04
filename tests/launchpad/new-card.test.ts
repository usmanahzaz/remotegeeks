import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyNewCard, isCardDecline, isNewCardSession } from '../../lib/billing/new-card';

test('refused payments count as declines, so the page offers another card', () => {
  assert.equal(isCardDecline({ type: 'StripeCardError', code: 'card_declined', message: 'Your card was declined.' }), true);
  assert.equal(isCardDecline({ type: 'StripeInvalidRequestError', code: 'subscription_payment_intent_requires_action', message: 'Payment for this subscription requires additional user action before it can be completed successfully.' }), true);
  assert.equal(isCardDecline({ code: 'insufficient_funds' }), true);
  assert.equal(isCardDecline({ code: 'expired_card' }), true);
  assert.equal(isCardDecline(new Error('Your card has insufficient funds.')), true);
  assert.equal(isCardDecline(new Error('The payment failed.')), true);
});

test('other errors are not treated as declines', () => {
  assert.equal(isCardDecline(new Error('That plan isn’t available.')), false);
  assert.equal(isCardDecline({ type: 'StripeConnectionError', message: 'Could not connect to Stripe' }), false);
  assert.equal(isCardDecline(null), false);
  assert.equal(isCardDecline(undefined), false);
});

test('only our own card-only sessions are routed to the new-card handler', () => {
  assert.equal(isNewCardSession({ mode: 'setup', metadata: { purpose: 'new_card', organisationId: '7' } }), true);
  assert.equal(isNewCardSession({ mode: 'setup', metadata: {} }), false);
  assert.equal(isNewCardSession({ mode: 'subscription', metadata: { purpose: 'new_card' } }), false);
  assert.equal(isNewCardSession({ mode: 'payment', metadata: null }), false);
});

test('a made-up session id is refused before Stripe is called', async () => {
  assert.equal(await applyNewCard('not-a-session'), null);
  assert.equal(await applyNewCard('cs_test_abc/../../x'), null);
  assert.equal(await applyNewCard(''), null);
});
