import type { IconName } from '@/components/Icon';

type Link = { label: string; href: string };

/** Where "Start deploying" goes: sign up (or sign in), then straight into the portal. */
/** Straight to the plans (signed-out visitors create an account first and come back here). */
const START = '/panel/launchpad/plans';

/**
 * Launchpad page content (editable in the CMS as "Launchpad").
 * Prices are not here: they come from Billing → Plans (product "Launchpad").
 * Cloud providers are not here either: they come from Launchpad → Launchpad settings.
 */
export const launchpad = {
  meta: {
    title: 'Launchpad: deploy apps with AI',
    description: 'Deploy apps from GitHub, from your AI coding tools, or from a single prompt. Live URL, free HTTPS, logs, databases and an AI assistant that fixes failed deploys.',
  },

  hero: {
    eyebrow: 'Launchpad',
    title: 'Build with AI.',
    titleAccent: 'Deploy instantly.',
    lead: 'Push from GitHub, deploy from Claude Code, Cursor or ChatGPT, or just describe what you want. Launchpad builds it, puts it online with free HTTPS, and keeps it running.',
    primary: { label: 'Start deploying', href: START } as Link,
    secondary: { label: 'See how it works', href: '#how-it-works' } as Link,
    note: 'No servers to set up. No Docker knowledge needed.',
  },

  /** The animated deploy card in the hero. */
  deploy: {
    app: 'kitefield-store',
    branch: 'main',
    commit: 'Add checkout page',
    steps: ['Cloning repository', 'Detected Next.js 15 · npm', 'Installing dependencies', 'Building', 'Starting on port 3000', 'Issuing HTTPS certificate'],
    url: 'kitefield-store-7k2.remotegeeks.online',
    status: 'Live',
  },

  ways: {
    eyebrow: 'Three ways to deploy',
    title: 'Ship it the way you build it.',
    lead: 'However your code gets written, it gets online the same way: fast, secure and without touching a server.',
    items: [
      {
        icon: 'branch' as IconName,
        label: 'Deploy from GitHub',
        title: 'Connect a repo. Every push goes live.',
        text: 'Pick a repository and branch. We detect the framework, build command and port, then redeploy on every push.',
        lines: ['$ git push origin main', '→ Build started · a41f9c2', '✓ Live in 48s'],
      },
      {
        icon: 'sparkle' as IconName,
        label: 'Deploy with AI',
        title: 'Deploy from Claude Code, Cursor or ChatGPT.',
        text: 'Connect your AI coding tool once with a personal token. Then ask it to deploy, read logs or set variables, right from your editor.',
        lines: ['> deploy this app to Launchpad', '→ Using Launchpad tools', '✓ Live at kitefield-store-7k2.remotegeeks.online'],
      },
      {
        icon: 'bolt' as IconName,
        label: 'Deploy with a prompt',
        title: 'Describe it. Review the plan. Confirm.',
        text: 'Type what you want in plain words. The assistant shows exactly what it will create, and nothing happens until you click Confirm.',
        lines: ['“Deploy my Next.js app with a Postgres database”', '→ Plan: 1 app, 1 database, 2 variables', '✓ Waiting for your confirmation'],
      },
    ],
  },

  how: {
    eyebrow: 'How it works',
    title: 'From code to a live URL in four steps.',
    steps: [
      { icon: 'branch' as IconName, title: 'Connect', text: 'Link GitHub or your AI tool. Your code stays where it is.' },
      { icon: 'search' as IconName, title: 'Detect', text: 'We read your project and fill in the framework, commands, port and variables.' },
      { icon: 'rocket' as IconName, title: 'Deploy', text: 'We build it in an isolated container and stream the logs as it happens.' },
      { icon: 'globe' as IconName, title: 'Live URL', text: 'Your app is online with HTTPS. Add your own domain whenever you like.' },
    ],
  },

  frameworks: {
    eyebrow: 'Supported frameworks',
    title: 'If it runs, it deploys.',
    lead: 'Popular frameworks are detected automatically. Anything else runs from a Dockerfile.',
    items: [
      { mono: 'N', label: 'Next.js' },
      { mono: 'Re', label: 'React' },
      { mono: 'No', label: 'Node.js' },
      { mono: 'Ex', label: 'Express' },
      { mono: 'Vu', label: 'Vue' },
      { mono: 'Nu', label: 'Nuxt' },
      { mono: 'Ph', label: 'PHP' },
      { mono: 'La', label: 'Laravel' },
      { mono: 'Py', label: 'Python' },
      { mono: 'Dj', label: 'Django' },
      { mono: 'Fl', label: 'Flask' },
      { mono: 'St', label: 'Static sites' },
      { mono: 'Do', label: 'Docker' },
    ],
  },

  assistant: {
    eyebrow: 'AI assistant',
    title: 'Your deploy failed. The fix is one click away.',
    lead: 'Every app has an assistant on the right that can see its settings, recent deploys and logs. It explains problems in plain words and proposes the fix. Nothing changes until you click Apply.',
    points: [
      'Reads build and runtime logs, never your secret values',
      'Proposes changes you can review before applying',
      'Every action it takes is recorded in your audit log',
    ],
    app: 'kitefield-store',
    failedStep: 'Deploy failed · 2 min ago',
    logLines: ['> next start', 'ready - started server on 0.0.0.0:8080', 'Health check failed: no response on port 3000'],
    question: 'Why did my deploy fail?',
    answer: 'Your app is listening on port 8080, but Launchpad is checking port 3000, so the health check never succeeds. Set PORT to 3000 and redeploy.',
    proposal: 'Set PORT = 3000, then redeploy',
    applyLabel: 'Apply',
    dismissLabel: 'Not now',
  },

  infrastructure: {
    eyebrow: 'Infrastructure',
    title: 'Built on world-class cloud infrastructure.',
    lead: 'Customer apps run in enterprise-grade data centres, not shared budget servers. Every app is isolated, encrypted and watched.',
    providersLabel: 'Customer apps run on',
    points: [
      { icon: 'lock' as IconName, title: 'Automatic HTTPS', text: 'Every app and custom domain gets a free certificate that renews on its own.' },
      { icon: 'box' as IconName, title: 'Isolated containers', text: 'Each app runs in its own container with CPU and memory limits, so one app can’t slow down another.' },
      { icon: 'shield' as IconName, title: 'Encrypted secrets', text: 'Environment variables are encrypted at rest, hidden in the dashboard and never written to logs.' },
      { icon: 'server' as IconName, title: 'Firewalled servers', text: 'App servers only accept web traffic. Everything else is closed by default.' },
      { icon: 'backup' as IconName, title: 'Daily backups', text: 'Managed databases are backed up every day so you can restore when you need to.' },
      { icon: 'trend' as IconName, title: 'Monitored around the clock', text: 'Health checks restart apps that stop responding, and we watch server capacity for you.' },
    ],
    certNote: 'Our cloud providers operate data centres certified to standards such as ISO/IEC 27001 and SOC 2. Those certifications belong to the providers.',
  },

  features: {
    eyebrow: 'Everything included',
    title: 'The whole toolbox, none of the setup.',
    items: [
      { icon: 'branch' as IconName, title: 'Auto-deploy on push', text: 'Connect a branch and every push redeploys automatically.' },
      { icon: 'layers' as IconName, title: 'Preview deployments', text: 'Each pull request gets its own URL to test before you merge.' },
      { icon: 'migrate' as IconName, title: 'One-click rollbacks', text: 'Something broke? Go back to any earlier deploy in seconds.' },
      { icon: 'globe' as IconName, title: 'Custom domains + free HTTPS', text: 'Use your own domain. If it’s with RemoteGeeks, we set the DNS for you.' },
      { icon: 'code' as IconName, title: 'Logs and metrics', text: 'Live build and runtime logs, plus CPU, memory and network charts.' },
      { icon: 'database' as IconName, title: 'Managed databases', text: 'PostgreSQL, MySQL and Redis, connected to your app automatically.' },
      { icon: 'sliders' as IconName, title: 'Environment variables', text: 'Masked by default, bulk edit, or import a .env file.' },
      { icon: 'briefcase' as IconName, title: 'Simple, usage-based billing', text: 'One bill with your domains and email. Clear limits, no surprises.' },
    ],
  },

  pricing: {
    eyebrow: 'Pricing',
    title: 'Start small. Grow when you’re ready.',
    lead: 'Every plan includes HTTPS, logs, rollbacks and the AI assistant.',
    unit: '/mo',
    emptyTitle: 'Plans are on the way',
    emptyText: 'Launchpad pricing will be published here shortly. Create your account now and we’ll let you know the moment you can deploy.',
    emptyCta: { label: 'See plans', href: START } as Link,
  },

  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered.',
    note: { before: 'Still unsure? ', link: { label: 'Talk to an engineer', href: '/contact' } as Link, after: ', we’re happy to help.' },
    items: [
      { q: 'Do I need to know Docker or servers?', a: 'No. Connect a repository and Launchpad works out how to build and run it. If you already have a Dockerfile, we use it.' },
      { q: 'How does deploying with AI work?', a: 'You create a personal Launchpad token and add it to Claude Code, Cursor or ChatGPT with a copy-and-paste setup. Your AI tool can then deploy, read logs and set variables for you. Any tool that pushes to GitHub can also deploy through auto-deploy.' },
      { q: 'Can the AI assistant change things on its own?', a: 'No. It proposes changes and you click Apply. Deleting, stopping a live app or rolling back always asks you to confirm again.' },
      { q: 'Does the AI see my passwords and API keys?', a: 'No. The assistant sees the names of your environment variables, never their values.' },
      { q: 'Can I use my own domain?', a: 'Yes. Add your domain, follow the DNS steps (or let us do it if your domain is with RemoteGeeks), and HTTPS is set up automatically.' },
      { q: 'Is it billed with my other RemoteGeeks services?', a: 'Yes. Launchpad uses the same account, the same card and the same billing page as your domains and email.' },
    ],
  },

  cta: {
    title: 'Your next app is one push away.',
    text: 'Create your account and deploy your first app in minutes.',
    primary: { label: 'Start deploying', href: START } as Link,
    secondary: { label: 'Talk to an engineer', href: '/contact' } as Link,
  },
};

export type LaunchpadContent = typeof launchpad;
