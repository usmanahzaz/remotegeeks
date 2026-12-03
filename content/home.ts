import type { IconName } from '@/components/Icon';
import type { Feature } from '@/components/ui';
import type { FaqItem } from '@/components/interactive';

/** Homepage content. [PRICE] / [N] / [REGION] are placeholders from the design, to be filled in the CMS. */
export const home = {
  hero: {
    badge: { label: 'New', text: 'AI application hosting on Cloud Hosting', href: '/cloud-hosting' },
    title: 'Everything you need to build, deploy',
    titleAccent: '& host.',
    lead: 'From your first website to your next big application, RemoteGeeks gives you the infrastructure, tools and hosting you need to bring your ideas online.',
    primary: { label: 'Get Started', href: '/panel/launchpad/plans' },
    secondary: { label: 'Explore Hosting', href: '#products' },
  },

  dashboard: {
    services: [
      { name: 'storefront', meta: 'React · storefront.kitefield.app', status: 'Live', live: true },
      { name: 'api', meta: 'Node.js · 3 instances', status: 'Live', live: true },
      { name: 'ai-assistant', meta: 'Python · FastAPI', status: 'Building', live: false },
      { name: 'postgres', meta: 'PostgreSQL 16 · backups on', status: 'Healthy', live: true },
      { name: 'worker', meta: 'Docker · scheduled jobs', status: 'Live', live: true },
    ],
    bars: [30, 34, 32, 40, 38, 46, 44, 52, 50, 58, 54, 62, 60, 66, 70, 68, 76, 82, 64, 58, 52, 48, 44, 40],
    log: [
      { time: '14:02:11', tag: 'deploy', text: 'main@4f2c91a build started' },
      { time: '14:02:52', tag: 'deploy', text: 'image built in 41s' },
      { time: '14:02:58', tag: 'live', text: 'storefront.kitefield.app · SSL ok' },
    ],
    website: {
      domain: 'brambleandrye.com',
      meta: 'WordPress · Launchpad',
      stats: [
        { label: 'SSL', value: 'Active', sub: 'Auto-renews' },
        { label: 'Storage', value: 'NVMe', sub: '34% used' },
        { label: 'Email', value: '3 mailboxes', sub: '@brambleandrye.com' },
        { label: 'Last deploy', value: '04:00', sub: 'Today' },
      ],
      tools: [
        { icon: 'layout', label: 'WordPress' },
        { icon: 'mail', label: 'Email' },
        { icon: 'globe', label: 'Domains' },
        { icon: 'database', label: 'MySQL' },
        { icon: 'file', label: 'Files' },
        { icon: 'sliders', label: 'Variables' },
      ] as { icon: IconName; label: string }[],
    },
  },

  stack: {
    label: 'Works with the stack you already use',
    items: ['GitHub', 'Docker', 'Node.js', 'Python', 'PHP', 'React', 'PostgreSQL', 'MySQL', 'WordPress', 'Next.js'],
  },

  products: {
    eyebrow: 'Products',
    title: 'Apps, domains and email. One platform.',
    lead: 'Ship an application from GitHub, then give it a name and a mailbox, with the same account, the same support and one bill.',
    web: {
      label: 'Domains & Email',
      title: 'Your Name. Your Inbox.',
      text: 'Register your domain and put professional email on it in a few clicks.',
      features: ['Domain Registration', 'Domain Transfers', 'Free WHOIS Privacy', 'DNS Management', 'Premium Email', 'Google Workspace'],
      link: { label: 'Search domains', href: '/domains' },
      chips: ['brambleandrye.com', 'hello@ mailbox', 'WHOIS privacy on', 'Auto-renew on'],
    },
    cloud: {
      label: 'Cloud Hosting',
      title: 'Deploy Anything. Scale Everything.',
      text: 'Deploy applications, manage databases and run your projects on modern cloud infrastructure.',
      features: ['GitHub Integration', 'One-Click Deployments', 'Docker Support', 'Multiple Languages', 'Database Management', 'Custom Domains'],
      link: { label: 'Explore Cloud Hosting', href: '/cloud-hosting' },
      command: 'git push origin main',
      result: 'api.kitefield.app',
    },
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
        log: [{ text: 'Authorising GitHub…', tone: 'muted' as LogTone }, { text: '✓ Connected as kitefield', tone: 'green' as LogTone }, { text: '✓ 12 repositories available', tone: 'green' as LogTone }] },
      { title: 'Select a repository', text: 'Pick a repo and branch. We detect the framework and runtime.', file: 'kitefield/storefront',
        log: [{ text: 'Importing kitefield/storefront@main', tone: 'plain' as LogTone }, { text: 'Detected: React · Node.js 22', tone: 'accent' as LogTone }, { text: 'Package manager: npm', tone: 'muted' as LogTone }] },
      { title: 'Configure deployment', text: 'Build and start commands, environment variables and region.', file: 'service.config',
        log: [{ text: 'build    npm run build', tone: 'plain' as LogTone }, { text: 'start    npm start', tone: 'plain' as LogTone }, { text: 'env      DATABASE_URL → postgres', tone: 'accent' as LogTone }, { text: 'region   [REGION]', tone: 'muted' as LogTone }] },
      { title: 'Deploy application', text: 'Follow the build live. SSL is issued automatically.', file: 'deploy · 4f2c91a',
        log: [{ text: '→ Building image', tone: 'plain' as LogTone }, { text: '→ Uploading artifacts', tone: 'plain' as LogTone }, { text: '→ Provisioning SSL', tone: 'plain' as LogTone }, { text: '✓ Live at storefront.kitefield.app', tone: 'green' as LogTone }] },
      { title: 'Manage from one dashboard', text: 'Services, databases, domains and logs in one place.', file: 'kitefield / production',
        log: [{ text: 'storefront     live     2 instances', tone: 'green' as LogTone }, { text: 'api            live     3 instances', tone: 'green' as LogTone }, { text: 'postgres       healthy  backups on', tone: 'green' as LogTone }, { text: 'ai-assistant   building', tone: 'amber' as LogTone }] },
    ] as { title: string; text: string; file: string; log: { text: string; tone: LogTone }[] }[],
  },

  ai: {
    eyebrow: 'AI application hosting',
    title: 'Ship AI apps next to your data.',
    text: 'Run Python APIs, agents and model-backed apps as services alongside your databases, with custom domains and SSL handled for you.',
    features: ['Python, Node.js and Docker runtimes', 'Managed PostgreSQL for app data', 'Environment variables for API keys', 'Scale instances as usage grows'],
    link: { label: 'Explore Cloud Hosting', href: '/cloud-hosting' },
    domain: 'ai.kitefield.app',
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
      { icon: 'backup', title: 'Automated Backups', text: 'Daily off-server backups of app files and databases, restored in one click.' },
      { icon: 'shield', title: 'Security Protection', text: 'Firewalls, malware scanning and isolated accounts.' },
      { icon: 'sliders', title: 'Easy Management', text: 'One dashboard for your apps, domains and email.' },
      { icon: 'headset', title: 'Technical Support', text: 'Engineers who understand both hosting and code.' },
    ] as Feature[],
  },

  pricing: {
    eyebrow: 'Pricing',
    title: 'Simple, transparent pricing.',
    lead: 'Pick a product, then a plan. Upgrade or downgrade anytime.',
    tabs: [
      {
        value: 'launchpad' as 'launchpad' | 'cloud', label: 'Launchpad', link: { label: 'See everything in Launchpad', href: '/launchpad#pricing' },
      },
      {
        value: 'cloud' as 'launchpad' | 'cloud', label: 'Cloud Hosting', link: { label: 'Compare every Cloud Hosting feature', href: '/cloud-hosting#pricing' },
      },
    ],
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    items: [
      { q: 'What can I do with RemoteGeeks?', a: 'Deploy websites and applications with Launchpad, register domains, and add professional email with Premium Email or Google Workspace. Everything lives in one account.' },
      { q: 'Can I use everything on one account?', a: 'Yes. Apps, domains and email live side by side in the same RemoteGeeks account, with one support team and one bill.' },
      { q: 'Can I run WordPress?', a: 'Yes. Launchpad has a WordPress template: one click creates the site with its own database on its own address, and you can add your domain afterwards.' },
      { q: 'Which languages does Cloud Hosting support?', a: 'Node.js, Python, PHP and React are detected automatically. Anything else can be deployed with a Dockerfile.' },
      { q: 'Is SSL included?', a: 'Yes. Certificates are issued and renewed automatically for every app and every domain you connect.' },
    ] as FaqItem[],
  },

  cta: {
    title: 'Your next big idea starts here.',
    text: 'Build, deploy and host with RemoteGeeks.',
    primary: { label: 'Get Started', href: '/panel/launchpad/plans' },
    secondary: { label: 'Talk to sales', href: '/contact' },
  },
};

export type LogTone = 'plain' | 'muted' | 'green' | 'accent' | 'amber';
