import type { IconName } from '@/components/Icon';

/** Resources page content. Articles are records so the CMS can supply them later. */

export type ArticleCategory = 'Guides' | 'Tutorials' | 'WordPress' | 'Migration';

export type Article = {
  slug: string;
  title: string;
  category: ArticleCategory;
  readTime: string;
  excerpt: string;
  image: string;
  /** Link target; '#' until article pages exist. */
  href: string;
};

export type ResourceLink = { icon: IconName; title: string; text: string; link: { label: string; href: string } };

export const resources = {
  hero: {
    eyebrow: 'Resources',
    title: 'Learn from',
    titleAccent: 'the experts.',
    lead: 'Guides, tutorials and advice to bring your idea to life, from your first website to your first production deploy.',
    primary: { label: 'Read the guides', href: '#articles' },
    secondary: { label: 'Documentation', href: '/docs' },
    image: { src: '/images/resources.jpg', alt: 'A small retro computer on a stack of cream and terracotta books' },
    backdrop: '/images/hero-bg.jpg',
  },

  articles: {
    eyebrow: 'Latest',
    title: 'Guides & articles',
    filterLabel: 'Filter articles',
    allLabel: 'All',
    categories: ['Guides', 'Tutorials', 'WordPress', 'Migration'] as ArticleCategory[],
    emptyTitle: 'Nothing here yet',
    emptyText: 'New articles in this category are on the way.',
    items: [
      {
        slug: 'which-launchpad-plan',
        title: 'Starter or Pro: which Launchpad plan do you need?',
        category: 'Guides',
        readTime: '6 min read',
        excerpt: 'A plain-English guide to choosing the right plan for your website or app.',
        image: '/images/hero-bg.jpg',
        href: '/launchpad#pricing',
      },
      {
        slug: 'deploy-nodejs-app-from-github',
        title: 'Deploy a Node.js app from GitHub',
        category: 'Tutorials',
        readTime: '8 min read',
        excerpt: 'Connect a repository, set environment variables and get a live URL with SSL.',
        image: '/images/resources.jpg',
        href: '/docs/deploy-your-first-app',
      },
      {
        slug: 'speed-up-wordpress',
        title: 'Speed up your WordPress site',
        category: 'WordPress',
        readTime: '5 min read',
        excerpt: 'Caching, image sizes and PHP versions that make a real difference.',
        image: '/images/about.jpg',
        href: '/docs/start-from-a-template',
      },
      {
        slug: 'moving-to-remotegeeks',
        title: 'Moving your website to RemoteGeeks',
        category: 'Migration',
        readTime: '4 min read',
        excerpt: 'What we need from your old host and how the DNS switch works.',
        image: '/images/contact.jpg',
        href: '/docs/transfer-a-domain',
      },
      {
        slug: 'python-ai-app-with-database',
        title: 'Run a Python AI app with a database',
        category: 'Tutorials',
        readTime: '7 min read',
        excerpt: 'FastAPI, PostgreSQL and environment variables on Cloud Hosting.',
        image: '/images/about.jpg',
        href: '/docs/upload-files',
      },
      {
        slug: 'business-email-on-your-domain',
        title: 'Set up business email on your domain',
        category: 'Guides',
        readTime: '3 min read',
        excerpt: 'Add Premium Email or Google Workspace and connect it to any mail app.',
        image: '/images/hero-bg.jpg',
        href: '/docs/premium-email',
      },
    ] satisfies Article[],
  },

  links: [
    {
      icon: 'file',
      title: 'Documentation',
      text: 'Step-by-step guides for deploying apps, domains and email.',
      link: { label: 'Open docs', href: '/docs' },
    },
    {
      icon: 'trend',
      title: 'System status',
      text: 'See whether the platform is running normally right now.',
      link: { label: 'Check status', href: '/status' },
    },
    {
      icon: 'headset',
      title: 'Talk to support',
      text: 'Engineers ready to help with hosting and code.',
      link: { label: 'Contact us', href: '/contact' },
    },
  ] satisfies ResourceLink[],

  newsletter: {
    title: 'Get new guides in your inbox.',
    text: 'One email a month. Unsubscribe anytime.',
    emailLabel: 'Email address',
    placeholder: 'you@company.com',
    submit: 'Subscribe',
    done: 'Subscribed ✓',
  },
};
