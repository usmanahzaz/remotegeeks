import type { IconName } from '@/components/Icon';
import type { Feature } from '@/components/ui';
import type { Plan, FaqItem } from '@/components/interactive';

/** Homepage content. [PRICE] / [N] / [REGION] are placeholders from the design, to be filled in the CMS. */
export const home = {
  hero: {
    badge: { label: 'New', text: 'AI application hosting on Cloud Hosting', href: '/cloud-hosting' },
    title: 'Everything you need to build, deploy',
    titleAccent: '& host.',
    lead: 'From your first website to your next big application, RemoteGeeks gives you the infrastructure, tools and hosting you need to bring your ideas online.',
    primary: { label: 'Get Started', href: '#' },
    secondary: { label: 'Explore Hosting', href: '#products' },
  },

  dashboard: {
    services: [
      { name: 'storefront', meta: 'React · storefront.acme.app', status: 'Live', live: true },
      { name: 'api', meta: 'Node.js · 3 instances', status: 'Live', live: true },
      { name: 'ai-assistant', meta: 'Python · FastAPI', status: 'Building', live: false },
      { name: 'postgres', meta: 'PostgreSQL 16 · backups on', status: 'Healthy', live: true },
      { name: 'worker', meta: 'Docker · scheduled jobs', status: 'Live', live: true },
    ],
    bars: [30, 34, 32, 40, 38, 46, 44, 52, 50, 58, 54, 62, 60, 66, 70, 68, 76, 82, 64, 58, 52, 48, 44, 40],
    log: [
      { time: '14:02:11', tag: 'deploy', text: 'main@4f2c91a build started' },
      { time: '14:02:52', tag: 'deploy', text: 'image built in 41s' },
      { time: '14:02:58', tag: 'live', text: 'storefront.acme.app · SSL ok' },
    ],
    website: {
      domain: 'acme-bakery.com',
      meta: 'Business plan · WordPress 6 · PHP 8.3',
      stats: [
        { label: 'SSL', value: 'Active', sub: 'Auto-renews' },
        { label: 'Storage', value: 'NVMe', sub: '34% used' },
        { label: 'Email', value: '3 mailboxes', sub: '@acme-bakery.com' },
        { label: 'Last backup', value: '04:00', sub: 'Today' },
      ],
      tools: [
        { icon: 'layout', label: 'WordPress' },
        { icon: 'mail', label: 'Email' },
        { icon: 'globe', label: 'Domains' },
        { icon: 'database', label: 'MySQL' },
        { icon: 'file', label: 'Files' },
        { icon: 'backup', label: 'Backups' },
      ] as { icon: IconName; label: string }[],
    },
  },

  stack: {
    label: 'Works with the stack you already use',
    items: ['GitHub', 'Docker', 'Node.js', 'Python', 'PHP', 'React', 'PostgreSQL', 'MySQL', 'WordPress', 'cPanel'],
  },

  products: {
    eyebrow: 'Products',
    title: 'Two products. One platform.',
    lead: 'Host a website on cPanel or ship an application from GitHub, with the same account, the same support and one bill.',
    web: {
      label: 'Web Hosting',
      title: 'Hosting Made Simple.',
      text: 'Reliable hosting for websites, businesses and WordPress projects.',
      features: ['Website Hosting', 'WordPress Hosting', 'Business Email', 'Domains and SSL', 'Easy cPanel Management'],
      link: { label: 'Explore Web Hosting', href: '/web-hosting' },
      chips: ['acme-bakery.com', 'SSL active', 'hello@ mailbox', 'WordPress 6', 'Daily backup'],
    },
    cloud: {
      label: 'Cloud Hosting',
      title: 'Deploy Anything. Scale Everything.',
      text: 'Deploy applications, manage databases and run your projects on modern cloud infrastructure.',
      features: ['GitHub Integration', 'One-Click Deployments', 'Docker Support', 'Multiple Languages', 'Database Management', 'Custom Domains'],
      link: { label: 'Explore Cloud Hosting', href: '/cloud-hosting' },
      command: 'git push origin main',
      result: 'api.acme.app',
    },
  },

  compare: {
    eyebrow: 'Compare',
    title: 'Which one is right for you?',
    lead: 'Both run on the same platform and the same account. Many customers use both.',
    rows: [
      { label: 'Best for', web: 'Websites, WordPress, online stores and business email', cloud: 'Web apps, APIs, containers and AI projects' },
      { label: 'You manage it with', web: 'cPanel', cloud: 'The RemoteGeeks dashboard' },
      { label: 'How you publish', web: 'Upload files, FTP or one-click installers', cloud: 'Push to GitHub, or deploy a Docker image' },
      { label: 'Languages', web: 'PHP and WordPress', cloud: 'Node.js, Python, PHP, React and any Dockerfile' },
      { label: 'Databases', web: 'MySQL', cloud: 'Managed PostgreSQL and MySQL' },
      { label: 'Email', web: 'Business mailboxes included', cloud: 'Bring your own provider' },
      { label: 'Pricing', web: 'Fixed monthly plans', cloud: 'Base plan plus usage' },
    ] as { label: string; web: string; cloud: string }[],
  },

  customers: {
    eyebrow: 'Customers',
    title: 'Built for developers and businesses.',
    items: [
      { icon: 'code', title: 'Developers', text: 'Push to GitHub and get a live URL. No servers to babysit.' },
      { icon: 'rocket', title: 'Startups', text: 'Launch fast on infrastructure that grows with traction.' },
      { icon: 'layers', title: 'Agencies', text: 'Manage every client site and app from one account.' },
      { icon: 'briefcase', title: 'Businesses', text: 'Websites and professional email that simply work.' },
      { icon: 'sparkle', title: 'AI Builders', text: 'Host models, agents and AI apps next to your data.' },
    ] as Feature[],
  },

  deploy: {
    eyebrow: 'Cloud Hosting',
    title: 'From repository to production in five steps.',
    steps: [
      { title: 'Connect GitHub', text: 'Authorise RemoteGeeks once and choose which repositories it can access.', file: 'github',
        log: [{ text: 'Authorising GitHub…', tone: 'muted' as LogTone }, { text: '✓ Connected as acme', tone: 'green' as LogTone }, { text: '✓ 12 repositories available', tone: 'green' as LogTone }] },
      { title: 'Select a repository', text: 'Pick a repo and branch. We detect the framework and runtime.', file: 'acme/storefront',
        log: [{ text: 'Importing acme/storefront@main', tone: 'plain' as LogTone }, { text: 'Detected: React · Node.js 22', tone: 'accent' as LogTone }, { text: 'Package manager: npm', tone: 'muted' as LogTone }] },
      { title: 'Configure deployment', text: 'Build and start commands, environment variables and region.', file: 'service.config',
        log: [{ text: 'build    npm run build', tone: 'plain' as LogTone }, { text: 'start    npm start', tone: 'plain' as LogTone }, { text: 'env      DATABASE_URL → postgres', tone: 'accent' as LogTone }, { text: 'region   [REGION]', tone: 'muted' as LogTone }] },
      { title: 'Deploy application', text: 'Follow the build live. SSL is issued automatically.', file: 'deploy · 4f2c91a',
        log: [{ text: '→ Building image', tone: 'plain' as LogTone }, { text: '→ Uploading artifacts', tone: 'plain' as LogTone }, { text: '→ Provisioning SSL', tone: 'plain' as LogTone }, { text: '✓ Live at storefront.acme.app', tone: 'green' as LogTone }] },
      { title: 'Manage from one dashboard', text: 'Services, databases, domains and logs in one place.', file: 'acme / production',
        log: [{ text: 'storefront     live     2 instances', tone: 'green' as LogTone }, { text: 'api            live     3 instances', tone: 'green' as LogTone }, { text: 'postgres       healthy  backups on', tone: 'green' as LogTone }, { text: 'ai-assistant   building', tone: 'amber' as LogTone }] },
    ] as { title: string; text: string; file: string; log: { text: string; tone: LogTone }[] }[],
  },

  ai: {
    eyebrow: 'AI application hosting',
    title: 'Ship AI apps next to your data.',
    text: 'Run Python APIs, agents and model-backed apps as services alongside your databases, with custom domains and SSL handled for you.',
    features: ['Python, Node.js and Docker runtimes', 'Managed PostgreSQL for app data', 'Environment variables for API keys', 'Scale instances as usage grows'],
    link: { label: 'Explore Cloud Hosting', href: '/cloud-hosting' },
    domain: 'ai.acme.app',
  },

  infrastructure: {
    eyebrow: 'Infrastructure',
    title: 'Fast, secure and looked after.',
    lead: 'The same production-grade foundation sits under every website and every application.',
    items: [
      { icon: 'bolt', title: 'High Performance', text: 'Tuned servers and caching for quick pages and APIs.' },
      { icon: 'drive', title: 'NVMe Storage', text: 'Every site, app and database runs on NVMe drives.' },
      { icon: 'server', title: 'Modern Cloud Infrastructure', text: 'Containerised workloads on current-generation hardware.' },
      { icon: 'lock', title: 'SSL Certificates', text: 'Issued and renewed automatically for every domain.' },
      { icon: 'backup', title: 'Automated Backups', text: 'Scheduled backups with point-and-click restore.' },
      { icon: 'shield', title: 'Security Protection', text: 'Firewalls, malware scanning and isolated accounts.' },
      { icon: 'sliders', title: 'Easy Management', text: 'cPanel for websites, a focused dashboard for apps.' },
      { icon: 'headset', title: 'Technical Support', text: 'Engineers who understand both hosting and code.' },
    ] as Feature[],
  },

  pricing: {
    eyebrow: 'Pricing',
    title: 'Simple, transparent pricing.',
    lead: 'Pick a product, then a plan. Upgrade or downgrade anytime.',
    tabs: [
      {
        value: 'web', label: 'Web Hosting', link: { label: 'Compare every Web Hosting feature', href: '/web-hosting#plans' },
        plans: [
          { name: 'Starter', blurb: 'For a personal site, portfolio or landing page.', price: '[PRICE]', unit: '/mo', cta: 'Choose Starter', features: ['1 website', '[N] GB NVMe storage', 'Free SSL certificate', 'cPanel control panel', '[N] email accounts', 'Weekly backups'] },
          { name: 'Business', blurb: 'For growing businesses and WordPress sites.', price: '[PRICE]', unit: '/mo', cta: 'Choose Business', featured: true, features: ['[N] websites', '[N] GB NVMe storage', 'One-click WordPress + staging', '[N] business email accounts', 'Daily backups', 'Free website migration'] },
          { name: 'Agency', blurb: 'For agencies managing many client websites.', price: '[PRICE]', unit: '/mo', cta: 'Choose Agency', features: ['[N] websites', '[N] GB NVMe storage', 'Unlimited SSL certificates', '[N] business email accounts', 'Daily backups', 'Priority technical support'] },
        ] as Plan[],
      },
      {
        value: 'cloud', label: 'Cloud Hosting', link: { label: 'Compare every Cloud Hosting feature', href: '/cloud-hosting#pricing' },
        plans: [
          { name: 'Hobby', blurb: 'For side projects, prototypes and experiments.', price: '[PRICE]', unit: '/mo + usage', cta: 'Start building', features: ['Deploy from GitHub', 'Node.js, Python, PHP, React', 'Custom domains + SSL', '[N] vCPU · [N] GB RAM per service', 'Community support'] },
          { name: 'Pro', blurb: 'For production apps, APIs and AI workloads.', price: '[PRICE]', unit: '/mo + usage', cta: 'Choose Pro', featured: true, features: ['Everything in Hobby', 'Docker deployments', 'Managed PostgreSQL + MySQL', 'Horizontal scaling', 'Automated database backups'] },
          { name: 'Team', blurb: 'For teams shipping many services together.', price: '[PRICE]', unit: '/mo + usage', cta: 'Choose Team', features: ['Everything in Pro', 'Shared team workspace', '[N] vCPU · [N] GB RAM per service', 'Usage alerts and limits', 'Priority technical support'] },
        ] as Plan[],
      },
    ],
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    items: [
      { q: 'What is the difference between Web Hosting and Cloud Hosting?', a: 'Web Hosting is for websites, WordPress and business email, managed in cPanel. Cloud Hosting is for applications: you deploy from GitHub or Docker and we run, scale and secure them.' },
      { q: 'Can I use both products on one account?', a: 'Yes. Websites and applications live side by side in the same RemoteGeeks account, with one support team and one bill.' },
      { q: 'Do you migrate existing websites?', a: 'Yes. Request a migration and our team moves your files, databases and email from your current host.' },
      { q: 'Which languages does Cloud Hosting support?', a: 'Node.js, Python, PHP and React are detected automatically. Anything else can be deployed with a Dockerfile.' },
      { q: 'Is SSL included?', a: 'Yes. Certificates are issued and renewed automatically for every domain on both products.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Your next big idea starts here.',
    text: 'Build, deploy and host with RemoteGeeks.',
    primary: { label: 'Get Started', href: '#' },
    secondary: { label: 'Talk to sales', href: '/contact' },
  },
};

export type LogTone = 'plain' | 'muted' | 'green' | 'accent' | 'amber';
