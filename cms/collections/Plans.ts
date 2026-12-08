import type { CollectionConfig } from 'payload';
import { staff, staffOnlyField, staffRole } from '../access';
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
  // Visitors and customers see plans on sale only; staff see all of them
  access: { read: ({ req }) => (staffRole(req.user) ? true : { active: { equals: true } }), create: staff('admin', 'billing'), update: staff('admin', 'billing'), delete: staff('admin') },
  hooks: {
    ...auditHooks('plans'),
    afterChange: [
      ...auditHooks('plans').afterChange,
      async ({ doc, req, context }) => {
        if (context?.skipStripeSync) return doc;
        const { syncPlanToStripe } = await import('@/lib/billing/sync');
        await syncPlanToStripe(req.payload, doc, req); // same transaction, or the save deadlocks on its own row lock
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
        { name: 'product', type: 'select', required: true, options: [{ label: 'Web Hosting', value: 'web' }, { label: 'Cloud Hosting', value: 'cloud' }, { label: 'Launchpad', value: 'launchpad' }, { label: 'RemoteGeeks Build', value: 'build' }] },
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
      name: 'launchpad',
      type: 'group',
      label: 'Launchpad allowance',
      admin: { condition: (data) => data?.product === 'launchpad', description: 'What a Launchpad customer on this plan may use. The entitlements service reads these for every action.' },
      fields: [
        { type: 'row', fields: [
          { name: 'maxApps', type: 'number', min: 0, defaultValue: 1, label: 'Apps' },
          { name: 'cpus', type: 'number', min: 0.1, defaultValue: 0.5, label: 'vCPU per app', admin: { step: 0.1 } },
          { name: 'memoryMb', type: 'number', min: 128, defaultValue: 512, label: 'Memory per app (MB)' },
        ] },
        { type: 'row', fields: [
          { name: 'bandwidthGb', type: 'number', min: 0, defaultValue: 5, label: 'Bandwidth / month (GB)' },
          { name: 'buildMinutes', type: 'number', min: 0, defaultValue: 300, label: 'Build minutes / month' },
          { name: 'aiRequestsPerMonth', type: 'number', min: 0, defaultValue: 50, label: 'Assistant requests / month' },
        ] },
        { type: 'row', fields: [
          { name: 'maxDatabases', type: 'number', min: 0, defaultValue: 0, label: 'Databases' },
          { name: 'storageGb', type: 'number', min: 0, defaultValue: 1, label: 'Disk space (GB, whole account)', admin: { description: 'Hard limit for all apps’ /data folders and databases together. Enforced on the app server.' } },
          { name: 'customDomains', type: 'checkbox', defaultValue: false, label: 'Custom domains' },
          { name: 'previewDeploys', type: 'checkbox', defaultValue: false, label: 'Preview deployments' },
          { name: 'sleepWhenIdle', type: 'checkbox', defaultValue: false, label: 'Apps sleep when idle' },
        ] },
        { type: 'row', fields: [
          { name: 'backupDays', type: 'number', min: 0, max: 90, defaultValue: 7, label: 'Backups kept (days)', admin: { description: 'Each app’s files and databases are copied off the server and kept this long. 0 = no backups.' } },
          { name: 'backupEveryHours', type: 'number', min: 1, max: 24, defaultValue: 24, label: 'Back up every (hours)', admin: { description: '24 = once a day.' } },
        ] },
        {
          type: 'collapsible',
          label: 'Usage above the allowance (overage)',
          fields: [
            { name: 'allowOverage', type: 'checkbox', defaultValue: false, label: 'Bill usage above the allowance', admin: { description: 'Off: usage stops at the allowance (new builds and assistant requests are blocked). On: extra usage is billed at these prices through Stripe meters.' } },
            { type: 'row', fields: [
              { name: 'overageBandwidthPerGb', type: 'number', min: 0, label: 'USD per extra GB', admin: { step: 0.01 } },
              { name: 'overageBuildMinute', type: 'number', min: 0, label: 'USD per extra build minute', admin: { step: 0.001 } },
              { name: 'overageAiRequest', type: 'number', min: 0, label: 'USD per extra assistant request', admin: { step: 0.001 } },
            ] },
            { name: 'stripeOveragePrices', access: { read: staffOnlyField }, type: 'json', admin: { readOnly: true, description: 'Metered Stripe prices (set by the sync)' } },
          ],
        },
      ],
    },
    {
      name: 'build',
      type: 'group',
      label: 'Build allowance',
      admin: { condition: (data) => data?.product === 'build', description: 'What a RemoteGeeks Build customer on this plan gets. Read by lib/build/plans.ts for every message and every “Go live”.' },
      fields: [
        { type: 'row', fields: [
          { name: 'messages', type: 'number', min: 0, defaultValue: 10, label: 'Messages / month', admin: { description: 'Unused messages don’t carry over to the next month' } },
          { name: 'liveSites', type: 'number', min: 0, defaultValue: 1, label: 'Live sites', admin: { description: '0 = unlimited (fair use)' } },
          { name: 'mobileApps', type: 'number', min: 0, defaultValue: 0, label: 'Mobile apps' },
          { name: 'engineerHours', type: 'number', min: 0, defaultValue: 0, label: 'Engineer hours / month' },
        ] },
        { type: 'row', fields: [
          { name: 'code', type: 'checkbox', defaultValue: false, label: 'Code tab, download and GitHub' },
          { name: 'database', type: 'checkbox', defaultValue: false, label: 'Database and sign-in' },
          { name: 'customDomain', type: 'checkbox', defaultValue: false, label: 'Own domain' },
          { name: 'badge', type: 'checkbox', defaultValue: true, label: '“Built with RemoteGeeks” badge' },
        ] },
        { name: 'costCapUsd', type: 'number', min: 0, access: { read: staffOnlyField }, label: 'Hidden AI cost ceiling (USD / month)', admin: { step: 0.01, description: 'Building pauses at this real AI cost until the next month or a top-up. Customers never see it.' } },
      ],
    },
    {
      name: 'provisioning',
      type: 'group',
      access: { read: staffOnlyField },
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
        { name: 'stripeProductId', access: { read: staffOnlyField }, type: 'text', admin: { readOnly: true } },
        { name: 'stripeMonthlyPriceId', access: { read: staffOnlyField }, type: 'text', admin: { readOnly: true } },
        { name: 'stripeYearlyPriceId', access: { read: staffOnlyField }, type: 'text', admin: { readOnly: true } },
        { name: 'stripeSyncedAt', access: { read: staffOnlyField }, type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'stripeSyncError', access: { read: staffOnlyField }, type: 'text', admin: { readOnly: true } },
      ],
    },
  ],
};
