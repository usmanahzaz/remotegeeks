import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatProration, seatPaymentError } from '../../lib/billing/seats';
import { buildSeconds } from '../../lib/launchpad/metering';

test('seats: adding is invoiced and paid now (nothing changes if the card fails); removing credits the next invoice', () => {
  assert.deepEqual(seatProration(2, 5), { proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' });
  assert.deepEqual(seatProration(5, 2), { proration_behavior: 'create_prorations' });
  assert.match(seatPaymentError({ type: 'StripeCardError', message: 'Your card was declined.' }), /declined, so nothing changed/);
});

test('build minutes: cancelled and replaced builds count from start to finish; capped at 3 hours', () => {
  assert.equal(buildSeconds({ durationSec: 90 }), 90);
  assert.equal(buildSeconds({ startedAt: '2026-12-01T10:00:00Z', finishedAt: '2026-12-01T10:02:00Z' }), 120);
  assert.equal(buildSeconds({ createdAt: '2026-12-01T10:00:00Z', finishedAt: '2026-12-01T10:00:30Z' }), 30);
  assert.equal(buildSeconds({ startedAt: '2026-12-01T10:00:00Z' }), 0, 'still running: counted when it finishes');
  assert.equal(buildSeconds({ startedAt: '2026-12-01T00:00:00Z', finishedAt: '2026-12-02T00:00:00Z' }), 3 * 3600);
});
