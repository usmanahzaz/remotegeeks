/**
 * What each Titan plan includes — shown in the portal and on the Premium Email page.
 * Prices never live here: they come from Pricing → Email plans. Each email plan in the admin has a
 * "tier" that links it to one of these. Facts follow Titan's plan comparison; wording is ours.
 */
export type Tier = 'professional' | 'business' | 'enterprise';
export const TIERS: Tier[] = ['professional', 'business', 'enterprise'];

export const TIER_INFO: Record<Tier, { name: string; tagline: string; storageGb: number; highlights: string[] }> = {
  professional: {
    name: 'Professional',
    tagline: 'For personal sites and side projects',
    storageGb: 5,
    highlights: ['5 GB storage per mailbox', 'Webmail plus iPhone and Android apps', 'Calendar and contacts built in', 'Spam filtering', '1 alias per mailbox'],
  },
  business: {
    name: 'Business',
    tagline: 'For freelancers and small teams',
    storageGb: 10,
    highlights: ['10 GB storage per mailbox', 'Virus and spam protection', 'Several accounts in one inbox', 'Read receipts and email templates', '10 aliases per mailbox'],
  },
  enterprise: {
    name: 'Enterprise',
    tagline: 'For growing businesses',
    storageGb: 50,
    highlights: ['50 GB storage per mailbox', 'Unlimited read receipts and templates', 'Send later, follow-up reminders and undo send', 'Priority inbox and two-factor sign-in', 'HTML signatures and emails'],
  },
};

type Cell = boolean | string;
export const COMPARISON: { group: string; rows: { label: string; values: [Cell, Cell, Cell] }[] }[] = [
  {
    group: 'Essentials',
    rows: [
      { label: 'Storage per mailbox', values: ['5 GB', '10 GB', '50 GB'] },
      { label: 'Webmail and mobile apps', values: [true, true, true] },
      { label: 'Calendar and contacts', values: [true, true, true] },
      { label: 'Spam protection', values: [true, true, true] },
      { label: 'Virus protection', values: [false, true, true] },
      { label: 'Aliases per mailbox', values: ['1', '10', '10'] },
      { label: 'External forwarders', values: ['1', '3', '3'] },
    ],
  },
  {
    group: 'Productivity',
    rows: [
      { label: 'Several accounts in one inbox', values: [false, true, true] },
      { label: 'Read receipts', values: [false, '10', 'Unlimited'] },
      { label: 'Email templates', values: [false, '1', 'Unlimited'] },
      { label: 'Contact groups', values: [false, '1', 'Unlimited'] },
      { label: 'Block senders and allowlist', values: [false, true, true] },
      { label: 'Send later', values: [false, false, true] },
      { label: 'Follow-up reminders', values: [false, false, true] },
      { label: 'Priority inbox', values: [false, false, true] },
      { label: 'Undo send', values: [false, false, true] },
      { label: 'Grammar and spell check', values: [false, false, true] },
      { label: 'Fast search', values: [false, false, true] },
      { label: 'HTML emails and signatures', values: [false, false, true] },
      { label: 'Send as an alias', values: [false, false, true] },
      { label: 'Two-factor sign-in', values: [false, false, true] },
    ],
  },
  {
    group: 'Included with every plan',
    rows: [
      { label: 'Auto-reply and forwarding', values: [true, true, true] },
      { label: 'Catch-all address', values: [true, true, true] },
      { label: 'Mail rules and advanced search', values: [true, true, true] },
      { label: 'Import existing email and contacts', values: [true, true, true] },
      { label: 'Encryption and custom DKIM', values: [true, true, true] },
      { label: 'IMAP and POP3 for any mail app', values: [true, true, true] },
      { label: 'Free setup and 24/7 support', values: [true, true, true] },
    ],
  },
];

/** Best guess of the tier from a supplier plan name ("Titan Enterprise", "Business", …). */
export function tierFromName(name: string): Tier | null {
  const n = name.toLowerCase();
  if (n.includes('enterprise') || n.includes('ultra')) return 'enterprise';
  if (n.includes('business')) return 'business';
  if (n.includes('professional') || n.includes('pro')) return 'professional';
  return null;
}
