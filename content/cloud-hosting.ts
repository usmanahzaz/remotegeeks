import type { IconName } from '@/components/Icon';
import type { Plan, FaqItem } from '@/components/interactive';

type Link = { label: string; href: string };

export type CloudService = {
  name: string;
  mono: string;
  sub: string;
  status: 'Live' | 'Building' | 'Healthy';
  url: string;
  commit: string;
  sha: string;
  log1: string;
  log2: string;
};

/** Extra visual shown at the foot of an infrastructure card. */
export type InfraExtra =
  | { kind: 'code'; code: string }
  | { kind: 'chips'; chips: string[] }
  | { kind: 'domain'; domain: string; status: string }
  | { kind: 'instances'; label: string; active: number; total: number };

/** Cloud Hosting page content. [PRICE] / [N] are placeholders from the design, to be filled in the CMS. */
export const cloudHosting = {
  meta: { title: 'Cloud Hosting' },

  hero: {
    eyebrow: 'Cloud Hosting',
    title: 'Deploy anything.',
    titleAccent: 'Scale everything.',
    lead: 'Push code from GitHub and get a live, SSL-secured URL. Apps, containers, databases and AI workloads, side by side in one project.',
    primary: { label: 'Deploy from GitHub', href: '#' } as Link,
    secondary: { label: 'View pricing', href: '#pricing' } as Link,
  },

  canvas: {
    workspace: 'acme',
    project: 'production',
    tabs: ['Architecture', 'Observability', 'Logs', 'Settings'],
    newService: '+ New service',
    panelTabs: ['Deployments', 'Variables', 'Metrics'],
    activeLabel: 'Active',
    activeMeta: '· 3m ago',
    branch: 'main',
    previous: { commit: 'Update dependencies', status: 'Removed', meta: 'main · 81be0d2 · 2h ago' },
    logsLabel: 'deploy logs',
    healthy: '✓ healthy · routing traffic',
    hint: 'Select a service to inspect it.',
    services: [
      { name: 'storefront', mono: 'Re', sub: 'React · 2 instances', status: 'Live', url: 'storefront.acme.app', commit: 'Fix checkout rounding', sha: '4f2c91a', log1: 'npm run build', log2: 'Uploading static assets' },
      { name: 'api', mono: 'JS', sub: 'Node.js · 3 instances', status: 'Live', url: 'api.acme.app', commit: 'Add search endpoint', sha: 'c07d1e3', log1: 'npm ci --omit=dev', log2: 'Starting node server.js' },
      { name: 'ai-assistant', mono: 'Py', sub: 'Python · FastAPI', status: 'Building', url: 'ai.acme.app', commit: 'Swap embedding model', sha: '9a71b0e', log1: 'Installing dependencies', log2: 'Building Docker image' },
      { name: 'postgres', mono: 'Pg', sub: 'PostgreSQL 16', status: 'Healthy', url: 'internal: postgres.acme.internal', commit: 'Volume snapshot', sha: 'snap-0412', log1: 'Backup completed', log2: 'Replica in sync' },
      { name: 'worker', mono: 'Dk', sub: 'Docker · scheduled jobs', status: 'Live', url: 'no public URL', commit: 'Nightly report job', sha: 'e5d2a77', log1: 'docker build .', log2: 'Schedule: 0 2 * * *' },
    ] as CloudService[],
  },

  github: {
    icon: 'branch' as IconName,
    label: 'GitHub integration',
    title: 'Every push is a deploy.',
    text: 'Connect a repository once. Commits to your branch build and ship automatically, with status checks posted back to GitHub.',
    commits: [
      { message: 'Fix checkout rounding', sha: '4f2c91a' },
      { message: 'Add search endpoint', sha: 'c07d1e3' },
      { message: 'Initial commit', sha: '0a91f00' },
    ],
  },

  languages: {
    icon: 'code' as IconName,
    label: 'Languages & frameworks',
    title: 'Bring your stack. We detect it.',
    text: 'Runtime, build and start commands are picked up from your repository. Override anything you like.',
    items: [
      { mono: 'JS', label: 'Node.js' },
      { mono: 'Py', label: 'Python' },
      { mono: 'Php', label: 'PHP' },
      { mono: 'Re', label: 'React' },
      { mono: 'Dk', label: 'Docker' },
      { mono: 'AI', label: 'AI apps' },
    ],
  },

  infrastructure: {
    eyebrow: 'Infrastructure',
    title: 'Everything production needs, without the ops work.',
    items: [
      { icon: 'box', title: 'Docker deployments', text: 'Ship any Dockerfile or deploy a public image.',
        extra: { kind: 'code', code: 'FROM python:3.12-slim\nCMD ["uvicorn", "app:app"]' } },
      { icon: 'database', title: 'Database management', text: 'PostgreSQL or MySQL in seconds, with connection strings injected into your services.',
        extra: { kind: 'chips', chips: ['PostgreSQL', 'MySQL', 'Daily backups'] } },
      { icon: 'globe', title: 'Custom domains', text: 'Add your domain, point a CNAME and SSL is issued automatically.',
        extra: { kind: 'domain', domain: 'shop.acme.com', status: 'SSL ✓' } },
      { icon: 'trend', title: 'Scaling', text: 'Add instances or raise CPU and memory per service as traffic grows.',
        extra: { kind: 'instances', label: 'Instances', active: 3, total: 4 } },
    ] as { icon: IconName; title: string; text: string; extra: InfraExtra }[],
  },

  pricing: {
    eyebrow: 'Pricing',
    title: 'A base plan, plus what you use.',
    lead: 'Your plan covers the platform. CPU, memory and storage your services use are billed on top.',
    plans: [
      { name: 'Hobby', blurb: 'For side projects, prototypes and experiments.', price: '[PRICE]', unit: '/mo + usage', cta: 'Start building', features: ['Deploy from GitHub', 'Node.js, Python, PHP, React', 'Custom domains + SSL', '[N] vCPU · [N] GB RAM per service', 'Community support'] },
      { name: 'Pro', blurb: 'For production apps, APIs and AI workloads.', price: '[PRICE]', unit: '/mo + usage', cta: 'Choose Pro', featured: true, features: ['Everything in Hobby', 'Docker deployments', 'Managed PostgreSQL + MySQL', 'Horizontal scaling', 'Automated database backups'] },
      { name: 'Team', blurb: 'For teams shipping many services together.', price: '[PRICE]', unit: '/mo + usage', cta: 'Choose Team', features: ['Everything in Pro', 'Shared team workspace', '[N] vCPU · [N] GB RAM per service', 'Usage alerts and limits', 'Priority technical support'] },
    ] as Plan[],
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    note: { before: 'Read the ', link: { label: 'documentation', href: '/docs' } as Link, after: ' or talk to an engineer.' },
    items: [
      { q: 'How does usage-based billing work?', a: 'Your plan covers the platform. CPU, memory and storage your services use are billed on top, so you pay for what runs.' },
      { q: 'Which languages and frameworks are supported?', a: 'Node.js, Python, PHP and React are detected automatically. Anything else can be deployed with a Dockerfile.' },
      { q: 'Can I deploy without GitHub?', a: 'Yes. You can deploy a Docker image from a public registry instead of a repository.' },
      { q: 'Are databases backed up?', a: 'Managed PostgreSQL and MySQL databases have automated backups you can restore from the dashboard.' },
      { q: 'Can I use my own domain?', a: 'Yes. Add a custom domain to any service, point a CNAME record at it and SSL is issued automatically.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Ship your first app in minutes.',
    text: 'Connect GitHub, pick a repository and deploy.',
    primary: { label: 'Deploy from GitHub', href: '#' },
    secondary: { label: 'Talk to an engineer', href: '/contact' },
  },
};
