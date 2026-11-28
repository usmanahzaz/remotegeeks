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

  hostingMenu: {
    label: 'Hosting',
    items: [
      { label: 'Web Hosting', href: '/web-hosting', icon: 'globe' as IconName, text: 'Websites, WordPress, business email and domains on cPanel.' },
      { label: 'Cloud Hosting', href: '/cloud-hosting', icon: 'cloud' as IconName, text: 'Apps, containers, databases and AI projects from GitHub.' },
      { label: 'Domains', href: '/domains', icon: 'pin' as IconName, text: 'Search, register and transfer domains with free WHOIS privacy.' },
      { label: 'Premium Email', href: '/premium-email', icon: 'mail' as IconName, text: 'Professional email on your own domain, on every device.' },
    ],
    footerText: 'Not sure which one you need?',
    footerLink: { label: 'Compare products →', href: '/#compare' },
  },

  nav: [
    { label: 'Pricing', href: '/#pricing' },
    { label: 'Documentation', href: '/docs' },
    { label: 'Resources', href: '/resources' },
    { label: 'Contact', href: '/contact' },
  ] as Link[],

  footer: {
    columns: [
      {
        title: 'Products',
        links: [
          { label: 'Web Hosting', href: '/web-hosting' },
          { label: 'WordPress Hosting', href: '/web-hosting' },
          { label: 'Domains', href: '/domains' },
          { label: 'Premium Email', href: '/premium-email' },
          { label: 'Cloud Hosting', href: '/cloud-hosting' },
          { label: 'Databases', href: '/cloud-hosting' },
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
