import type { IconName } from '@/components/Icon';
import type { Feature } from '@/components/ui';
import type { Plan, FaqItem } from '@/components/interactive';

type Link = { label: string; href: string };

/** Web Hosting page content. [PRICE] / [N] are placeholders from the design, to be filled in the CMS. */
export const webHosting = {
  meta: { title: 'Web Hosting' },

  hero: {
    eyebrow: 'Web Hosting',
    title: 'Hosting made',
    titleAccent: 'simple.',
    lead: 'Reliable hosting for websites, businesses and WordPress projects. NVMe storage, free SSL, business email and the cPanel you already know.',
    primary: { label: 'See plans', href: '#plans' } as Link,
    secondary: { label: 'Migrate my site', href: '#migration' } as Link,
    panel: {
      domain: 'acme-bakery.com',
      meta: 'Business plan · Web Hosting',
      status: 'Online',
      stats: [
        { label: 'SSL', value: 'Active', sub: 'Auto-renews' },
        { label: 'Storage', value: 'NVMe', sub: '34% used' },
        { label: 'Backup', value: '04:00', sub: 'Today' },
      ],
      tools: [
        { icon: 'layout', label: 'WordPress' },
        { icon: 'mail', label: 'Email' },
        { icon: 'globe', label: 'Domains' },
        { icon: 'database', label: 'MySQL' },
      ] as { icon: IconName; label: string }[],
      cpanel: { label: 'Open cPanel', tag: 'Single sign-on' },
    },
  },

  plans: {
    eyebrow: 'Plans',
    title: 'Choose your plan.',
    lead: 'Every plan includes NVMe storage, free SSL, cPanel and automated backups.',
    billingLabel: 'Billing period',
    billing: [
      { value: 'yearly', label: 'Yearly', unit: '/mo, billed yearly' },
      { value: 'monthly', label: 'Monthly', unit: '/mo' },
    ] as { value: 'yearly' | 'monthly'; label: string; unit: string }[],
    defaultBilling: 'yearly' as 'yearly' | 'monthly',
    items: [
      { name: 'Starter', blurb: 'For a personal site, portfolio or landing page.', price: '[PRICE]', unit: '/mo', cta: 'Choose Starter', features: ['1 website', '[N] GB NVMe storage', 'Free SSL certificate', 'cPanel control panel', '[N] email accounts', 'Weekly backups'] },
      { name: 'Business', blurb: 'For growing businesses and WordPress sites.', price: '[PRICE]', unit: '/mo', cta: 'Choose Business', featured: true, features: ['[N] websites', '[N] GB NVMe storage', 'One-click WordPress + staging', '[N] business email accounts', 'Daily backups', 'Free website migration'] },
      { name: 'Agency', blurb: 'For agencies managing many client websites.', price: '[PRICE]', unit: '/mo', cta: 'Choose Agency', features: ['[N] websites', '[N] GB NVMe storage', 'Unlimited SSL certificates', '[N] business email accounts', 'Daily backups', 'Priority technical support'] },
    ] as Plan[],
  },

  performance: {
    eyebrow: 'Performance',
    title: 'Fast sites, without the tuning.',
    lead: 'Every plan runs on the same hardware. You simply choose how many sites you need.',
    items: [
      { icon: 'drive', title: 'NVMe storage', text: 'Solid-state NVMe drives for quicker page loads and database queries.' },
      { icon: 'bolt', title: 'Server-level caching', text: 'Static assets and pages served from cache, no plugin juggling.' },
      { icon: 'code', title: 'Latest PHP versions', text: 'Switch PHP versions per site from cPanel in a couple of clicks.' },
    ] as Feature[],
  },

  wordpress: {
    label: 'WordPress hosting',
    title: 'WordPress, installed and ready in one click.',
    text: 'Install, update and stage WordPress from your dashboard. Core updates and SSL are handled for you.',
    rows: [
      { label: 'WordPress core', value: 'up to date', tone: 'green' },
      { label: 'Staging site', value: 'staging.acme-bakery.com', tone: 'muted' },
    ] as { label: string; value: string; tone: 'green' | 'muted' }[],
    toggle: { label: 'Automatic updates', on: true },
  },

  email: {
    label: 'Business email',
    title: 'Professional email at your own domain.',
    text: 'Create mailboxes like hello@yourbusiness.com and use them in any mail app with IMAP and SMTP.',
    mailboxes: [
      { initial: 'H', address: 'hello@acme-bakery.com', meta: 'Mailbox · Webmail, IMAP, SMTP', accent: true },
      { initial: 'O', address: 'orders@acme-bakery.com', meta: 'Forwarder', accent: false },
    ],
    create: '+ Create mailbox',
  },

  management: {
    eyebrow: 'Management & security',
    title: 'cPanel control. Backups and protection built in.',
    lead: 'Manage files, databases, email and DNS in cPanel, while backups and security run in the background.',
    items: [
      { icon: 'sliders', title: 'cPanel management', text: 'Files, databases, DNS and cron jobs in one familiar panel.' },
      { icon: 'backup', title: 'Automated backups', text: 'Scheduled copies of files and databases, restorable in a click.' },
      { icon: 'shield', title: 'Security protection', text: 'Firewall rules, malware scanning and isolated accounts.' },
      { icon: 'lock', title: 'Free SSL', text: 'Certificates issued and renewed for every domain you add.' },
    ] as Feature[],
  },

  migration: {
    eyebrow: 'Website migration',
    title: "Moving from another host? We'll do it for you.",
    text: 'Share access to your current host and our team moves your files, databases and email, then helps you switch DNS.',
    cta: { label: 'Request a migration', href: '/contact' } as Link,
    steps: [
      { title: 'Submit a request', text: 'Tell us where your website lives today.' },
      { title: 'We copy everything', text: 'Files, databases and mailboxes, checked on a temporary URL.' },
      { title: 'Point your domain', text: 'Update DNS and you are live on RemoteGeeks.' },
    ],
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    note: { before: 'More in the ', link: { label: 'documentation', href: '/docs' } as Link, after: '.' },
    items: [
      { q: 'What is included in every Web Hosting plan?', a: 'NVMe storage, free SSL certificates, cPanel access, business email and automated backups. Higher plans add more websites, mailboxes and backup frequency.' },
      { q: 'Can you migrate my existing website?', a: 'Yes. Submit a migration request with access to your current host and our team moves your files, databases and email.' },
      { q: 'Do I get cPanel access?', a: 'Yes. Every account includes cPanel, with single sign-on from your RemoteGeeks dashboard.' },
      { q: 'Can I host WordPress?', a: 'Yes. Install WordPress in one click, create a staging copy and turn on automatic updates.' },
      { q: 'Should I choose Web Hosting or Cloud Hosting?', a: 'Choose Web Hosting for websites, WordPress and email. Choose Cloud Hosting to deploy applications, containers and databases from GitHub.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Put your website online today.',
    text: "Pick a plan, connect your domain and you're live.",
    primary: { label: 'See plans', href: '#plans' },
    secondary: { label: 'Talk to sales', href: '/contact' },
  },
};
