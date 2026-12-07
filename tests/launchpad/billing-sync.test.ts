import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billingDecision, type BillingState } from '../../lib/launchpad/billing-sync';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1, 12);
const cfg = { graceDays: 7, retentionDays: 30 };
const s = (over: Partial<BillingState>): BillingState => ({ status: 'active', prevStatus: 'active', planId: 1, prevPlanId: 1, notices: {}, ...over });

test('new subscription: apply limits', () => {
  const r = billingDecision(s({ prevStatus: null }), NOW, cfg);
  assert.deepEqual(r.actions, ['applyLimits']);
});

test('upgrade or downgrade taking effect: apply limits straight away', () => {
  assert.deepEqual(billingDecision(s({ planId: 2, prevPlanId: 1 }), NOW, cfg).actions, ['applyLimits']);
});

test('nothing changed: nothing to do', () => {
  assert.deepEqual(billingDecision(s({}), NOW, cfg), { actions: [], patch: {} });
});

test('payment failed: grace starts (apps keep running), one warning', () => {
  const r = billingDecision(s({ status: 'past_due' }), NOW, cfg);
  assert.deepEqual(r.actions, ['startGrace', 'warnGrace']);
  assert.equal(r.patch.graceEndsAt, new Date(NOW + 7 * DAY).toISOString());
  // Next tick during grace: nothing new
  assert.deepEqual(billingDecision(s({ status: 'past_due', graceEndsAt: r.patch.graceEndsAt, notices: { grace: true } }), NOW + DAY, cfg).actions, []);
});

test('grace over and still unpaid: suspend once', () => {
  const graceEndsAt = new Date(NOW - 1000).toISOString();
  const r = billingDecision(s({ status: 'past_due', graceEndsAt, notices: { grace: true } }), NOW, cfg);
  assert.deepEqual(r.actions, ['suspend', 'warnSuspended']);
  const again = billingDecision(s({ status: 'past_due', graceEndsAt, suspendedAt: r.patch.suspendedAt, notices: { grace: true, suspended: true } }), NOW + DAY, cfg);
  assert.deepEqual(again.actions, []);
});

test('zero-day grace suspends immediately', () => {
  assert.deepEqual(billingDecision(s({ status: 'past_due' }), NOW, { ...cfg, graceDays: 0 }).actions, ['startGrace', 'warnGrace', 'suspend', 'warnSuspended']);
});

test('payment recovered: resume, clear billing state, re-apply limits', () => {
  const r = billingDecision(s({ status: 'active', prevStatus: 'past_due', graceEndsAt: 'x', suspendedAt: new Date(NOW - DAY).toISOString() }), NOW, cfg);
  assert.deepEqual(r.actions, ['resume', 'warnResumed', 'applyLimits']);
  assert.deepEqual(r.patch, { graceEndsAt: null, suspendedAt: null, deleteAfter: null });
});

test('recovered during grace (never suspended): just clear grace', () => {
  const r = billingDecision(s({ status: 'active', prevStatus: 'past_due', graceEndsAt: 'x' }), NOW, cfg);
  assert.deepEqual(r.actions, ['applyLimits']);
  assert.equal(r.patch.graceEndsAt, null);
});

test('cancelled at period end: suspend, keep data for the retention period', () => {
  const r = billingDecision(s({ status: 'cancelled', prevStatus: 'active' }), NOW, cfg);
  assert.deepEqual(r.actions, ['suspend', 'warnSuspended', 'scheduleDeletion']);
  assert.equal(r.patch.deleteAfter, new Date(NOW + 30 * DAY).toISOString());
});

test('retention: warnings at 7 days and 1 day, then eligible (never deleted automatically)', () => {
  const base = { status: 'cancelled' as const, suspendedAt: 'x', notices: { suspended: true } as Record<string, boolean> };
  const del = NOW + 30 * DAY;
  const at = (t: number, notices: Record<string, boolean>) => billingDecision(s({ ...base, deleteAfter: new Date(del).toISOString(), notices }), t, cfg).actions;
  assert.deepEqual(at(NOW + 10 * DAY, base.notices), []);
  assert.deepEqual(at(del - 6 * DAY, base.notices), ['warnDeletion7']);
  assert.deepEqual(at(del - 12 * 3600_000, { ...base.notices, deletion7: true }), ['warnDeletion1']);
  assert.deepEqual(at(del + 1000, { ...base.notices, deletion7: true, deletion1: true }), ['markEligible']);
  assert.deepEqual(at(del + DAY, { ...base.notices, deletion7: true, deletion1: true, eligible: true }), []);
});

test('re-subscribing after cancellation brings everything back', () => {
  const r = billingDecision(s({ status: 'active', prevStatus: 'cancelled', suspendedAt: 'x', deleteAfter: 'y' }), NOW, cfg);
  assert.ok(r.actions.includes('resume'));
  assert.equal(r.patch.deleteAfter, null);
});

test('paused subscription suspends without scheduling deletion', () => {
  const r = billingDecision(s({ status: 'suspended', prevStatus: 'active' }), NOW, cfg);
  assert.deepEqual(r.actions, ['suspend', 'warnSuspended']);
  assert.equal(r.patch.deleteAfter, undefined);
});

test('a new subscription after an old one ended starts the paused apps again (and says so)', () => {
  const r = billingDecision(s({ prevStatus: null, orgSuspended: true }), NOW, cfg);
  assert.deepEqual(r.actions, ['resume', 'warnResumed', 'applyLimits']);
});

test('an active account with nothing paused does nothing extra', () => {
  assert.deepEqual(billingDecision(s({ orgSuspended: false }), NOW, cfg).actions, []);
});
