/**
 * Documentation page content. Text in `**double asterisks**` renders bold.
 * Placeholders in [square brackets] come from the design and are filled in the CMS.
 */

/** A token inside a code block; `tone` picks a highlight colour. */
export type CodeToken = string | { text: string; tone: 'comment' | 'value' };
export type CodeLine = CodeToken[];

export type DocBlock =
  | { type: 'heading'; id: string; text: string }
  | { type: 'text'; text: string }
  | { type: 'code'; lines: CodeLine[] }
  | { type: 'tip'; label: string; text: string };

export type DocPage = {
  slug: string;
  section: string;
  title: string;
  lede: string;
  /** "On this page" entries; `id` matches a heading block. */
  toc: { id: string; label: string }[];
  blocks: DocBlock[];
};

export type DocNavItem = { key: string; label: string; page: string };
export type DocNavGroup = { name: string; items: DocNavItem[] };

const pages: Record<string, DocPage> = {
  cloudQuick: {
    slug: 'deploy-your-first-app',
    section: 'Cloud Hosting',
    title: 'Deploy your first app',
    lede: 'Go from a GitHub repository to a live URL with SSL in four steps.',
    toc: [
      { id: 'connect-github', label: 'Connect GitHub' },
      { id: 'select-repository', label: 'Select a repository' },
      { id: 'environment-variables', label: 'Environment variables' },
      { id: 'custom-domain', label: 'Custom domain' },
    ],
    blocks: [
      { type: 'heading', id: 'connect-github', text: '1. Connect GitHub' },
      { type: 'text', text: 'From your dashboard choose **New service → Deploy from GitHub** and authorise RemoteGeeks. You can limit access to specific repositories.' },
      { type: 'heading', id: 'select-repository', text: '2. Select a repository' },
      { type: 'text', text: 'Pick the repository and branch. We detect Node.js, Python, PHP, React and Dockerfiles automatically.' },
      {
        type: 'code',
        lines: [
          [{ text: '# detected settings', tone: 'comment' }],
          ['runtime:  node 22'],
          ['build:    npm run build'],
          ['start:    npm start'],
        ],
      },
      { type: 'heading', id: 'environment-variables', text: '3. Add environment variables' },
      { type: 'text', text: 'Add secrets and connection strings under **Variables**. Linked databases inject their URL for you.' },
      {
        type: 'code',
        lines: [
          ['DATABASE_URL=', { text: 'ref(postgres.URL)', tone: 'value' }],
          ['NODE_ENV=production'],
        ],
      },
      { type: 'tip', label: 'Tip', text: 'Every push to your selected branch triggers a new deploy. Turn this off under Settings → Deploys.' },
      { type: 'heading', id: 'custom-domain', text: '4. Add a custom domain' },
      { type: 'text', text: 'Open **Domains**, add your domain and create the CNAME record shown. SSL is issued automatically.' },
    ],
  },
  webQuick: {
    slug: 'launch-your-first-website',
    section: 'Web Hosting',
    title: 'Launch your first website',
    lede: 'Get a website and business email online with Web Hosting and cPanel.',
    toc: [
      { id: 'plan-and-domain', label: 'Plan and domain' },
      { id: 'open-cpanel', label: 'Open cPanel' },
      { id: 'wordpress-or-upload', label: 'WordPress or upload' },
      { id: 'business-email', label: 'Business email' },
    ],
    blocks: [
      { type: 'heading', id: 'plan-and-domain', text: '1. Choose a plan and domain' },
      { type: 'text', text: 'Pick a Web Hosting plan and register a new domain or connect one you already own.' },
      { type: 'heading', id: 'open-cpanel', text: '2. Open cPanel' },
      { type: 'text', text: "Sign in to your RemoteGeeks dashboard and click **Open cPanel**. You're signed in automatically." },
      { type: 'heading', id: 'wordpress-or-upload', text: '3. Install WordPress or upload your site' },
      { type: 'text', text: 'Use the one-click WordPress installer, or upload files with the File Manager or FTP.' },
      {
        type: 'code',
        lines: [
          ['Host:      ftp.yourdomain.com'],
          ['Username:  [cPanel username]'],
          ['Port:      21'],
        ],
      },
      { type: 'heading', id: 'business-email', text: '4. Create business email' },
      { type: 'text', text: 'In cPanel go to **Email Accounts → Create**. Connect the mailbox to any mail app with IMAP and SMTP.' },
      { type: 'tip', label: 'Tip', text: 'Moving from another host? Request a free migration and our team will move your files, databases and email.' },
    ],
  },
};

export const docs = {
  hero: {
    eyebrow: 'Documentation',
    title: 'Build, deploy and host.',
    titleAccent: 'Step by step.',
    searchLabel: 'Search documentation',
    searchPlaceholder: 'Search the docs…',
    searchShortcut: '/',
  },

  breadcrumbRoot: 'Docs',
  navLabel: 'Docs',
  tocTitle: 'On this page',
  defaultItem: 'g1',

  nav: [
    {
      name: 'Getting started',
      items: [
        { key: 'g1', label: 'Deploy your first app', page: 'cloudQuick' },
        { key: 'g2', label: 'Launch your first website', page: 'webQuick' },
      ],
    },
    {
      name: 'Web Hosting',
      items: [
        { key: 'w1', label: 'cPanel basics', page: 'webQuick' },
        { key: 'w2', label: 'WordPress', page: 'webQuick' },
        { key: 'w3', label: 'Business email', page: 'webQuick' },
      ],
    },
    {
      name: 'Cloud Hosting',
      items: [
        { key: 'c1', label: 'GitHub deploys', page: 'cloudQuick' },
        { key: 'c2', label: 'Docker', page: 'cloudQuick' },
        { key: 'c3', label: 'Databases', page: 'cloudQuick' },
        { key: 'c4', label: 'Scaling', page: 'cloudQuick' },
      ],
    },
    {
      name: 'Domains & SSL',
      items: [
        { key: 'd1', label: 'Custom domains', page: 'cloudQuick' },
        { key: 'd2', label: 'SSL certificates', page: 'webQuick' },
      ],
    },
  ] satisfies DocNavGroup[],

  pages,

  search: {
    emptyTitle: 'No matching pages',
    emptyText: 'Try a different word, or browse all topics.',
    clear: 'Clear search',
  },

  feedback: {
    question: 'Was this page helpful?',
    yes: 'Yes',
    no: 'No',
    thanks: 'Thanks for the feedback.',
    support: { label: 'Still stuck? Contact support', href: '/contact' },
  },
};
