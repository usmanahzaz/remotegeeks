/**
 * Resources (knowledge hub) categories. The order here is the order of the filter on /resources.
 * Each category has a call to action shown on its articles, pointing at the product that fits the topic.
 */

export const ARTICLE_CATEGORIES = [
  {
    value: 'getting-started',
    label: 'Getting Started',
    description: 'Your account, your first deploy and the everyday basics of Launchpad.',
    cta: { title: 'Put your app online today.', text: 'Deploy from GitHub, a zip file or a template, with HTTPS and daily backups.', label: 'See Launchpad plans', href: '/launchpad#pricing' },
  },
  {
    value: 'tutorials',
    label: 'Tutorials',
    description: 'Step-by-step builds for Node.js, Python, Laravel and Docker.',
    cta: { title: 'Ready to ship it?', text: 'Connect your repository and every push deploys automatically.', label: 'See Launchpad plans', href: '/launchpad#pricing' },
  },
  {
    value: 'cloud-hosting',
    label: 'Cloud Hosting',
    description: 'How cloud infrastructure works and how to size and scale it.',
    cta: { title: 'Need more than one app server?', text: 'Talk to us about Cloud Hosting for larger and custom workloads.', label: 'Explore Cloud Hosting', href: '/cloud-hosting' },
  },
  {
    value: 'devops',
    label: 'DevOps',
    description: 'Databases, CI/CD and monitoring for small teams.',
    cta: { title: 'Less infrastructure, more shipping.', text: 'Launchpad builds, deploys, backs up and restarts your apps for you.', label: 'See Launchpad plans', href: '/launchpad#pricing' },
  },
  {
    value: 'security',
    label: 'Security',
    description: 'Hardening, backups, malware and DDoS protection explained.',
    cta: { title: 'Secure defaults, out of the box.', text: 'Isolated containers, encrypted variables, automatic HTTPS and daily off-server backups.', label: 'See Launchpad plans', href: '/launchpad#pricing' },
  },
  {
    value: 'wordpress',
    label: 'WordPress',
    description: 'Run, speed up and protect a WordPress site.',
    cta: { title: 'WordPress in one click.', text: 'Start from the WordPress template with its own database and daily backups.', label: 'See Launchpad plans', href: '/launchpad#pricing' },
  },
  {
    value: 'domains-dns',
    label: 'Domains & DNS',
    description: 'Domains, DNS records and moving sites without losing traffic.',
    cta: { title: 'Find your domain.', text: 'Search, register or transfer a domain, with free WHOIS privacy.', label: 'Search domains', href: '/domains' },
  },
  {
    value: 'business-email',
    label: 'Business Email',
    description: 'Professional email on your domain that reaches the inbox.',
    cta: { title: 'Email on your own domain.', text: 'Premium Email or Google Workspace, set up from the same dashboard as your domain.', label: 'Compare Premium Email', href: '/premium-email' },
  },
  {
    value: 'technology-trends',
    label: 'Technology Trends',
    description: 'AI apps, AI agents and where cloud deployment is heading.',
    cta: { title: 'Deploy by asking.', text: 'Connect Claude or your AI tool to Launchpad and manage apps in plain words.', label: 'Use Claude with Launchpad', href: '/docs/use-claude-with-launchpad' },
  },
] as const;

export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number]['value'];
export type CategoryInfo = (typeof ARTICLE_CATEGORIES)[number];

export const CATEGORY_VALUES = ARTICLE_CATEGORIES.map((c) => c.value) as ArticleCategory[];
export const categoryInfo = (value: string): CategoryInfo | undefined => ARTICLE_CATEGORIES.find((c) => c.value === value);
export const categoryLabel = (value: string) => categoryInfo(value)?.label ?? value;
export const isCategory = (v: unknown): v is ArticleCategory => typeof v === 'string' && CATEGORY_VALUES.includes(v as ArticleCategory);
