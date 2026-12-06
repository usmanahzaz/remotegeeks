import type { FaqItem } from '@/components/interactive';

type Link = { label: string; href: string };
type Image = { src: string; alt: string };

/**
 * Homepage content (editable in the CMS as "Home").
 *
 * Only products that can be ordered online today are listed. Prices are never written here: `{price}` in a product's
 * price line is filled in when the page renders (Launchpad from Billing → Plans, domains, email and Google Workspace
 * from Pricing), and the line is left out when there is no price to show.
 * The template cards come from the Launchpad catalogue (lib/launchpad/templates.ts) and the article cards from Resources.
 */
export const home = {
  hero: {
    badge: { label: 'New', text: 'n8n and Uptime Kuma in one click on Launchpad', href: '/docs/start-from-a-template' } as Link & { text: string },
    title: 'Host your apps, register your domain',
    titleAccent: 'and run your email.',
    lead: 'RemoteGeeks puts app hosting, domain names and business email in one account, with one bill and one support team. Order online and manage it all from one portal.',
    primary: { label: 'See Launchpad plans', href: '/panel/launchpad/plans' } as Link,
    secondary: { label: 'Search domains', href: '/domains' } as Link,
    image: { src: '/images/launchpad/projects.webp', alt: 'The Launchpad dashboard in the RemoteGeeks portal, listing projects and their apps with live status' } as Image,
  },

  products: {
    eyebrow: 'Products',
    title: 'What you can order today.',
    lead: 'Four products, one account. Each one is ordered online and managed from the same portal.',
    items: [
      {
        kind: 'launchpad',
        name: 'Launchpad',
        title: 'Host apps and websites',
        text: 'Deploy from GitHub, a zip file or your AI coding tool. Launchpad builds your app and puts it online with free HTTPS.',
        features: ['Automatic deploys on every push', 'Your own domain with free HTTPS', 'Managed databases', 'Logs and one-click rollbacks', 'Daily off-server backups'],
        price: 'From {price} a month',
        image: { src: '/images/product-cloud.jpg', alt: 'A soft clay cloud resting on a stack of rounded cream blocks' } as Image,
        link: { label: 'Explore Launchpad', href: '/launchpad' } as Link,
      },
      {
        kind: 'domains',
        name: 'Domains',
        title: 'Find and register your name',
        text: 'Search hundreds of extensions, register the name you want and manage its DNS in plain language.',
        features: ['Live search with prices', 'Free WHOIS privacy', 'Simple DNS management', 'Transfer a domain you already own'],
        price: '.com from {price} a year',
        image: { src: '/images/articles/connect-a-custom-domain.jpg', alt: 'A small clay house with a terracotta roof standing on a cream block' } as Image,
        link: { label: 'Search domains', href: '/domains' } as Link,
      },
      {
        kind: 'email',
        name: 'Premium Email',
        title: 'Email on your own domain',
        text: 'Professional addresses on your domain, with webmail and apps for iPhone and Android. Spam and viruses are filtered for you.',
        features: ['you@yourbusiness.com addresses', 'Webmail plus phone apps', 'Spam and virus protection', 'DNS set up for you when your domain is with us'],
        price: 'From {price} per mailbox a month',
        image: { src: '/images/articles/spf-dkim-dmarc-explained.jpg', alt: 'A cream envelope closed with a terracotta wax seal' } as Image,
        link: { label: 'Explore Premium Email', href: '/premium-email' } as Link,
      },
      {
        kind: 'workspace',
        name: 'Google Workspace',
        title: 'Gmail and Google apps',
        text: 'Business Gmail on your own domain, with Drive, Meet, Calendar and Docs. Set up and supported by RemoteGeeks.',
        features: ['Gmail on your domain', 'Drive, Meet, Calendar and Docs', 'Gemini, Google’s AI assistant', 'Billed with your other services'],
        price: 'From {price} per user a month',
        image: { src: '/images/articles/google-workspace-vs-premium-email.jpg', alt: 'Two clay post boxes, one terracotta and one cream, with letters in their slots' } as Image,
        link: { label: 'Explore Google Workspace', href: '/google-workspace' } as Link,
      },
    ],
  },

  templates: {
    eyebrow: 'Launchpad templates',
    title: 'Ready-made apps in one click.',
    lead: 'Pick a template and Launchpad sets it up with its own address and HTTPS. WordPress, n8n and Uptime Kuma come with an admin account made for you, and you sign in from the portal with one click.',
    guideLabel: 'Read the guide',
    link: { label: 'How templates work', href: '/docs/start-from-a-template' } as Link,
  },

  assistant: {
    eyebrow: 'Launchpad AI assistant',
    title: 'Ask why a deploy failed.',
    text: 'Every app has an assistant that can see its settings, recent deploys and logs. It explains problems in plain words and proposes a fix. Nothing changes until you click Apply.',
    points: [
      'Reads build and runtime logs, never your secret values',
      'Proposes changes you review before applying',
      'Every Launchpad plan includes assistant requests each month',
    ],
    image: { src: '/images/launchpad/assistant.webp', alt: 'The Launchpad assistant explaining why a build failed and proposing the fix' } as Image,
    link: { label: 'See how Launchpad works', href: '/launchpad#how-it-works' } as Link,
  },

  latest: {
    eyebrow: 'Resources',
    title: 'Latest guides and articles.',
    lead: 'Step-by-step guides on deploying apps, domains, email and security, from the team behind RemoteGeeks.',
    count: 3,
    minRead: 'min read',
    link: { label: 'All articles', href: '/resources' } as Link,
  },

  pricing: {
    eyebrow: 'Pricing',
    title: 'Launchpad plans.',
    lead: 'Monthly plans for app hosting. Upgrade or downgrade any time. Domain and email prices are on their own pages.',
    link: { label: 'See everything in Launchpad', href: '/launchpad#pricing' } as Link,
    others: [
      { label: 'Domain prices', href: '/domains' },
      { label: 'Premium Email prices', href: '/premium-email#plans' },
      { label: 'Google Workspace prices', href: '/google-workspace#plans' },
    ] as Link[],
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    items: [
      { q: 'What can I do with RemoteGeeks?', a: 'Host apps and websites with Launchpad, register domains, and add business email with Premium Email or Google Workspace. Everything lives in one account.' },
      { q: 'Can I use everything on one account?', a: 'Yes. Apps, domains and email live side by side in the same RemoteGeeks account, with one support team and one bill.' },
      { q: 'Can I run WordPress?', a: 'Yes. Launchpad has a WordPress template: one click creates the site with its own database on its own address, and you can add your domain afterwards.' },
      { q: 'Do I need to know Docker or servers?', a: 'No. Connect a repository and Launchpad works out how to build and run it. If you already have a Dockerfile, we use it.' },
      { q: 'Is HTTPS included?', a: 'Yes. Certificates are issued and renewed automatically for every app and every domain you connect.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Your next project starts here.',
    text: 'Deploy an app, register a domain or set up business email today.',
    primary: { label: 'See Launchpad plans', href: '/panel/launchpad/plans' } as Link,
    secondary: { label: 'Talk to us', href: '/contact' } as Link,
  },
};
