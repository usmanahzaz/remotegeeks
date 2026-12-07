import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const ORDER_STATUSES = [
  { label: 'Awaiting payment', value: 'awaiting_payment' },
  { label: 'Processing', value: 'processing' },
  { label: 'Completed', value: 'completed' },
  { label: 'Needs attention', value: 'attention' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Refunded', value: 'refunded' },
] as const;

/** One checkout. Its status follows its items (see lib/orders/engine.ts). */
export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: { group: 'Orders', useAsTitle: 'reference', defaultColumns: ['reference', 'organisation', 'status', 'total', 'paidAt', 'createdAt'] },
  defaultSort: '-createdAt',
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: staff('admin', 'billing'),
    update: staff('admin', 'billing', 'support'),
    delete: nobody,
  },
  hooks: auditHooks('orders'),
  fields: [
    { name: 'reference', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true, description: 'Shown to the customer, e.g. RG-7K2M9Q' } },
    { type: 'row', fields: [
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
      { name: 'customer', type: 'relationship', relationTo: 'customers' },
    ] },
    { type: 'row', fields: [
      { name: 'status', type: 'select', required: true, defaultValue: 'awaiting_payment', index: true, options: ORDER_STATUSES.map((s) => ({ ...s })) },
      { name: 'total', type: 'number', required: true, min: 0, admin: { step: 0.01, description: 'USD' } },
      { name: 'currency', type: 'text', defaultValue: 'USD', admin: { readOnly: true } },
    ] },
    { type: 'row', fields: [
      { name: 'paidAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
      { name: 'completedAt', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    ] },
    { name: 'items', type: 'join', collection: 'order-items', on: 'order' },
    {
      type: 'collapsible', label: 'Stripe', admin: { position: 'sidebar' },
      fields: [
        { name: 'stripeCheckoutSessionId', type: 'text', unique: true, index: true, admin: { readOnly: true } },
        { name: 'stripePaymentIntentId', type: 'text', index: true, admin: { readOnly: true } },
        { name: 'stripeInvoiceId', type: 'text', unique: true, index: true, admin: { readOnly: true, description: 'Subscription renewals' } },
        { name: 'chargeAttempts', type: 'number', admin: { readOnly: true, description: 'Automatic renewal charges tried' } },
        { name: 'lastChargeAt', type: 'date', admin: { readOnly: true } },
        { name: 'stripeSubscriptionId', type: 'text', index: true, admin: { readOnly: true, description: 'For email plans (billed monthly or yearly)' } },
      ],
    },
    { name: 'staffNotes', type: 'textarea', access: { read: ({ req }) => !isCustomerUser(req.user) }, admin: { position: 'sidebar' } },
  ],
};
