import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, ownerOrAdmin, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const SERVICE_STATUSES = [
  { label: 'Awaiting payment', value: 'pending_payment' },
  { label: 'Setting up', value: 'provisioning' },
  { label: 'Active', value: 'active' },
  { label: 'Payment overdue', value: 'past_due' },
  { label: 'Suspended', value: 'suspended' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Setup failed', value: 'failed' },
] as const;

/** One per purchased plan. Created by checkout fulfilment; status follows the Stripe subscription. */
export const Services: CollectionConfig = {
  slug: 'services',
  admin: { group: 'Customers', useAsTitle: 'label', defaultColumns: ['label', 'organisation', 'plan', 'status', 'currentPeriodEnd'] },
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: staff('support', 'billing'),
    update: staff('support', 'billing'),
    delete: ownerOrAdmin,
  },
  hooks: auditHooks('services'),
  fields: [
    { name: 'label', type: 'text', required: true, admin: { description: 'Domain for websites, project name for cloud' } },
    {
      type: 'row',
      fields: [
        { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
        { name: 'plan', type: 'relationship', relationTo: 'plans', admin: { description: 'Hosting plans only; domains and email have none' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'product', type: 'select', required: true, options: [{ label: 'Domain', value: 'domain' }, { label: 'Premium Email', value: 'email' }, { label: 'Google Workspace', value: 'workspace' }, { label: 'Web Hosting', value: 'web' }, { label: 'Cloud Hosting', value: 'cloud' }, { label: 'Launchpad', value: 'launchpad' }, { label: 'RemoteGeeks Build', value: 'build' }] },
        { name: 'status', type: 'select', required: true, defaultValue: 'pending_payment', index: true, options: SERVICE_STATUSES.map((s) => ({ ...s })) },
        { name: 'interval', type: 'select', options: [{ label: 'Monthly', value: 'month' }, { label: 'Yearly', value: 'year' }] },
      ],
    },
    { name: 'domain', type: 'text' },
    {
      type: 'row',
      admin: { condition: (data) => data?.product === 'email' || data?.product === 'workspace' },
      fields: [
        { name: 'emailPlan', type: 'relationship', relationTo: 'email-plans' },
        { name: 'quantity', type: 'number', min: 1, label: 'Mailboxes' },
      ],
    },
    {
      type: 'row',
      admin: { condition: (data) => data?.product === 'email' || data?.product === 'workspace' || data?.product === 'domain' },
      fields: [
        { name: 'supplierOrderId', type: 'text', index: true, admin: { readOnly: true } },
        { name: 'supplierStatus', type: 'text', admin: { readOnly: true } },
      ],
    },
    {
      // Premium Email: where the domain's DNS lives and how far setup has got (written by lib/email/setup.ts)
      name: 'emailSetup',
      type: 'group',
      label: 'Email setup',
      admin: { condition: (data) => data?.product === 'email' || data?.product === 'workspace', description: 'Filled in automatically from live DNS checks.' },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'stage', type: 'select', options: [{ label: 'Provisioned', value: 'provisioned' }, { label: 'DNS needed', value: 'dns_needed' }, { label: 'DNS saved — waiting to propagate', value: 'dns_saved' }, { label: 'Ready', value: 'ready' }], admin: { readOnly: true } },
            { name: 'dnsHosting', type: 'select', options: [{ label: 'RemoteGeeks DNS', value: 'remotegeeks' }, { label: 'Cloudflare', value: 'cloudflare' }, { label: 'Another provider', value: 'external' }, { label: 'Unknown', value: 'unknown' }], admin: { readOnly: true } },
            { name: 'dnsProvider', type: 'text', admin: { readOnly: true, description: 'Detected from the nameservers' } },
          ],
        },
        { name: 'nameservers', type: 'json', admin: { readOnly: true } },
        { name: 'lastCheck', type: 'json', admin: { readOnly: true, description: 'Latest DNS verification result' } },
        {
          type: 'row',
          fields: [
            { name: 'checkedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
            { name: 'autoConfiguredAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
            { name: 'readyAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
          ],
        },
      ],
    },
    {
      // Launchpad: billing state written by lib/launchpad/billing-sync.ts (see docs/launchpad/BILLING_SYNC.md)
      name: 'launchpadBilling',
      type: 'group',
      label: 'Launchpad billing',
      admin: { condition: (data) => data?.product === 'launchpad', description: 'Filled in automatically from Stripe and the billing sync.' },
      fields: [
        { type: 'row', fields: [
          { name: 'graceEndsAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'Payment failed: apps are suspended after this' } },
          { name: 'suspendedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
          { name: 'deleteAfter', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'Subscription ended: data kept until then, then eligible for deletion (never automatic)' } },
        ] },
        { name: 'pendingPlan', type: 'relationship', relationTo: 'plans', admin: { readOnly: true, description: 'Downgrade scheduled for the end of the period' } },
        { name: 'notices', type: 'json', admin: { readOnly: true, description: 'Which billing emails were sent (so each goes once)' } },
        { name: 'metering', type: 'json', admin: { readOnly: true, description: 'Usage reported to Stripe this period' } },
      ],
    },
    { name: 'currentPeriodEnd', type: 'date', label: 'Renews / ends' },
    { name: 'cancelAtPeriodEnd', type: 'checkbox' },
    { name: 'activatedAt', type: 'date', admin: { description: 'When the service was first set up and running (set by provisioning, or by staff for now).' } },
    {
      type: 'collapsible',
      label: 'Stripe',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'stripeSubscriptionId', type: 'text', unique: true, index: true, admin: { readOnly: true } },
        { name: 'stripeCheckoutSessionId', type: 'text', unique: true, index: true, admin: { readOnly: true } },
      ],
    },
    { name: 'staffNotes', type: 'textarea', access: { read: ({ req }) => !isCustomerUser(req.user) }, admin: { position: 'sidebar' } },
  ],
};
