import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimStripeEvent, STALE_MS } from '../../lib/billing/webhook-claim';

const event = { id: 'evt_1', type: 'checkout.session.completed' };
const NOW = Date.UTC(2026, 11, 7, 12);

function store(opts: { existing?: { handledAt?: string | null; ageMs: number }; createFails?: boolean }) {
  const rows: { id: number; eventId: string; handledAt?: string | null; createdAt: string }[] = opts.existing
    ? [{ id: 7, eventId: event.id, handledAt: opts.existing.handledAt ?? null, createdAt: new Date(NOW - opts.existing.ageMs).toISOString() }]
    : [];
  return {
    async create({ data }: { data: { eventId: string; type: string } }) {
      if (opts.createFails) throw new Error('connection terminated');
      if (rows.some((r) => r.eventId === data.eventId)) throw new Error('Value must be unique');
      rows.push({ id: rows.length + 1, eventId: data.eventId, createdAt: new Date(NOW).toISOString() });
      return { id: rows.length };
    },
    async find({ where }: { where: { eventId: { equals: string } } }) {
      if (opts.createFails) return { docs: [] };
      return { docs: rows.filter((r) => r.eventId === where.eventId.equals) };
    },
  };
}

test('stripe webhook: a new event is claimed', async () => {
  assert.deepEqual(await claimStripeEvent(store({}) as never, event, NOW), { status: 'claimed', id: 1 });
});

test('stripe webhook: a repeat of an event that was fully handled is a duplicate', async () => {
  assert.deepEqual(await claimStripeEvent(store({ existing: { handledAt: new Date(NOW).toISOString(), ageMs: 60_000 } }) as never, event, NOW), { status: 'duplicate' });
});

test('stripe webhook: an event another delivery is handling right now is busy (Stripe retries later)', async () => {
  assert.deepEqual(await claimStripeEvent(store({ existing: { ageMs: 30_000 } }) as never, event, NOW), { status: 'busy' });
});

test('stripe webhook: a claim left by a handler that crashed is taken over, not treated as done', async () => {
  assert.deepEqual(await claimStripeEvent(store({ existing: { ageMs: STALE_MS + 1 } }) as never, event, NOW), { status: 'claimed', id: 7 });
});

test('stripe webhook: a database failure is thrown (so Stripe retries), never treated as a duplicate', async () => {
  await assert.rejects(() => claimStripeEvent(store({ createFails: true }) as never, event, NOW), /connection terminated/);
});
