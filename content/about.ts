import type { Feature } from '@/components/ui';

export type Milestone = { year: string; title: string; text: string; current?: boolean };

/** About page content. [YEAR] placeholders come from the design, to be filled in the CMS. */
export const about = {
  hero: {
    eyebrow: 'About RemoteGeeks',
    title: 'We build the place where',
    titleAccent: 'ideas go online.',
    lead: "Hosting a website and shipping an application shouldn't need two companies, two dashboards and a pile of tickets. So we built one platform for both.",
    image: { src: '/images/about.jpg', alt: 'A small rack of beige servers beside a ceramic mug and an olive plant' },
  },

  mission: {
    eyebrow: 'Our mission',
    title: 'Make the internet easier to build on.',
    paragraphs: [
      'Some customers need a reliable home for a business website and professional email. Others want to push code and see it live in minutes. Most need both at some point.',
      'So we built two products on one platform: Web Hosting, powered by cPanel, and Cloud Hosting for applications, containers, databases and AI projects. One account, one support team, one bill.',
    ],
  },

  principles: {
    eyebrow: 'Principles',
    title: 'How we work.',
    items: [
      { icon: 'sliders', title: 'Simple by default', text: "Sensible defaults, clear pricing and no setup you don't need." },
      { icon: 'code', title: 'Built for builders', text: 'Tools that respect how developers and businesses actually work.' },
      { icon: 'shield', title: 'Reliable to the core', text: 'Modern infrastructure, automated backups and security on every plan.' },
      { icon: 'headset', title: 'Human support', text: 'Real engineers who answer questions about hosting and code.' },
    ] as Feature[],
  },

  story: {
    eyebrow: 'Our story',
    title: 'From shared hosting to cloud apps.',
    milestones: [
      { year: '[YEAR]', title: 'RemoteGeeks is founded', text: 'Web hosting, email and domains for small businesses.' },
      { year: '[YEAR]', title: 'WordPress and business hosting', text: 'NVMe storage, one-click WordPress and free migrations.' },
      { year: '2026', title: 'Cloud Hosting launches', text: 'Deploy apps, containers, databases and AI projects from GitHub.', current: true },
    ] as Milestone[],
  },

  cta: {
    title: 'We help your business thrive.',
    text: "Whenever you're ready to get online, we're ready to guide you.",
    primary: { label: 'Get Started', href: '#' },
    secondary: { label: 'Contact us', href: '/contact' },
  },
};
