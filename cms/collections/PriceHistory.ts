import type { CollectionConfig } from 'payload';
import { nobody, staff } from '../access';

/** Append-only log of every cost and price change. Written by hooks; nobody can edit or delete it. */
export const PriceHistory: CollectionConfig = {
  slug: 'price-history',
  labels: { singular: 'Price change', plural: 'Price history' },
  admin: {
    group: 'Pricing',
    useAsTitle: 'item',
    defaultColumns: ['createdAt', 'item', 'field', 'oldValue', 'newValue', 'source', 'changedBy'],
    description: 'Every change to a supplier cost or customer price, newest first.',
  },
  defaultSort: '-createdAt',
  access: { read: staff('admin', 'billing'), create: nobody, update: nobody, delete: nobody },
  fields: [
    { name: 'item', type: 'text', required: true, index: true, admin: { description: 'e.g. .com or Business Starter' } },
    { name: 'catalogue', type: 'select', required: true, options: [{ label: 'Domain extension', value: 'tlds' }, { label: 'Email plan', value: 'email-plans' }] },
    { name: 'docId', type: 'text', required: true, index: true },
    { name: 'field', type: 'text', required: true, admin: { description: 'costRegister, priceRenew, priceMonthly…' } },
    { type: 'row', fields: [{ name: 'oldValue', type: 'number' }, { name: 'newValue', type: 'number' }] },
    {
      name: 'source',
      type: 'select',
      required: true,
      options: [
        { label: 'Staff edit', value: 'staff' },
        { label: 'Pricing rule changed', value: 'rule' },
        { label: 'Supplier cost sync', value: 'supplier' },
        { label: 'System', value: 'system' },
      ],
    },
    { name: 'changedBy', type: 'text' },
  ],
};
