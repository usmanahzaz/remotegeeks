import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimStripeEvent } from '../../lib/billing/webhook-claim';

const event = { id: 'evt_1', type: 'checkout.session.completed' };

function store(opts: { existing?: boolean; createFails?: boolean }) {
  const rows: { eventId: string }[] = opts.existing ? [{ eventId: event.id }] : [];
  return {
    rows,
    async create({ data }: { data: { eventId: string; type: string } }) {
      if (opts.createFails) throw new Error('connection terminated');
      if (rows.some((r) => r.eventId === data.eventId)) throw new Error('Value must be unique');
      rows.push(data);
      return { id: rows.length };
    },
    async find({ where }: { where: { eventId: { equals: string } } }) {
      if (opts.createFails) return { docs: [] };
      return { docs: rows.filter((r) => r.eventId === where.eventId.equals) };
    },
  };
}

test('stripe webhook: a new event is claimed', async () => {
  const s = store({});
  assert.deepEqual(await claimStripeEvent(s as never, event), { status: 'claimed', id: 1 });
});

test('stripe webhook: a repeat delivery is a duplicate', async () => {
  const s = store({ existing: true });
  assert.deepEqual(await claimStripeEvent(s as never, event), { status: 'duplicate' });
});

test('stripe webhook: a database failure is thrown (so Stripe retries), never treated as a duplicate', async () => {
  const s = store({ createFails: true });
  await assert.rejects(() => claimStripeEvent(s as never, event), /connection terminated/);
});
