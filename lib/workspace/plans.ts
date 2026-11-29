/**
 * What each Google Workspace plan includes — shown on /google-workspace and in the portal.
 * Prices never live here: they come from Pricing → Email plans (family "Google Workspace"), synced from
 * ResellerClub or set by staff. Facts follow Google's published plan comparison; the wording is ours.
 * Google changes plan details from time to time — keep this in step with workspace.google.com/pricing.
 */
export type GwTier = 'gw_starter' | 'gw_standard' | 'gw_plus' | 'gw_enterprise';
export const GW_TIERS: GwTier[] = ['gw_starter', 'gw_standard', 'gw_plus', 'gw_enterprise'];

export const GW_TIER_INFO: Record<GwTier, { name: string; tagline: string; storage: string; storageGb: number; meet: string; highlights: string[] }> = {
  gw_starter: {
    name: 'Business Starter',
    tagline: 'Professional email and the essentials',
    storage: '30 GB per user',
    storageGb: 30,
    meet: '100 participants',
    highlights: ['Gmail on your own domain', '30 GB cloud storage per user', 'Video meetings with up to 100 people', 'Docs, Sheets, Slides and Calendar', 'Gemini AI assistant in Gmail'],
  },
  gw_standard: {
    name: 'Business Standard',
    tagline: 'More storage, recordings and AI in your apps',
    storage: '2 TB per user',
    storageGb: 2048,
    meet: '150 participants + recording',
    highlights: ['Everything in Starter', '2 TB cloud storage per user', 'Meetings with 150 people, plus recording', 'Shared team drives', 'Gemini in Gmail, Docs, Sheets and Meet'],
  },
  gw_plus: {
    name: 'Business Plus',
    tagline: 'Extra security and compliance',
    storage: '5 TB per user',
    storageGb: 5120,
    meet: '500 participants + attendance tracking',
    highlights: ['Everything in Standard', '5 TB cloud storage per user', 'Meetings with 500 people', 'Vault for eDiscovery and retention', 'Advanced security and device management'],
  },
  gw_enterprise: {
    name: 'Enterprise',
    tagline: 'For larger organisations',
    storage: '5 TB per user, expandable',
    storageGb: 5120,
    meet: '1,000 participants + noise cancellation',
    highlights: ['Everything in Plus', 'Meetings with up to 1,000 people', 'Enterprise-grade security and data controls', 'Data regions and advanced compliance', 'Premium Gemini features'],
  },
};

export function gwTierFromName(name: string): GwTier | null {
  const n = name.toLowerCase();
  if (/enterprise/.test(n)) return 'gw_enterprise';
  if (/plus/.test(n)) return 'gw_plus';
  if (/standard/.test(n)) return 'gw_standard';
  if (/starter|basic|default/.test(n)) return 'gw_starter';
  return null;
}

type Cell = boolean | string;
/** Columns follow GW_TIERS; the page shows only the plans that are on sale. */
export const GW_COMPARISON: { group: string; rows: { label: string; values: [Cell, Cell, Cell, Cell] }[] }[] = [
  {
    group: 'Email and storage',
    rows: [
      { label: 'Gmail on your own domain', values: [true, true, true, true] },
      { label: 'Cloud storage', values: ['30 GB / user', '2 TB / user', '5 TB / user', '5 TB / user +'] },
      { label: 'Shared team drives', values: [false, true, true, true] },
      { label: 'Email aliases and groups', values: [true, true, true, true] },
    ],
  },
  {
    group: 'Meetings and collaboration',
    rows: [
      { label: 'Google Meet participants', values: ['100', '150', '500', '1,000'] },
      { label: 'Meeting recordings', values: [false, true, true, true] },
      { label: 'Docs, Sheets, Slides, Forms', values: [true, true, true, true] },
      { label: 'Shared calendars and booking pages', values: [true, true, true, true] },
    ],
  },
  {
    group: 'Gemini AI',
    rows: [
      { label: 'Gemini in Gmail', values: [true, true, true, true] },
      { label: 'Gemini in Docs, Sheets and Meet', values: [false, true, true, true] },
      { label: 'NotebookLM', values: [false, true, true, true] },
    ],
  },
  {
    group: 'Security and admin',
    rows: [
      { label: 'Two-step verification and admin console', values: [true, true, true, true] },
      { label: 'Vault (retention and eDiscovery)', values: [false, false, true, true] },
      { label: 'Advanced endpoint management', values: [false, false, true, true] },
      { label: 'Data regions and enterprise controls', values: [false, false, false, true] },
    ],
  },
];
