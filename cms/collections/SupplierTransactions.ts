import type { CollectionConfig } from 'payload';
import { nobody, staff } from '../access';

/** Every request we make to a supplier, with its result. Secrets are stripped before writing. Append-only. */
export const SupplierTransactions: CollectionConfig = {
  slug: 'supplier-transactions',
  labels: { singular: 'Supplier request', plural: 'Supplier log' },
  admin: { group: 'Suppliers', useAsTitle: 'action', defaultColumns: ['createdAt', 'action', 'ok', 'error', 'durationMs', 'orderItem'] },
  defaultSort: '-createdAt',
  access: { read: staff('admin', 'billing', 'support'), create: nobody, update: nobody, delete: nobody },
  fields: [
    { type: 'row', fields: [
      { name: 'provider', type: 'text', required: true },
      { name: 'action', type: 'text', required: true, index: true },
      { name: 'ok', type: 'checkbox', label: 'Succeeded' },
      { name: 'durationMs', type: 'number' },
    ] },
    { name: 'error', type: 'text' },
    { name: 'orderItem', type: 'relationship', relationTo: 'order-items', index: true },
    { name: 'request', type: 'json' },
    { name: 'response', type: 'json' },
  ],
};
