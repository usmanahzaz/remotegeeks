import Stripe from 'stripe';

/** Stripe client (server only). Billing features switch off cleanly when no key is set. */
let client: Stripe | null = null;

export const isStripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;
export const automaticTax = () => process.env.STRIPE_AUTOMATIC_TAX !== 'false';
export const CURRENCY = 'usd';

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  if (process.env.NODE_ENV === 'production' && key.startsWith('sk_test_')) {
    console.warn('[billing] using a Stripe TEST key in production');
  }
  client ??= new Stripe(key, { appInfo: { name: 'RemoteGeeks' } });
  return client;
}

export const toCents = (dollars: number) => Math.round(dollars * 100);

export function formatMoney(cents: number, currency = CURRENCY) {
  const value = cents / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/*
 * Paying on our own site: with a publishable key in the same mode as the secret key (STRIPE_PUBLISHABLE_KEY),
 * Checkout opens in our own payment window on the page (components/pay: our design, Stripe's card fields). Without one, Stripe's own page.
 */
const keyMode = (k: string) => /^(?:pk|sk|rk)_(test|live)_/.exec(k)?.[1] ?? null;

export function publishableKey(): string | null {
  const pk = process.env.STRIPE_PUBLISHABLE_KEY ?? '';
  const mode = keyMode(pk);
  return mode && mode === keyMode(process.env.STRIPE_SECRET_KEY ?? '') ? pk : null;
}

/** The return part of a Checkout session: one return address for the pop-up, or success and cancel pages for Stripe's own page. */
export function checkoutReturn(success: string, cancel: string): Pick<Stripe.Checkout.SessionCreateParams, 'ui_mode' | 'return_url' | 'success_url' | 'cancel_url' | 'billing_address_collection'> {
  // Our own form (components/pay) always asks for the billing address: it's on the receipt and decides the tax
  return publishableKey() ? { ui_mode: 'custom', return_url: success, billing_address_collection: 'required' } : { success_url: success, cancel_url: cancel };
}

/**
 * Where to send the customer to pay. For the pop-up: our /panel/pay page, with the key and the session's client
 * secret after the # (never sent to a server). The pages' pay buttons open it as a pop-up; opened directly it's a
 * full page on our site. `cancel` is where closing it goes back to.
 */
export function checkoutUrl(session: Stripe.Checkout.Session, cancel: string): string {
  const pk = publishableKey();
  if (session.ui_mode === 'custom' && session.client_secret && pk) {
    const back = cancel.replace(/^https?:\/\/[^/]+/, '') || '/panel';
    return `/panel/pay?back=${encodeURIComponent(back)}#k=${encodeURIComponent(pk)}&s=${encodeURIComponent(session.client_secret)}`;
  }
  return session.url!;
}
