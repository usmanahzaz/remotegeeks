/**
 * Build message grants against the local database (simulated Stripe invoices): the first month, the same invoice
 * twice, a new month (unused messages expire), an upgrade, and the plan ending. Cleans up after itself.
 * Run: npm run test:build (needs the local database).
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { getPayload } from 'payload';
import config from '@payload-config';
import { grantForInvoice, onBuildServiceChange } from '@/lib/build/plans';
import { creditBalance } from '@/lib/build/credits';

const payload = await getPayload({ config });
const tag = `t${Date.now()}`;
const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: `Grant test ${tag}` } as never });
const plan = (slug: string) => payload.find({ collection: 'plans', where: { slug: { equals: slug } }, limit: 1, overrideAccess: true }).then((r) => r.docs[0]);
const basic = await plan('build-basic');
const starter = await plan('build-starter');
const service = await payload.create({ collection: 'services', overrideAccess: true, data: { organisation: org.id, product: 'build', plan: basic.id, label: 'RemoteGeeks Build', status: 'active', interval: 'month', stripeSubscriptionId: `sub_${tag}` } as never });
const inv = (id: string, reason: string) => ({ id: `in_${tag}_${id}`, status: 'paid', billing_reason: reason, period_end: Math.floor(Date.now() / 1000), created: Math.floor(Date.now() / 1000) }) as unknown as Stripe.Invoice;

after(async () => {
  await payload.delete({ collection: 'build-credits', where: { organisation: { equals: org.id } }, overrideAccess: true });
  await payload.delete({ collection: 'services', id: service.id, overrideAccess: true });
  await payload.delete({ collection: 'organisations', id: org.id, overrideAccess: true }).catch(() => undefined);
  process.exit(0);
});

test('a paid first invoice adds the plan’s messages, once', async () => {
  assert.ok(basic && starter, 'Build plans exist (npm run seed)');
  await grantForInvoice(payload, inv('1', 'subscription_create'), service);
  await grantForInvoice(payload, inv('1', 'subscription_create'), service);
  assert.equal(await creditBalance(payload, org.id), 10);
});

test('unpaid or one-off invoices add nothing', async () => {
  await grantForInvoice(payload, { ...inv('x', 'subscription_create'), status: 'open' } as Stripe.Invoice, service);
  await grantForInvoice(payload, inv('y', 'manual'), service);
  assert.equal(await creditBalance(payload, org.id), 10);
});

test('a new month: last month’s unused messages expire, this month’s arrive', async () => {
  await payload.create({ collection: 'build-credits', overrideAccess: true, data: { organisation: org.id, kind: 'spend', amount: -3, reason: 'used' } });
  await grantForInvoice(payload, inv('2', 'subscription_cycle'), service);
  await grantForInvoice(payload, inv('2', 'subscription_cycle'), service);
  assert.equal(await creditBalance(payload, org.id), 10);
});

test('an upgrade adds the difference for this month', async () => {
  const upgraded = await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { plan: starter.id } });
  await onBuildServiceChange(payload, upgraded, service);
  await onBuildServiceChange(payload, upgraded, service);
  assert.equal(await creditBalance(payload, org.id), 100);
});

test('the plan ending takes the remaining messages away', async () => {
  const before = await payload.findByID({ collection: 'services', id: service.id, overrideAccess: true });
  const ended = await payload.update({ collection: 'services', id: service.id, overrideAccess: true, data: { status: 'cancelled' } });
  await onBuildServiceChange(payload, ended, before);
  assert.equal(await creditBalance(payload, org.id), 0);
});
