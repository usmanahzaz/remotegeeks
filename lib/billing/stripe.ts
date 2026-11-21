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
