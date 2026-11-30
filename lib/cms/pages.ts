/**
 * Every editable page, in admin sidebar order. Each one becomes a Payload global
 * whose fields are generated from its default content.
 * To make a new page editable: add its content file here.
 */
import { site } from '@/content/site';
import { home } from '@/content/home';
import { webHosting } from '@/content/web-hosting';
import { cloudHosting } from '@/content/cloud-hosting';
import { docs } from '@/content/docs';
import { resources } from '@/content/resources';
import { about } from '@/content/about';
import { contact } from '@/content/contact';
import { comingSoon } from '@/content/coming-soon';
import { premiumEmail } from '@/content/premium-email';
import { launchpad } from '@/content/launchpad';

export const PAGES = {
  'site-settings': { label: 'Site Settings (header & footer)', path: '/', defaults: site },
  home: { label: 'Home', path: '/', defaults: home },
  'web-hosting': { label: 'Web Hosting', path: '/web-hosting', defaults: webHosting },
  'premium-email': { label: 'Premium Email', path: '/premium-email', defaults: premiumEmail },
  'cloud-hosting': { label: 'Cloud Hosting', path: '/cloud-hosting', defaults: cloudHosting },
  launchpad: { label: 'Launchpad', path: '/launchpad', defaults: launchpad },
  docs: { label: 'Documentation', path: '/docs', defaults: docs },
  resources: { label: 'Resources', path: '/resources', defaults: resources },
  about: { label: 'About', path: '/about', defaults: about },
  contact: { label: 'Contact', path: '/contact', defaults: contact },
  'coming-soon': { label: 'Coming Soon', path: '/coming-soon', defaults: comingSoon },
} as const;

export type PageSlug = keyof typeof PAGES;
export type PageContent<S extends PageSlug> = (typeof PAGES)[S]['defaults'];
