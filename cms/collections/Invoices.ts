import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, ownerOrAdmin } from '../access';
import { customerOrgIds } from './Organisations';

/** Mirror of Stripe invoices (Stripe stays the source of truth). Written by webhooks/fulfilment only. */
export const Invoices: CollectionConfig = {
  slug: 'invoices',
  admin: { group: 'Billing', useAsTitle: 'number', defaultColumns: ['number', 'organisation', 'status', 'total', 'issuedAt'] },
  defaultSort: '-issuedAt',
  access: {
    // Owners and billing members only — developers don't see money
    read: async ({ req }) =>
      isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req, ['owner', 'billing']) } } : (customerStaff({ req }) as boolean),
    create: nobody,
    update: nobody,
    delete: ownerOrAdmin,
  },
  fields: [
    { name: 'number', type: 'text' },
    { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    { name: 'stripeInvoiceId', type: 'text', required: true, unique: true, index: true },
    { name: 'stripeSubscriptionId', type: 'text', index: true },
    { name: 'status', type: 'select', options: ['draft', 'open', 'paid', 'void', 'uncollectible'] },
    { name: 'currency', type: 'text' },
    { name: 'total', type: 'number', admin: { description: 'In cents' } },
    { name: 'amountDue', type: 'number', admin: { description: 'In cents' } },
    { name: 'tax', type: 'number', admin: { description: 'In cents' } },
    { name: 'hostedInvoiceUrl', type: 'text' },
    { name: 'invoicePdf', type: 'text' },
    { name: 'issuedAt', type: 'date' },
    { name: 'periodStart', type: 'date' },
    { name: 'periodEnd', type: 'date' },
  ],
};
