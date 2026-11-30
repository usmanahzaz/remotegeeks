import type { GlobalConfig } from 'payload';
import { staff } from '../access';
import { audit, actorFrom } from '../audit';
import { revalidateSite } from '../revalidate';

/** Cloud providers Launchpad can say it runs on. Only list a provider here while we really host customer apps on it. */
export const INFRA_PROVIDERS = [
  { value: 'google_cloud', label: 'Google Cloud', trademark: 'Google Cloud is a trademark of Google LLC.' },
  { value: 'aws', label: 'AWS', trademark: 'AWS is a trademark of Amazon.com, Inc. or its affiliates.' },
] as const;
export type InfraProvider = (typeof INFRA_PROVIDERS)[number]['value'];

/** Default for a fresh install: INFRA_PROVIDERS env var (comma separated), else Google Cloud. */
export const defaultInfraProviders = (): InfraProvider[] => {
  const known = new Set<string>(INFRA_PROVIDERS.map((p) => p.value));
  const fromEnv = (process.env.INFRA_PROVIDERS ?? '').split(',').map((s) => s.trim()).filter((s) => known.has(s));
  return (fromEnv.length ? fromEnv : ['google_cloud']) as InfraProvider[];
};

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
      name: 'portalAccess',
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
      label: 'Servers',
      fields: [
        { name: 'defaultServerRef', type: 'text', label: 'Server for new apps', admin: { description: 'The deployment engine’s server ID that new apps are placed on. Leave empty to use the engine’s default. Server load is on the admin dashboard.' } },
        { name: 'ramAlertPercent', type: 'number', defaultValue: 75, min: 50, max: 95, label: 'Warn when server memory is above (%)' },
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
