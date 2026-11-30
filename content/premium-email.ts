import type { IconName } from '@/components/Icon';
import type { Feature } from '@/components/ui';
import type { FaqItem } from '@/components/interactive';

type Link = { label: string; href: string };

/** Premium Email page content. Plan prices come from Pricing → Email plans; plan features from lib/email/titan-plans.ts. */
export const premiumEmail = {
  meta: { title: 'Premium Email' },

  hero: {
    eyebrow: 'Premium Email',
    title: 'Email that looks as good as',
    titleAccent: 'your business.',
    lead: 'Professional addresses on your own domain, a fast inbox on every device, and spam kept out — set up in minutes, no technical skills needed.',
    primary: { label: 'See plans', href: '#plans' } as Link,
    secondary: { label: 'Compare features', href: '#compare' } as Link,
    points: ['you@yourbusiness.com addresses', 'Webmail plus iPhone and Android apps', 'Spam and virus protection', '24/7 support from real people'],
    inbox: {
      domain: 'brambleandrye.com',
      rows: [
        { initial: 'O', from: 'orders@brambleandrye.com', subject: 'New wholesale order #1042', time: '09:41', unread: true },
        { initial: 'S', from: 'sam@brambleandrye.com', subject: 'Menu photos for Friday', time: '08:15', unread: true },
        { initial: 'H', from: 'hello@brambleandrye.com', subject: 'Re: Catering for 40 guests', time: 'Yesterday', unread: false },
      ],
      badge: 'Read by the customer · 2 min ago',
    },
  },

  plans: {
    eyebrow: 'Plans',
    title: 'Pick the inbox that fits.',
    lead: 'Priced per mailbox. Start with one and add more whenever your team grows.',
    billingLabel: 'Billing period',
    billing: [
      { value: 'year', label: 'Yearly', unit: '/mailbox/mo, billed yearly' },
      { value: 'month', label: 'Monthly', unit: '/mailbox/mo' },
    ] as { value: 'year' | 'month'; label: string; unit: string }[],
    defaultBilling: 'year' as 'year' | 'month',
    cta: 'Choose plan',
    note: 'Prices in US dollars. Tax is added at checkout where it applies.',
    empty: 'Plans are being finalised. Check back soon or contact us for early access.',
  },

  why: {
    eyebrow: 'Why it matters',
    title: 'A small change customers notice.',
    lead: 'An address on your own domain tells people you are established before they read a word.',
    items: [
      { icon: 'shield', title: 'Look credible', text: 'name@yourbusiness.com earns more trust than a free webmail address — on invoices, quotes and every reply.' },
      { icon: 'check', title: 'Land in the inbox', text: 'Strong sending reputation and proper authentication keep your messages out of spam folders.' },
      { icon: 'layers', title: 'Work as a team', text: 'Shared calendars, contact groups and several accounts in one inbox keep everyone in step.' },
      { icon: 'globe', title: 'Work from anywhere', text: 'A quick browser inbox and native phone apps, so nothing waits until you are back at your desk.' },
    ] as Feature[],
  },

  tools: {
    eyebrow: 'Everyday tools',
    title: 'Everything you need, nothing to install.',
    lead: 'Included with every plan.',
    items: [
      { icon: 'migrate', title: 'Bring your old email', text: 'Import existing messages and contacts in one go when you switch.' },
      { icon: 'mail', title: 'One inbox, many addresses', text: 'Handle sales@, info@ and support@ without signing in and out.' },
      { icon: 'file', title: 'Calendar and contacts', text: 'Schedule meetings and keep contact details next to your email.' },
      { icon: 'sparkle', title: 'Auto-reply', text: 'Let people know when you are away so no conversation goes cold.' },
      { icon: 'lock', title: 'Encryption and DKIM', text: 'Your mail is encrypted and signed so receivers know it is really you.' },
      { icon: 'sliders', title: 'Works with any app', text: 'Use Outlook, Apple Mail or any IMAP/POP3 app alongside webmail.' },
    ] as Feature[],
  },

  enterprise: {
    eyebrow: 'Enterprise plan',
    title: 'Extra power for teams that live in their inbox.',
    lead: 'Tools that help you reply faster, follow up on time and keep accounts secure.',
    items: [
      { icon: 'check', title: 'Read receipts', text: 'See when your email is opened and follow up at the right moment.' },
      { icon: 'file', title: 'Templates', text: 'Save replies you send often and insert them in seconds.' },
      { icon: 'code', title: 'HTML emails', text: 'Design richer messages with buttons and layouts.' },
      { icon: 'rocket', title: 'Send later', text: 'Write now, deliver when it is most likely to be read.' },
      { icon: 'bolt', title: 'Follow-up reminders', text: 'Get nudged when an important thread goes quiet.' },
      { icon: 'layers', title: 'Priority inbox', text: 'Important messages are grouped so you see them first.' },
      { icon: 'briefcase', title: 'Contact groups', text: 'Email the same group of people without typing every address.' },
      { icon: 'shield', title: 'Two-factor sign-in', text: 'An extra check at sign-in keeps accounts safe.' },
    ] as Feature[],
  },

  compare: {
    eyebrow: 'Compare plans',
    title: 'Every feature, side by side.',
  },

  setup: {
    eyebrow: 'Getting started',
    title: 'Live in three steps.',
    steps: [
      { title: 'Choose a plan', text: 'Pick a plan and how many mailboxes you need.' },
      { title: 'Connect your domain', text: 'Domains with RemoteGeeks are set up in one click. Elsewhere, we show you the exact records to add.' },
      { title: 'Create mailboxes', text: 'Add addresses for your team and sign in on any device.' },
    ],
    cta: { label: 'Get started', href: '/panel/email/new' } as Link,
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    note: { before: 'Still unsure? ', link: { label: 'Talk to us', href: '/contact' } as Link, after: '.' },
    items: [
      { q: 'What is a business email address?', a: 'An address that ends in your own domain — like you@yourbusiness.com — instead of a free provider. Each person or department can have their own.' },
      { q: 'Do I need a website to use it?', a: 'No. You only need a domain. Register one with us or use one you already own.' },
      { q: 'Can I move my existing email across?', a: 'Yes. Every plan includes a one-click import for existing messages and contacts.' },
      { q: 'Does it work on my phone?', a: 'Yes. There are apps for iPhone and Android, a fast webmail in the browser, and IMAP/POP3 for apps like Outlook and Apple Mail.' },
      { q: 'Is spam filtered?', a: 'Yes. Every plan filters spam, and the Business and Enterprise plans add virus protection.' },
      { q: 'Can I add or remove mailboxes later?', a: 'Any time, from your RemoteGeeks dashboard. Changes are charged or credited pro rata on your next invoice.' },
      { q: 'How do I set up my domain?', a: 'If your domain uses RemoteGeeks DNS, one click adds everything. Otherwise your dashboard lists the records to add and checks them for you.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Give your team a professional inbox.',
    text: 'Choose a plan, connect your domain and start sending in minutes.',
    primary: { label: 'See plans', href: '#plans' },
    secondary: { label: 'Talk to sales', href: '/contact' },
  },
};

