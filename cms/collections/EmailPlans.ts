import type { CollectionConfig } from 'payload';
import { staff } from '../access';
import { auditHooks } from '../audit';
import { autoPriceHook, pricingFields, pricingSettings, priceHistoryHook, type PriceKind } from '../pricing';

export const EMAIL_KINDS: PriceKind[] = [
  { key: 'monthly', label: 'Monthly', hint: 'per mailbox per month, billed monthly' },
  { key: 'yearly', label: 'Yearly', hint: 'per mailbox per year, billed yearly' },
];

/** Titan Premium Email plans resold from ResellerClub. Priced per mailbox. */
export const EmailPlans: CollectionConfig = {
  slug: 'email-plans',
  labels: { singular: 'Email plan', plural: 'Email plans' },
  admin: {
    group: 'Pricing',
    useAsTitle: 'name',
    defaultColumns: ['name', 'enabled', 'costMonthly', 'priceMonthly', 'marginMonthly', 'priceYearly', 'marginYearly', 'priceMode'],
    description: 'Prices are in US dollars per mailbox. Only enabled plans are offered in the portal.',
  },
  defaultSort: 'sortOrder',
  access: { read: staff('admin', 'billing', 'support'), create: staff('admin', 'billing'), update: staff('admin', 'billing'), delete: staff('admin') },
  hooks: {
    beforeOperation: [
      async ({ req, operation }) => {
        if (operation === 'read') req.context.minMarginPercent = (await pricingSettings(req.payload, req)).minMarginPercent;
      },
    ],
    beforeChange: [autoPriceHook('email-plans', EMAIL_KINDS, EMAIL_KINDS.slice(0, 1), 'this plan')],
    afterChange: [...auditHooks('email-plans').afterChange, priceHistoryHook('email-plans', EMAIL_KINDS, 'name')],
    afterDelete: auditHooks('email-plans').afterDelete,
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, admin: { description: 'Shown to customers, e.g. Business Starter' } },
        { name: 'slug', type: 'text', required: true, unique: true, index: true, admin: { description: 'Used in links, e.g. email-starter' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'enabled', type: 'checkbox', defaultValue: false, admin: { description: 'Customers can buy it' } },
        { name: 'featured', type: 'checkbox', label: 'Most popular' },
        { name: 'sortOrder', type: 'number', defaultValue: 100 },
      ],
    },
    {
      name: 'tier',
      type: 'select',
      options: [{ label: 'Professional', value: 'professional' }, { label: 'Business', value: 'business' }, { label: 'Enterprise', value: 'enterprise' }],
      admin: { description: 'Which Titan plan this is. Its features, storage and comparison come from this (set automatically by the price sync).' },
    },
    { name: 'blurb', type: 'textarea', admin: { description: 'Optional. Leave empty to use the standard line for the tier.' } },
    {
      type: 'row',
      fields: [
        { name: 'storageGb', type: 'number', min: 0, label: 'Storage per mailbox (GB)' },
        { name: 'minMailboxes', type: 'number', defaultValue: 1, min: 1 },
      ],
    },
    { name: 'features', type: 'array', admin: { description: 'Optional. Leave empty to show the standard highlights for the tier.' }, fields: [{ name: 'text', type: 'text', required: true }] },
    ...pricingFields(EMAIL_KINDS, 'USD per mailbox'),
    {
      type: 'collapsible',
      label: 'Supplier',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'providerPlanId', type: 'text', label: 'ResellerClub plan ID', admin: { description: 'Filled in when the ResellerClub connection is set up (milestone 4)' } },
        { name: 'costSyncedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
  ],
};
