import { APIError, type CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff, staffField, staffOnlyField } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const ITEM_STATUSES = [
  { label: 'Awaiting payment', value: 'awaiting_payment' },
  { label: 'Paid — queued', value: 'paid' },
  { label: 'Setting up', value: 'provisioning' },
  { label: 'Waiting for supplier funds', value: 'waiting_funds' },
  { label: 'Waiting for supplier access', value: 'waiting_supplier' },
  { label: 'Waiting for the customer / registry', value: 'waiting_customer' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Refunded', value: 'refunded' },
] as const;

export const ITEM_KINDS = [
  { label: 'Register domain', value: 'domain_register' },
  { label: 'Transfer domain', value: 'domain_transfer' },
  { label: 'Renew domain', value: 'domain_renew' },
  { label: 'New Premium Email', value: 'email_new' },
  { label: 'Renew Premium Email', value: 'email_renew' },
  { label: 'New Google Workspace', value: 'workspace_new' },
  { label: 'Renew Google Workspace', value: 'workspace_renew' },
] as const;

/**
 * One thing to buy from the supplier. The order engine moves it through ITEM_STATUSES; staff can set a
 * failed item back to "Paid — queued" to retry it. `lockedUntil` stops two workers handling it at once.
 */
export const OrderItems: CollectionConfig = {
  slug: 'order-items',
  labels: { singular: 'Order item', plural: 'Order items' },
  admin: { group: 'Orders', useAsTitle: 'label', defaultColumns: ['label', 'kind', 'status', 'attempts', 'lastError', 'nextAttemptAt'] },
  defaultSort: '-createdAt',
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: staff('admin', 'billing'),
    update: staff('admin', 'billing', 'support'),
    delete: nobody,
  },
  hooks: {
    ...auditHooks('order-items'),
    beforeChange: [
      ({ data }) => {
        if (data.retryNow) Object.assign(data, { retryNow: false, status: 'paid', attempts: 0, nextAttemptAt: null, lastError: null, lockedUntil: null, statusNote: 'Retrying' });
        return data;
      },
    ],
    afterChange: [
      ...auditHooks('order-items').afterChange,
      async ({ doc, previousDoc, req, context }) => {
        // "Refund now" ticked by staff → refund through Stripe
        if (context?.skipRefund || !doc.refund?.requested || previousDoc?.refund?.requested) return doc;
        const { refundItem } = await import('@/lib/billing/refunds');
        const r = await refundItem(req.payload, doc, req);
        if ('error' in r) throw new APIError(`Refund not issued: ${r.error}`, 400, undefined, true);
        return doc;
      },
    ],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'order', type: 'relationship', relationTo: 'orders', required: true, index: true },
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    ] },
    { type: 'row', fields: [
      { name: 'kind', type: 'select', required: true, options: ITEM_KINDS.map((k) => ({ ...k })) },
      { name: 'label', type: 'text', required: true, admin: { description: 'The domain, e.g. example.com' } },
    ] },
    { type: 'row', fields: [
      { name: 'years', type: 'number', min: 1, max: 10, defaultValue: 1 },
      { name: 'quantity', type: 'number', min: 1, defaultValue: 1, admin: { description: 'Mailboxes, for email' } },
      { name: 'amount', type: 'number', required: true, min: 0, admin: { step: 0.01, description: 'What the customer paid for this item (USD)' } },
      { name: 'cost', type: 'number', min: 0, label: 'Wholesale cost', access: { read: staffOnlyField }, admin: { step: 0.01, description: 'What the supplier charges us for this item (USD), recorded when it is provisioned. Editable.' } },
      { name: 'paymentFee', type: 'number', min: 0, access: { read: staffOnlyField }, admin: { step: 0.01, description: 'This item’s share of the card processing fee (USD), recorded from Stripe' } },
    ] },
    { type: 'row', fields: [
      // Money-related: only billing staff and admins change the status (support uses "Retry now")
      { name: 'status', type: 'select', required: true, defaultValue: 'awaiting_payment', index: true, access: { update: staffField('billing', 'admin') }, options: ITEM_STATUSES.map((s) => ({ ...s })) },
      { name: 'attempts', type: 'number', defaultValue: 0, admin: { readOnly: true } },
      { name: 'nextAttemptAt', type: 'date', index: true, admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Clear it to retry now' } },
    ] },
    { name: 'retryNow', type: 'checkbox', label: 'Retry now', admin: { description: 'Tick and save to queue a failed or stuck item again (clears the error and attempt count).', condition: (data) => ['failed', 'waiting_funds', 'waiting_supplier', 'provisioning'].includes(data?.status) } },
    { name: 'lastError', type: 'textarea', access: { read: staffOnlyField }, admin: { readOnly: true } },
    { name: 'statusNote', type: 'text', admin: { description: 'Shown to the customer while it is in progress' } },
    {
      name: 'details',
      type: 'json',
      access: { read: ({ req }) => !isCustomerUser(req.user) },
      admin: { description: 'Nameservers, privacy, registrant contact, plan. The transfer code is stored encrypted.' },
    },
    { type: 'row', fields: [
      { name: 'supplierOrderId', type: 'text', index: true, access: { read: staffOnlyField }, admin: { readOnly: true } },
      { name: 'supplierStatus', type: 'text', access: { read: staffOnlyField }, admin: { readOnly: true } },
    ] },
    { type: 'row', fields: [
      { name: 'service', type: 'relationship', relationTo: 'services', admin: { readOnly: true } },
      { name: 'domain', type: 'relationship', relationTo: 'domains', admin: { readOnly: true } },
    ] },
    {
      name: 'refund',
      type: 'group',
      label: 'Refund',
      access: { read: ({ req }) => !isCustomerUser(req.user), update: staffField('billing', 'admin') },
      admin: { description: 'Tick “Refund now” and save to refund this item through Stripe. The customer is emailed.' },
      fields: [
        { type: 'row', fields: [
          { name: 'requested', type: 'checkbox', label: 'Refund now', admin: { condition: (_, s) => !s?.refundedAt } },
          { name: 'amount', type: 'number', min: 0, admin: { step: 0.01, description: 'Leave empty to refund the full item amount', condition: (_, s) => !s?.refundedAt } },
        ] },
        { name: 'reason', type: 'text' },
        { type: 'row', fields: [
          { name: 'refundedAmount', type: 'number', admin: { readOnly: true } },
          { name: 'refundedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
          { name: 'stripeRefundId', type: 'text', admin: { readOnly: true } },
        ] },
      ],
    },
    { name: 'lockedUntil', type: 'date', admin: { hidden: true } },
    { name: 'completedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
  ],
};
