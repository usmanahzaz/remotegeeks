import type { CollectionConfig } from 'payload';
import { everyone, staff } from '../access';
import { auditHooks } from '../audit';

/**
 * The plan catalogue: one source for website pricing, checkout and Stripe.
 * Saving a plan syncs its product and prices to Stripe (see lib/billing/sync.ts).
 */
export const Plans: CollectionConfig = {
  slug: 'plans',
  admin: {
    group: 'Billing',
    useAsTitle: 'name',
    defaultColumns: ['name', 'product', 'monthlyPrice', 'yearlyPrice', 'active', 'stripeSyncedAt'],
    description: 'Prices are in US dollars. Saving a plan updates the website and Stripe.',
  },
  defaultSort: 'sortOrder',
  access: { read: everyone, create: staff('admin', 'billing'), update: staff('admin', 'billing'), delete: staff('admin') },
  hooks: {
    ...auditHooks('plans'),
    afterChange: [
      ...auditHooks('plans').afterChange,
      async ({ doc, req, context }) => {
        if (context?.skipStripeSync) return doc;
        const { syncPlanToStripe } = await import('@/lib/billing/sync');
        await syncPlanToStripe(req.payload, doc);
        return doc;
      },
    ],
  },
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'slug', type: 'text', required: true, unique: true, index: true, admin: { description: 'Used in checkout links, e.g. web-business' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'product', type: 'select', required: true, options: [{ label: 'Web Hosting', value: 'web' }, { label: 'Cloud Hosting', value: 'cloud' }, { label: 'Launchpad', value: 'launchpad' }] },
        { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { description: 'Lower shows first' } },
      ],
    },
    { name: 'blurb', type: 'textarea', required: true },
    {
      type: 'row',
      fields: [
        { name: 'monthlyPrice', type: 'number', required: true, min: 0, admin: { step: 0.01, description: 'USD per month, billed monthly' } },
        { name: 'yearlyPrice', type: 'number', min: 0, admin: { step: 0.01, description: 'USD per year, billed yearly. Leave empty for monthly only.' } },
      ],
    },
    { name: 'usageBased', type: 'checkbox', label: 'Plus usage', admin: { description: 'Shows “+ usage” after the price (Cloud). Metered usage billing arrives in milestone 6.' } },
    {
      type: 'row',
      fields: [
        { name: 'cta', type: 'text', required: true, label: 'Button text' },
        { name: 'featured', type: 'checkbox', label: 'Most popular' },
        { name: 'active', type: 'checkbox', defaultValue: true, admin: { description: 'Inactive plans are hidden and can’t be bought' } },
      ],
    },
    { name: 'features', type: 'array', fields: [{ name: 'text', type: 'text', required: true }] },
    {
      name: 'provisioning',
      type: 'group',
      admin: { description: 'Used when services are created automatically (milestones 2 and 5).' },
      fields: [
        { name: 'whmPackage', type: 'text', label: 'WHM package name' },
        { name: 'cloudSize', type: 'text', label: 'Cloud resource size' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Stripe',
      admin: { position: 'sidebar', initCollapsed: false },
      fields: [
        { name: 'stripeProductId', type: 'text', admin: { readOnly: true } },
        { name: 'stripeMonthlyPriceId', type: 'text', admin: { readOnly: true } },
        { name: 'stripeYearlyPriceId', type: 'text', admin: { readOnly: true } },
        { name: 'stripeSyncedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'stripeSyncError', type: 'text', admin: { readOnly: true } },
      ],
    },
  ],
};
