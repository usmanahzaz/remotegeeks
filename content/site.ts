/**
 * Global site content: navigation, footer, shared calls to action.
 * Everything a marketer would edit lives in /content so the CMS can take it over later.
 */
import type { IconName } from '@/components/Icon';

export type Link = { label: string; href: string };

export const site = {
  name: 'RemoteGeeks',
  tagline: 'Build, deploy and host.',
  description: 'Web hosting and cloud infrastructure for websites, applications and AI projects.',
  logo: '/images/logo.png',
  loginHref: '/panel/login',
  getStartedHref: '/panel/signup',

  /** The dropdown in the top menu. It appears where `nav` has an item with href "#menu". */
  hostingMenu: {
    label: 'Email',
    items: [
      { label: 'Premium Email', href: '/premium-email', icon: 'mail' as IconName, text: 'Professional email on your own domain, on every device.' },
      { label: 'Google Workspace', href: '/google-workspace', icon: 'layers' as IconName, text: 'Gmail on your domain with Drive, Meet, Docs and Gemini.' },
    ],
    footerText: 'Need a domain for your email?',
    footerLink: { label: 'Search domains →', href: '/domains' },
  },

  nav: [
    { label: 'Deploy', href: '/launchpad' },
    { label: 'Domains', href: '/domains' },
    { label: 'Email', href: '#menu' },
    { label: 'WordPress', href: '/web-hosting' },
    { label: 'Pricing', href: '/#pricing' },
    { label: 'Docs', href: '/docs' },
  ] as Link[],

  footer: {
    columns: [
      {
        title: 'Products',
        links: [
          { label: 'Launchpad (Deploy)', href: '/launchpad' },
          { label: 'Domains', href: '/domains' },
          { label: 'Premium Email', href: '/premium-email' },
          { label: 'Google Workspace', href: '/google-workspace' },
          { label: 'Managed WordPress', href: '/web-hosting' },
          { label: 'Cloud Hosting', href: '/cloud-hosting' },
        ],
      },
      {
        title: 'Resources',
        links: [
          { label: 'Documentation', href: '/docs' },
          { label: 'Guides & tutorials', href: '/resources' },
          { label: 'Pricing', href: '/#pricing' },
          { label: 'Migration', href: '/web-hosting#migration' },
          { label: 'System status', href: '#' },
        ],
      },
      {
        title: 'Company',
        links: [
          { label: 'About', href: '/about' },
          { label: 'Contact', href: '/contact' },
          { label: 'Terms', href: '/legal/terms' },
          { label: 'Privacy', href: '/legal/privacy' },
        ],
      },
    ],
    copyright: '© 2026 RemoteGeeks. All rights reserved.',
  },
};
