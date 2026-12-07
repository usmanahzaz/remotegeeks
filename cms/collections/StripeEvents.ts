import type { CollectionConfig } from 'payload';
import { nobody, ownerOrAdmin } from '../access';

/** Processed Stripe webhook events, so each event is handled exactly once. */
export const StripeEvents: CollectionConfig = {
  slug: 'stripe-events',
  admin: { group: 'Billing', useAsTitle: 'eventId', defaultColumns: ['eventId', 'type', 'createdAt'], hidden: ({ user }) => (user as { role?: string })?.role !== 'owner' },
  access: { read: ownerOrAdmin, create: nobody, update: nobody, delete: ownerOrAdmin },
  fields: [
    { name: 'eventId', type: 'text', required: true, unique: true, index: true },
    { name: 'type', type: 'text', index: true },
    // Set once the event was handled completely; a claim without it belongs to a handler still running (or one that crashed)
    { name: 'handledAt', type: 'date' },
  ],
};
