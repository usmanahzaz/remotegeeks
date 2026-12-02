import { test } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import type { Payload } from 'payload';
import type { Plan } from '../../cms/payload-types';
import { launchpadLineItems, overageProduct, syncOveragePrices, type OveragePrices } from '../../lib/launchpad/stripe-meters';

/* Fake Stripe: products, prices and meters in memory. */
function fakeStripe() {
  const products = new Map<string, Record<string, unknown>>();
  const prices = new Map<string, Record<string, unknown>>();
  let n = 0;
  const stripe = {
    products: {
      create: async (p: Record<string, unknown>) => { const id = `prod_${++n}`; products.set(id, { id, ...p }); return products.get(id); },
      update: async (id: string, p: Record<string, unknown>) => { if (!products.has(id)) throw new Error('No such product'); Object.assign(products.get(id)!, p); return products.get(id); },
    },
    prices: {
      create: async (p: Record<string, unknown>) => { const id = `price_${++n}`; prices.set(id, { id, active: true, ...p }); return prices.get(id); },
      update: async (id: string, p: Record<string, unknown>) => { Object.assign(prices.get(id) ?? {}, p); return prices.get(id); },
    },
    billing: { meters: { list: async () => ({ data: [] }), create: async (p: { event_name: string }) => ({ id: `mtr_${p.event_name}` }) } },
  };
  return { stripe: stripe as unknown as Stripe, products, prices };
}
const fakePayload = { findGlobal: async () => ({ stripeMeters: {} }), updateGlobal: async () => ({}) } as unknown as Payload;

const starter = (over: Partial<NonNullable<Plan['launchpad']>> = {}): Plan => ({
  id: 3, name: 'Starter', slug: 'launchpad-starter', product: 'launchpad', stripeMonthlyPriceId: 'price_base',
  launchpad: { allowOverage: true, bandwidthGb: 50, buildMinutes: 500, aiRequestsPerMonth: 100, overageBandwidthPerGb: 0.1, overageBuildMinute: 0.01, overageAiRequest: 0.05, ...over },
} as unknown as Plan);

test('each usage charge gets its own product: clear name, what is included, a unit', async () => {
  const f = fakeStripe();
  const out = await syncOveragePrices(f.stripe, fakePayload, starter());
  const product = (k: keyof OveragePrices) => f.products.get(out[k]!.productId!)!;
  assert.equal(product('bandwidth').name, 'Launchpad — extra bandwidth');
  assert.equal(product('bandwidth').description, 'Only if you use more than the 50 GB included in Starter each month.');
  assert.equal(product('bandwidth').unit_label, 'GB');
  assert.equal(product('buildMinutes').name, 'Launchpad — extra build minutes');
  assert.equal(product('buildMinutes').unit_label, 'minute');
  assert.equal(product('aiRequests').description, 'Only if you use more than the 100 AI assistant requests included in Starter each month.');
  assert.equal(product('aiRequests').unit_label, 'request');
  assert.equal(new Set(Object.values(out).map((p) => p!.productId)).size, 3, 'three different products');
  const bw = f.prices.get(out.bandwidth!.priceId)!;
  assert.equal(bw.product, out.bandwidth!.productId);
  assert.equal(bw.unit_amount_decimal, '10');
  assert.deepEqual(bw.recurring, { interval: 'month', usage_type: 'metered', meter: 'mtr_launchpad_bandwidth_gb' });
  for (const p of f.products.values()) assert.ok(!/coolify/i.test(JSON.stringify(p)));
});

test('prices made the old way (on the plan product) move to the new products; old prices archived', async () => {
  const f = fakeStripe();
  f.prices.set('price_old_bw', { id: 'price_old_bw', active: true, product: 'prod_plan' });
  const out = await syncOveragePrices(f.stripe, fakePayload, starter({ stripeOveragePrices: { bandwidth: { priceId: 'price_old_bw', usd: 0.1 } } } as never));
  assert.notEqual(out.bandwidth!.priceId, 'price_old_bw');
  assert.ok(out.bandwidth!.productId);
  assert.equal(f.prices.get('price_old_bw')!.active, false);
});

test('saving again with nothing changed keeps the same prices (only names/descriptions refreshed)', async () => {
  const f = fakeStripe();
  const first = await syncOveragePrices(f.stripe, fakePayload, starter());
  const count = f.prices.size;
  const again = await syncOveragePrices(f.stripe, fakePayload, starter({ stripeOveragePrices: first, bandwidthGb: 60 } as never));
  assert.deepEqual(again, first);
  assert.equal(f.prices.size, count);
  assert.match(String(f.products.get(first.bandwidth!.productId!)!.description), /60 GB/, 'allowance change shows up in the description');
});

test('a new usage price replaces the old one on the same product', async () => {
  const f = fakeStripe();
  const first = await syncOveragePrices(f.stripe, fakePayload, starter());
  const next = await syncOveragePrices(f.stripe, fakePayload, starter({ stripeOveragePrices: first, overageBandwidthPerGb: 0.08 } as never));
  assert.equal(next.bandwidth!.productId, first.bandwidth!.productId);
  assert.notEqual(next.bandwidth!.priceId, first.bandwidth!.priceId);
  assert.equal(f.prices.get(first.bandwidth!.priceId)!.active, false);
  assert.equal(next.buildMinutes!.priceId, first.buildMinutes!.priceId, 'unchanged ones stay');
});

test('turning overage off archives the prices and products; checkout then has only the plan', async () => {
  const f = fakeStripe();
  const first = await syncOveragePrices(f.stripe, fakePayload, starter());
  const off = await syncOveragePrices(f.stripe, fakePayload, starter({ stripeOveragePrices: first, allowOverage: false } as never));
  assert.deepEqual(off, {});
  for (const p of Object.values(first)) {
    assert.equal(f.prices.get(p!.priceId)!.active, false);
    assert.equal(f.products.get(p!.productId!)!.active, false);
  }
  assert.deepEqual(launchpadLineItems(starter({ stripeOveragePrices: off, allowOverage: false } as never), 'month'), [{ price: 'price_base', quantity: 1 }]);
});

test('checkout lines: the plan first, then the three usage charges', async () => {
  const f = fakeStripe();
  const out = await syncOveragePrices(f.stripe, fakePayload, starter());
  const items = launchpadLineItems(starter({ stripeOveragePrices: out } as never), 'month');
  assert.equal(items.length, 4);
  assert.deepEqual(items[0], { price: 'price_base', quantity: 1 });
  assert.equal(overageProduct(starter(), 'bandwidth').name, 'Launchpad — extra bandwidth');
});
