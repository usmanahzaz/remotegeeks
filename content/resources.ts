import type { IconName } from '@/components/Icon';

/**
 * Resources page wording. The articles themselves live in the CMS (Content → Articles); the built-in ones are the
 * Markdown files in /content/articles. Categories: lib/resources/categories.ts.
 */

/** The article cards from before the Articles collection. Not shown any more; kept so nothing saved in the CMS is removed. */
type LegacyCategory = 'Guides' | 'Tutorials' | 'WordPress' | 'Migration';
type LegacyCard = { slug: string; title: string; category: LegacyCategory; readTime: string; excerpt: string; image: string; href: string };

export type ResourceLink = { icon: IconName; title: string; text: string; link: { label: string; href: string } };

export const resources = {
  hero: {
    eyebrow: 'Resources',
    title: 'Learn from',
    titleAccent: 'the experts.',
    lead: 'Practical guides and tutorials on deploying apps, cloud hosting, security, domains and business email, written by the team that runs the platform.',
    searchLabel: 'Search guides and tutorials',
    searchPlaceholder: 'Search, e.g. DNS, Docker, backups…',
    searchSubmit: 'Search',
    primary: { label: 'Browse the guides', href: '#articles' },
    secondary: { label: 'Documentation', href: '/docs' },
    image: { src: '/images/resources.jpg', alt: 'A small retro computer on a stack of cream and terracotta books' },
    backdrop: '/images/hero-bg.jpg',
  },

  featured: {
    eyebrow: 'Featured',
    title: 'Start with these',
  },

  tutorials: {
    eyebrow: 'Tutorials',
    title: 'Build it step by step',
    linkLabel: 'All tutorials',
  },

  articles: {
    eyebrow: 'Library',
    title: 'Guides & articles',
    filterLabel: 'Filter by topic',
    allLabel: 'All',
    emptyTitle: 'Nothing here yet',
    emptyText: 'New articles in this category are on the way.',
    noResultsTitle: 'Nothing found',
    noResultsText: 'Try another word, or browse all topics.',
    resultsFor: 'Results for',
    clearSearch: 'Clear search',
    previous: 'Previous',
    next: 'Next',
    pagesLabel: 'Pages',
    // Old cards (not shown, see LegacyCard)
    categories: ['Guides', 'Tutorials', 'WordPress', 'Migration'] as LegacyCategory[],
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
    ] satisfies LegacyCard[],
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
    text: 'An occasional email when new guides go up. Unsubscribe anytime.',
    emailLabel: 'Email address',
    placeholder: 'Your email address',
    submit: 'Subscribe',
    done: 'Subscribed ✓',
    error: 'That didn’t work. Check the address and try again.',
  },

  article: {
    breadcrumbHome: 'Home',
    breadcrumbRoot: 'Resources',
    tocTitle: 'On this page',
    byline: 'By',
    published: 'Published',
    updated: 'Updated',
    reviewed: 'Facts checked',
    minRead: 'min read',
    relatedTitle: 'Keep reading',
    previous: 'Previous article',
    next: 'Next article',
    shareTitle: 'Share this article',
    copyLink: 'Copy link',
    copied: 'Link copied',
    feedbackQuestion: 'Was this article helpful?',
    feedbackYes: 'Yes',
    feedbackNo: 'No',
    feedbackThanks: 'Thanks for the feedback.',
    support: { label: 'Still stuck? Contact support', href: '/contact' },
  },
};
