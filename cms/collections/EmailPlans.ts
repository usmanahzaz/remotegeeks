import type { CollectionConfig } from 'payload';
import { staff } from '../access';
import { auditHooks } from '../audit';
import { autoPriceHook, pricingFields, pricingSettings, priceHistoryHook, type PriceKind } from '../pricing';

export const EMAIL_KINDS: PriceKind[] = [
  { key: 'monthly', label: 'Monthly', hint: 'per mailbox per month, billed monthly' },
  { key: 'yearly', label: 'Yearly', hint: 'per mailbox per year, billed yearly' },
];

/** Email plans resold from ResellerClub, priced per mailbox/user: Titan Premium Email and Google Workspace ("family"). */
export const EmailPlans: CollectionConfig = {
  slug: 'email-plans',
  labels: { singular: 'Email / Workspace plan', plural: 'Email & Workspace plans' },
  admin: {
    group: 'Pricing',
    useAsTitle: 'name',
    defaultColumns: ['name', 'family', 'enabled', 'costMonthly', 'priceMonthly', 'marginMonthly', 'priceYearly', 'marginYearly', 'priceMode'],
    description: 'Titan Email and Google Workspace plans (use “Titan Email plans” / “Google Workspace plans” in the sidebar to see one product). Prices are in US dollars per mailbox / user per month or year. Typing a price switches it to Manual; tick “Keep my wholesale cost” to stop the sync changing costs.',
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
      type: 'row',
      fields: [
        { name: 'family', type: 'select', defaultValue: 'titan', required: true, index: true, options: [{ label: 'Premium Email (Titan)', value: 'titan' }, { label: 'Google Workspace', value: 'google' }], admin: { description: 'Which product this plan belongs to' } },
        {
          name: 'tier',
          type: 'select',
          options: [
            { label: 'Professional', value: 'professional' }, { label: 'Business', value: 'business' }, { label: 'Enterprise', value: 'enterprise' },
            { label: 'Business Starter', value: 'gw_starter' }, { label: 'Business Standard', value: 'gw_standard' }, { label: 'Business Plus', value: 'gw_plus' }, { label: 'Enterprise (Google)', value: 'gw_enterprise' },
          ],
          admin: { description: 'Which plan this is. Its features, storage and comparison come from this (set automatically by the price sync).' },
        },
      ],
    },
    { name: 'blurb', type: 'textarea', admin: { description: 'Optional. Leave empty to use the standard line for the tier.' } },
    {
      type: 'row',
      fields: [
        { name: 'storageGb', type: 'number', min: 0, label: 'Storage per mailbox (GB)' },
        { name: 'minMailboxes', type: 'number', defaultValue: 1, min: 1, label: 'Minimum mailboxes / users' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Introductory offer and sales',
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'introPercent', type: 'number', min: 0, max: 90, label: 'Intro discount %', admin: { description: 'e.g. 10 = 10% off the monthly price. Leave empty for no offer. Monthly billing only.' } },
            { name: 'introMonths', type: 'number', min: 1, max: 36, label: 'For how many months', admin: { description: 'e.g. 12. After this, the regular monthly price applies automatically.' } },
          ],
        },
        { name: 'contactSales', type: 'checkbox', label: 'Contact sales instead of buying online', admin: { description: 'Shows “Let’s talk” and a Contact sales button (e.g. Enterprise). Not sold in checkout.' } },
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
