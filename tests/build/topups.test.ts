/**
 * Top-ups against the local database: a paid top-up adds its messages once, plan messages are used first, a new month
 * keeps top-up messages (only the plan's leftovers expire), the plan ending takes everything, and top-ups raise the
 * hidden AI ceiling. Stripe sessions are simulated. Cleans up after itself.
 * Run: npm run test:build (needs the local database and the Build plans: npm run seed).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { getPayload } from 'payload';
import config from '@payload-config';
import { fulfilTopUp, grantForInvoice, onBuildServiceChange } from '@/lib/build/plans';
import { creditBalance, creditPools, spendCredits } from '@/lib/build/credits';
import { costGate } from '@/lib/build/costs';
import { topUpFor } from '@/lib/build/topups';

const payload = await getPayload({ config });
const tag = `u${Date.now()}`;
const basic = (await payload.find({ collection: 'plans', where: { slug: { equals: 'build-basic' } }, limit: 1, overrideAccess: true })).docs[0];
const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: `Top-up test ${tag}`, stripeCustomerId: `cus_${tag}` } as never });
const service = await payload.create({ collection: 'services', overrideAccess: true, data: { organisation: org.id, product: 'build', plan: basic.id, label: 'RemoteGeeks Build', status: 'active', interval: 'month', stripeSubscriptionId: `sub_${tag}`, currentPeriodEnd: new Date(Date.now() + 20 * 86_400_000).toISOString() } as never });
const project = await payload.create({ collection: 'build-projects', overrideAccess: true, data: { organisation: org.id, name: 'Top-up test', stack: 'site', status: 'ready', idea: 'A top-up test site', files: {}, version: 1 } as never });
const inv = (id: string, reason: string) => ({ id: `in_${tag}_${id}`, status: 'paid', billing_reason: reason, period_end: Math.floor(Date.now() / 1000), created: Math.floor(Date.now() / 1000) }) as unknown as Stripe.Invoice;
const session = (id: string, over: Partial<Stripe.Checkout.Session> = {}) => ({ id: `cs_${tag}_${id}`, customer: `cus_${tag}`, mode: 'payment', status: 'complete', payment_status: 'paid', amount_total: 499, metadata: { product: 'build-topup', organisationId: String(org.id), messages: '15' }, ...over }) as unknown as Stripe.Checkout.Session;
const spendOne = async () => {
  const m = await payload.create({ collection: 'build-messages', overrideAccess: true, data: { organisation: org.id, project: project.id, role: 'assistant', kind: 'change', text: 'test', status: 'ok', engine: 'test', costMicros: 0 } as never });
  await spendCredits(payload, { organisationId: org.id, amount: 1, messageId: m.id, reason: 'test' });
};

after(async () => {
  await payload.delete({ collection: 'build-credits', where: { organisation: { equals: org.id } }, overrideAccess: true });
  await payload.delete({ collection: 'build-messages', where: { organisation: { equals: org.id } }, overrideAccess: true });
  await payload.delete({ collection: 'build-projects', id: project.id, overrideAccess: true });
  await payload.delete({ collection: 'services', id: service.id, overrideAccess: true });
  await payload.delete({ collection: 'organisations', id: org.id, overrideAccess: true }).catch(() => undefined);
  process.exit(0);
});

test('a paid top-up adds its messages once; unpaid or other sessions add nothing', async () => {
  await grantForInvoice(payload, inv('1', 'subscription_create'), service); // Basic: 10
  assert.equal(await fulfilTopUp(payload, session('a')), org.id);
  assert.equal(await fulfilTopUp(payload, session('a')), org.id); // the webhook and the return page both call it
  assert.equal(await fulfilTopUp(payload, session('b', { payment_status: 'unpaid' })), null);
  assert.equal(await fulfilTopUp(payload, session('c', { metadata: { product: 'build' } })), null);
  // Paid from another copy of the site (shared Stripe test account): a different customer, so nothing is added here
  assert.equal(await fulfilTopUp(payload, session('d', { customer: 'cus_someone_else' })), null);
  assert.equal((await payload.count({ collection: 'build-credits', where: { ref: { equals: `topup:cs_${tag}_d` } }, overrideAccess: true })).totalDocs, 0);
  assert.deepEqual(await creditPools(payload, org.id), { plan: 10, topup: 15, topupUsedSince: 0 });
});

test('plan messages are used first, then top-ups', async () => {
  for (let i = 0; i < 12; i++) await spendOne();
  const since = new Date(Date.now() - 60_000);
  assert.deepEqual(await creditPools(payload, org.id, since), { plan: 0, topup: 13, topupUsedSince: 2 });
});

test('a new month keeps top-up messages; only the plan’s leftovers expire', async () => {
  // Back to a plan leftover: 3 plan messages from a staff adjustment
  await payload.create({ collection: 'build-credits', overrideAccess: true, data: { organisation: org.id, kind: 'adjust', amount: 3, reason: 'test', period: '2026-12' } });
  await grantForInvoice(payload, inv('2', 'subscription_cycle'), service);
  const pools = await creditPools(payload, org.id);
  assert.equal(pools.plan, 10); // the 3 left over expired, this month's 10 arrived
  assert.equal(pools.topup, 13); // kept
  assert.equal(await creditBalance(payload, org.id), 23);
});

test('a top-up raises the hidden AI ceiling by its share', async () => {
  const share = topUpFor('build-basic').shareMicros / topUpFor('build-basic').messages;
  const g = await costGate(payload, org.id);
  assert.equal(g.ok, true);
  // Basic $1.25, plus the share of the 13 top-up messages left and the 2 used this month (15 in all)
  assert.equal(g.ok && g.budgetMicros, 1_250_000 + Math.round(15 * share));
});

test('the plan ending takes every message away, top-ups too', async () => {
  const ended = { ...service, status: 'cancelled', updatedAt: new Date().toISOString() } as typeof service;
  await onBuildServiceChange(payload, ended, service);
  assert.equal(await creditBalance(payload, org.id), 0);
});
