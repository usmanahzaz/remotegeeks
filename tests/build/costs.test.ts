/**
 * AI spending limits against the local database: each account's monthly ceiling (with the warning near it), the kill
 * switch and the daily budget. Costs are written as AI answers, the way real builds record them. Cleans up after itself.
 * Run: npm run test:build (needs the local database and the Build plans: npm run seed).
 */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { getPayload } from 'payload';
import config from '@payload-config';
import { costGate, costReport, periodOf, spendSince, startOfDay } from '@/lib/build/costs';
import type { BuildSetting } from '@/cms/payload-types';

const payload = await getPayload({ config });
const tag = `c${Date.now()}`;
const plan = (slug: string) => payload.find({ collection: 'plans', where: { slug: { equals: slug } }, limit: 1, overrideAccess: true }).then((r) => r.docs[0]);
const [basic, starter] = await Promise.all([plan('build-basic'), plan('build-starter')]);
const periodEnd = new Date(Date.now() + 20 * 86_400_000).toISOString();

async function account(name: string, planId: number) {
  const org = await payload.create({ collection: 'organisations', overrideAccess: true, data: { name: `${name} ${tag}` } as never });
  const service = await payload.create({ collection: 'services', overrideAccess: true, data: { organisation: org.id, product: 'build', plan: planId, label: 'RemoteGeeks Build', status: 'active', interval: 'month', stripeSubscriptionId: `sub_${tag}_${org.id}`, currentPeriodEnd: periodEnd } as never });
  const project = await payload.create({ collection: 'build-projects', overrideAccess: true, data: { organisation: org.id, name: 'Cost test', stack: 'site', status: 'ready', idea: 'A cost test site', files: {}, version: 1 } as never });
  return { org, service, project };
}
const a = await account('Basic cost test', basic.id);
const b = await account('Starter cost test', starter.id);
const settingsBefore: BuildSetting = await payload.findGlobal({ slug: 'build-settings', depth: 0, overrideAccess: true });
const setSettings = (data: Partial<BuildSetting>) => payload.updateGlobal({ slug: 'build-settings', overrideAccess: true, data: data as never });

/** Records an AI answer that cost `usd`. */
const spend = (acc: typeof a, usd: number) =>
  payload.create({ collection: 'build-messages', overrideAccess: true, data: { organisation: acc.org.id, project: acc.project.id, role: 'assistant', kind: 'change', text: 'test', status: 'ok', engine: 'test', costMicros: Math.round(usd * 1_000_000) } as never });

before(async () => {
  // No staff emails from these tests: mark today's alerts as already sent
  await setSettings({ pause: 'none', dailyBudgetUsd: 0, alertDay: new Date().toISOString().slice(0, 10), alertLevel: 100 });
});

after(async () => {
  await setSettings({ pause: settingsBefore.pause ?? 'none', dailyBudgetUsd: settingsBefore.dailyBudgetUsd ?? 50, noPlanCapUsd: settingsBefore.noPlanCapUsd ?? 3, alertDay: settingsBefore.alertDay ?? null, alertLevel: settingsBefore.alertLevel ?? null });
  for (const acc of [a, b]) {
    await payload.delete({ collection: 'build-messages', where: { organisation: { equals: acc.org.id } }, overrideAccess: true });
    await payload.delete({ collection: 'build-projects', id: acc.project.id, overrideAccess: true });
    await payload.delete({ collection: 'services', id: acc.service.id, overrideAccess: true });
    await payload.delete({ collection: 'organisations', id: acc.org.id, overrideAccess: true }).catch(() => undefined);
  }
  process.exit(0);
});

test('the billing month runs to the period end; without a plan it is the calendar month', () => {
  const now = new Date('2026-12-09T10:00:00Z');
  const p = periodOf({ periodEnd: '2027-01-05T00:00:00Z' }, now);
  assert.equal(p.start.toISOString(), '2026-12-05T00:00:00.000Z');
  assert.equal(periodOf({ periodEnd: null }, now).start.toISOString(), '2026-12-01T00:00:00.000Z');
});

test('under the ceiling: building is allowed, with what is left as the message budget', async () => {
  const g = await costGate(payload, a.org.id);
  assert.equal(g.ok, true);
  assert.equal(g.ok && g.budgetMicros, 1_250_000); // Basic: $1.25
  assert.equal(g.ok && g.notice, null);
});

test('near the ceiling: still allowed, with a warning and a smaller budget', async () => {
  await spend(a, 1.05);
  const g = await costGate(payload, a.org.id);
  assert.equal(g.ok, true);
  assert.match((g.ok && g.notice) || '', /close to this month’s fair-use limit on the Basic plan/);
  assert.equal(g.ok && g.budgetMicros, 200_000);
});

test('at the ceiling: building pauses until the next billing month, with an upgrade offer', async () => {
  await spend(a, 0.25);
  const g = await costGate(payload, a.org.id);
  assert.equal(g.ok, false);
  assert.equal(!g.ok && g.upgrade, true);
  assert.match((!g.ok && g.error) || '', /paused until \d+ \w+\. Top up or upgrade/);
  // A bigger plan has its own, higher ceiling
  assert.equal((await costGate(payload, b.org.id)).ok, true);
});

test('the kill switch pauses Basic only, or everyone', async () => {
  await setSettings({ pause: 'basic' });
  assert.equal((await costGate(payload, b.org.id)).ok, true);
  await setSettings({ pause: 'all' });
  const g = await costGate(payload, b.org.id);
  assert.equal(g.ok, false);
  assert.equal(!g.ok && g.upgrade, false);
  await setSettings({ pause: 'none' });
});

test('the daily budget: Basic pauses at 100%, everyone at 200%', async () => {
  const today = await spendSince(payload, startOfDay());
  assert.ok(today >= 1_300_000);
  // Budget just under today's spend: Basic (and no-plan accounts) pause, Starter continues
  await setSettings({ dailyBudgetUsd: (today - 1) / 1_000_000 });
  await payload.delete({ collection: 'build-messages', where: { organisation: { equals: a.org.id } }, overrideAccess: true }); // under its own ceiling again
  await spend(a, 0.01);
  const now = await spendSince(payload, startOfDay());
  await setSettings({ dailyBudgetUsd: now / 1_000_000 - 0.000001 });
  assert.equal((await costGate(payload, a.org.id)).ok, false);
  assert.equal((await costGate(payload, b.org.id)).ok, true);
  // Twice the budget: everyone
  await setSettings({ dailyBudgetUsd: now / 2 / 1_000_000 - 0.000001 });
  assert.equal((await costGate(payload, b.org.id)).ok, false);
  await setSettings({ dailyBudgetUsd: 0 });
});

test('the staff report: spend by kind, by plan and by account', async () => {
  await spend(b, 2.5);
  const r = await costReport(payload);
  const change = r.kinds.find((k) => k.kind === 'change');
  assert.ok(change && Number(change.cost) >= 2_510_000);
  const starterRow = r.plans.find((p) => p.slug === 'build-starter');
  assert.ok(starterRow && Number(starterRow.subs) >= 1 && Number(starterRow.cost) >= 2_500_000);
  const mine = r.top.find((t) => Number(t.id) === b.org.id);
  assert.ok(mine, 'the account is in the top 20');
  assert.equal(mine.plan, 'Starter');
  assert.equal(Number(mine.cap), 16);
  assert.equal(Number(mine.cost), 2_500_000);
});
