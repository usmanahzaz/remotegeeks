import type { FieldAccess, GlobalConfig } from 'payload';
import { isStaffUser, staff } from '../access';
import { audit, actorFrom } from '../audit';
import { revalidateSite } from '../revalidate';

/** Cloud providers Launchpad can say it runs on. Only list a provider here while we really host customer apps on it. */
export const INFRA_PROVIDERS = [
  { value: 'google_cloud', label: 'Google Cloud', trademark: 'Google Cloud is a trademark of Google LLC.' },
  { value: 'aws', label: 'AWS', trademark: 'AWS is a trademark of Amazon.com, Inc. or its affiliates.' },
  { value: 'azure', label: 'Microsoft Azure', trademark: 'Microsoft Azure is a trademark of the Microsoft group of companies.' },
] as const;
export type InfraProvider = (typeof INFRA_PROVIDERS)[number]['value'];

/** Default for a fresh install: INFRA_PROVIDERS env var (comma separated), else Google Cloud. */
export const defaultInfraProviders = (): InfraProvider[] => {
  const known = new Set<string>(INFRA_PROVIDERS.map((p) => p.value));
  const fromEnv = (process.env.INFRA_PROVIDERS ?? '').split(',').map((s) => s.trim()).filter((s) => known.has(s));
  return (fromEnv.length ? fromEnv : ['google_cloud']) as InfraProvider[];
};

// Only the infrastructure badges are read by the public page; everything else is for staff
const staffRead: { read: FieldAccess } = { read: ({ req }) => isStaffUser(req.user) };

export const LaunchpadSettings: GlobalConfig = {
  slug: 'launchpad-settings',
  label: 'Launchpad settings',
  admin: { group: 'Launchpad', description: 'Settings for Launchpad, the app hosting product.' },
  access: { read: () => true, update: staff('admin') },
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        await audit(req.payload, { action: 'launchpad.settings_changed', entity: 'launchpad-settings', meta: { infraProviders: doc.infraProviders, before: previousDoc?.infraProviders }, ...actorFrom(req) });
        revalidateSite('/launchpad');
        return doc;
      },
    ],
  },
  fields: [
    {
      name: 'portalAccess', access: staffRead,
      type: 'select',
      defaultValue: 'auto',
      label: 'Launchpad in the customer portal',
      options: [
        { label: 'Automatic (hidden on live until real servers are connected)', value: 'auto' },
        { label: 'Show to every customer', value: 'everyone' },
        { label: 'Hide from customers', value: 'hidden' },
      ],
      admin: { description: 'Automatic hides Launchpad on the live site while deployments are simulated (preview mode), and shows it everywhere else.' },
    },
    {
      type: 'collapsible',
      label: 'Billing',
      fields: [
        { name: 'trialEnabled', access: staffRead, type: 'checkbox', defaultValue: true, label: 'Accounts without a plan get the trial allowance', admin: { description: 'Off: customers must pick a plan before deploying.' } },
        {
          name: 'trial', access: staffRead,
          type: 'group',
          label: 'Trial allowance',
          admin: { condition: (data) => data?.trialEnabled !== false },
          fields: [
            { type: 'row', fields: [
              { name: 'maxApps', type: 'number', min: 0, defaultValue: 1, label: 'Apps' },
              { name: 'cpus', type: 'number', min: 0.1, defaultValue: 0.5, label: 'vCPU per app', admin: { step: 0.1 } },
              { name: 'memoryMb', type: 'number', min: 128, defaultValue: 512, label: 'Memory per app (MB)' },
            ] },
            { type: 'row', fields: [
              { name: 'maxDatabases', type: 'number', min: 0, defaultValue: 1, label: 'Databases' },
              { name: 'storageGb', type: 'number', min: 0, defaultValue: 1, label: 'Disk space (GB)' },
              { name: 'bandwidthGb', type: 'number', min: 0, defaultValue: 5, label: 'Bandwidth / month (GB)' },
              { name: 'buildMinutes', type: 'number', min: 0, defaultValue: 100, label: 'Build minutes / month' },
              { name: 'aiRequestsPerMonth', type: 'number', min: 0, defaultValue: 20, label: 'Assistant requests / month' },
            ] },
            { name: 'customDomains', type: 'checkbox', defaultValue: false, label: 'Custom domains on the trial' },
            { name: 'backupDays', type: 'number', min: 0, max: 30, defaultValue: 7, label: 'Backups kept (days)' },
          ],
        },
        { type: 'row', fields: [
          { name: 'graceDays', access: staffRead, type: 'number', min: 0, max: 30, defaultValue: 7, label: 'Grace period after a failed payment (days)', admin: { description: 'Apps keep running; then they are suspended.' } },
          { name: 'retentionDays', access: staffRead, type: 'number', min: 7, max: 365, defaultValue: 30, label: 'Keep data after a subscription ends (days)', admin: { description: 'Then it is only marked for deletion; staff delete it.' } },
        ] },
        { name: 'backupAgentSeenAt', access: staffRead, type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' }, description: 'Last time the backup agent on the app server checked in' } },
        { name: 'stripeMeters', access: staffRead, type: 'json', admin: { readOnly: true, description: 'Stripe Billing Meters used for overage (created by the plan sync)' } },
      ],
    },
    {
      type: 'collapsible',
      label: 'Abuse prevention',
      fields: [
        { name: 'abuseBlocklist', access: staffRead, type: 'textarea', label: 'Abuse blocklist', admin: { description: 'One pattern per line (text or a regular expression), checked against repository names, manifests and commands when an app is created or its commands change. Built-in checks already block crypto miners, mining pools and known phishing kits. Lines starting with # are ignored.' } },
      ],
    },
    {
      type: 'collapsible',
      label: 'Servers',
      fields: [
        { name: 'defaultServerRef', access: staffRead, type: 'text', label: 'Server for new apps', admin: { description: 'The deployment engine’s server ID that new apps are placed on. Leave empty to use the engine’s default. Server load is on the admin dashboard.' } },
        { name: 'ramAlertPercent', access: staffRead, type: 'number', defaultValue: 75, min: 50, max: 95, label: 'Warn when server memory is above (%)' },
      ],
    },
    {
      type: 'collapsible',
      label: 'Infrastructure shown on the public page',
      fields: [
        {
          name: 'infraProviders',
          type: 'select',
          hasMany: true,
          options: INFRA_PROVIDERS.map(({ value, label }) => ({ value, label })),
          defaultValue: defaultInfraProviders,
          admin: {
            description:
              'Only tick a provider while customer apps really run on it. The page shows its official logo if a file is in /public/brand/infra/ (e.g. google_cloud.svg), otherwise a text badge, plus the trademark line. Never claim a provider we do not use.',
          },
        },
      ],
    },
  ],
};
