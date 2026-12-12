import type { BuildIconName } from '@/components/build/BuildIcon';

/**
 * Words for RemoteGeeks Build (the AI website and app builder) on the home page and /build.
 * Kept in code while the builder is in development; moves into the CMS once it launches.
 */
export type BuildPlan = {
  name: string;
  /** The portal plan it buys (lib/build/plan-seeds.ts); none for plans sold by talking to us */
  slug?: string;
  /** Card colour in the stacked plan cards on the home page */
  tone: 'light' | 'soft' | 'accent' | 'dark';
  icon: BuildIconName;
  price: string;
  period: string;
  headline: string[];
  features: string[];
  missing?: string[];
  small: string[];
  cta: string;
  featured?: boolean;
};

export const build = {
  /** Home page while Geekie leads it. Kept under ~60 characters (title) and ~155 (description) so Google shows them whole. */
  meta: {
    title: 'Geekie by RemoteGeeks: AI Website and App Builder',
    description:
      'Describe a website or app and Geekie builds it, puts it online and gives you the code. Domains, business email and hosting from RemoteGeeks, in one account.',
  },
  /** The /geekie product page: its own title so it doesn't compete with the home page. */
  productMeta: {
    title: 'Geekie: Build Websites and Apps with AI',
    description:
      'Chat to build a website or app, go live on your own domain, add bookings, SEO or a store, and download the code. See how Geekie works and what it costs.',
  },
  /** Who RemoteGeeks is, for search engines and AI answers (Organization schema and the default description). */
  about:
    'RemoteGeeks makes Geekie, the AI builder for websites and apps, and puts hosting, domain names and business email in the same account, with real engineers behind it.',
  hero: {
    badge: { name: 'Geekie', text: 'The AI builder from RemoteGeeks' },
    title: 'Imagine.',
    titleAccent: 'Build. Own.',
    lead: 'Websites, apps, dashboards and mobile apps from a few sentences. Live in minutes, and the code is yours to keep.',
    placeholders: [
      'A booking site for my barber shop with online payments',
      'A dashboard that shows my sales by week',
      'A website for my bakery with a menu and opening hours',
      'An app where clients check the status of their orders',
      'A members area where my students see their lessons',
    ],
    button: 'Build it',
  },
  kinds: {
    title: 'What will you build?',
    lead: 'Pick a starting point. We ask what it is for and write a strong first prompt for you.',
    items: [
      { id: 'website', title: 'Websites', text: 'A site for your business that looks great on phones, with your menu, prices, gallery and reviews. Live on its own address in minutes.', cta: 'Build a website', img: 'pixelnest' },
      { id: 'app', title: 'Apps', text: 'Bookings, client portals, orders and CRMs, with a database and sign-in for your customers and your team.', cta: 'Build an app', img: 'mediview' },
      { id: 'dashboard', title: 'Dashboards', text: 'Sales, stock, money and projects as clear charts and totals, so you see how the business is doing at a glance.', cta: 'Build a dashboard', img: 'learnly' },
      { id: 'mobile', title: 'Mobile apps', text: 'Real iPhone and Android apps you try on your own phone while you build, then publish under your own name.', cta: 'Build a mobile app', img: 'taskflow', phone: true },
    ],
  },
  stack: {
    title: 'Everything it needs.',
    titleAccent: 'Nothing to set up.',
    lead: 'Hosting, a database and sign-in come with it, so you never touch a server. And unlike other builders, you can take it all with you.',
    badges: ['Database', 'Sign-in', 'https', 'Your code'],
    items: [
      { title: 'Database and sign-in, built in', text: 'Customers create accounts, your team gets its own access, and every record is saved in a real database. The first account becomes the admin. On Starter and up.' },
      { title: 'Live in one click', text: 'Every site gets its own secure address on remotegeeks.online. Change something, then update the live site with one more click.' },
      { title: 'Your own domain and email', text: 'Connect a domain you already own or buy one here, and add business email for your team in the same account.' },
      { title: 'Your code and your data', text: 'Download the full React and Node code and your database at any time. No RemoteGeeks parts inside, so it runs anywhere. On Starter and up.' },
      { title: 'iPhone and Android apps', text: 'Business and up build real phone apps. Try them on your phone while you build and publish them under your own App Store and Google Play accounts.' },
      { title: 'Real engineers when you need them', text: 'Stuck, or want it checked before launch? Our engineers finish, fix and review it. Included on the Geeks plan, available to order on the others.' },
    ],
  },
  steps: {
    eyebrow: 'How it works',
    title: 'From idea to live in three steps.',
    items: [
      { n: '1', title: 'Describe it', text: 'Say what you want in your own words. We show you the pages and features before anything is built.' },
      { n: '2', title: 'Watch it build', text: 'Chat to change anything. See it update live, on desktop and on your phone. Undo any step.' },
      { n: '3', title: 'Go live', text: 'One click puts it online. Add your own domain and business email in the same place.' },
    ],
  },
  plans: {
    eyebrow: 'Pricing',
    title: 'Pick your plan.',
    lead: 'Start small and grow when you need to. Every message builds or changes something, and you never pay more than your plan.',
    note: 'Prices in US dollars, billed monthly. Cancel any time.',
    items: [
      {
        name: 'Basic', slug: 'build-basic', tone: 'light', icon: 'sparkle', price: '$1.99', period: '/ month', headline: ['10 messages', '1 website'],
        features: ['Live on name.remotegeeks.online', 'Works on phones', 'Checked before you see it'],
        missing: ['No database or sign-in', 'No code, no own domain'],
        small: ['"Built with RemoteGeeks" badge', 'Top-up: 15 messages for $4.99'], cta: 'Start for $1.99',
      },
      {
        name: 'Starter', slug: 'build-starter', tone: 'accent', icon: 'rocket', price: '$20', period: '/ month', headline: ['100 messages', 'Unlimited projects'], featured: true,
        features: ['Database and user sign-in', 'Your own domain', 'Your code: download and GitHub', 'Installable on phones', 'No badge'],
        small: ['Live sites: 3', 'Top-up: 30 messages for $10'], cta: 'Choose Starter',
      },
      {
        name: 'Business', slug: 'build-business', tone: 'soft', icon: 'briefcase', price: '$100', period: '/ month', headline: ['500 messages', 'Unlimited projects'],
        features: ['Everything in Starter', 'iPhone and Android app', 'Opus mode for hard work', 'Priority builds', 'Team members', 'Priority human help'],
        small: ['Live sites: unlimited (fair use)', 'Mobile apps: 3 · App Store builds: 10 a month'], cta: 'Choose Business',
      },
      {
        name: 'Geeks', tone: 'dark', icon: 'users', price: '$299', period: '/ month', headline: ['600 messages', 'Real engineers, 5 hours a month'],
        features: ['Everything in Business', 'Fixes, features, code and security review', 'Private chat, reply in 4 working hours', 'App Store and Google Play publishing done for you', 'Monthly call'],
        small: ['Live sites: unlimited (fair use)', 'Mobile apps: 5 · Extra engineer hours ~$60'], cta: 'Talk to the Geeks',
      },
    ] satisfies BuildPlan[],
  },
  services: {
    eyebrow: 'Everything else it needs',
    title: 'Domains, email and hosting, in the same account.',
    lead: 'Already have a site or app? Our hosting, domains and business email work on their own too.',
  },
  faq: [
    { q: 'Do I really own the code?', a: 'Yes. On Starter and up you can download the full code and database, or push it to your GitHub, at any time. It is standard React and Node code with no RemoteGeeks parts, so it runs anywhere. If you leave, you keep everything you downloaded.' },
    { q: 'What do I get for $1.99?', a: 'One website, built and changed with 10 messages, live on its own name.remotegeeks.online address. Upgrade any time to add a database, sign-in, your own domain and the code.' },
    { q: 'What is a message?', a: 'Each thing you ask for (build the site, add a page, change the colours, fix something) is one message. Small changes and big changes cost the same.' },
    { q: 'Can it build mobile apps?', a: 'Yes. Business and up build real iPhone and Android apps. You try them on your phone while you build, and publish them under your own App Store and Google Play accounts. On the Geeks plan we publish them for you.' },
    { q: 'What if the AI gets stuck?', a: 'Ask it to try again, or hand it to our engineers. The Geeks plan includes 5 engineer hours a month; on other plans you can order help when you need it.' },
  ],
  cta: {
    title: 'What will you build first?',
    text: 'Start for $1.99. Keep the code.',
    primary: { label: 'Start building', href: '#build' },
    secondary: { label: 'See pricing', href: '/#pricing' },
  },
};

/** The /geekie product page (the home page leads with the prompt box instead). */
export const geekiePage = {
  hero: {
    chip: 'Geekie · The AI builder from RemoteGeeks',
    title: 'Describe it.',
    titleAccent: 'Geekie builds it.',
    lead: 'Websites, apps and dashboards from a few sentences. Geekie writes real code, puts it online on your own domain, and hands you the keys.',
    primary: 'Start building',
    secondary: 'See plans',
    ticks: ['From $1.99 a month', 'Live in minutes', 'You own the code'],
  },
  facts: [
    { big: 'About a minute', small: 'from “Go live” to a secure address' },
    { big: 'React and Node', small: 'real code you can download' },
    { big: 'Database and sign-in', small: 'built in, nothing to set up' },
    { big: 'Real engineers', small: 'when you want a human to take over' },
  ],
  tour: {
    eyebrow: 'Inside Geekie',
    title: 'One place to build, launch and grow.',
    lead: 'Chat on the left, your site on the right, and everything it needs a tab away.',
    items: [
      {
        art: 'chat', icon: 'sparkle', title: 'Chat to build. Watch it change.',
        text: 'Say what you want in your own words. Geekie builds it, checks it works, and shows it to you on desktop, tablet and phone.',
        points: ['Add your own photos, videos and links', 'Every change is saved, undo any step', 'Broken changes are thrown away, free'],
      },
      {
        art: 'launch', icon: 'rocket', title: 'Go live on your own domain.',
        text: 'One click puts your site online. Connect a domain you own, or buy one in the same panel, and add business email for your team.',
        points: ['Secure https address in about a minute', 'Domains, Premium Email and Google Workspace', 'Same prices and checkout as your portal'],
      },
      {
        art: 'addons', icon: 'layers', title: 'Bookings, SEO and a store, included.',
        text: 'The things a business site needs are a click away. Pick one and Geekie writes the request for you to send.',
        points: ['Booking and enquiry forms', 'Search titles, sitemap and share previews', 'Visitor analytics and an online store'],
      },
      {
        art: 'code', icon: 'code', title: 'Your code. Your data. Yours.',
        text: 'Geekie writes standard React and Node code with no RemoteGeeks parts inside. Download it or push it to GitHub whenever you like.',
        points: ['Download the code and the database', 'Push to your own GitHub', 'Runs anywhere, even if you leave'],
      },
    ] as { art: 'chat' | 'launch' | 'addons' | 'code'; icon: BuildIconName; title: string; text: string; points: string[] }[],
  },
  made: {
    eyebrow: 'What you can build',
    title: 'From a few sentences to a finished product.',
    lead: 'Example websites, apps and dashboards of the kind Geekie builds.',
    items: [
      { img: 'nortravel', name: 'NorTravel', kind: 'Travel website' },
      { img: 'chronotask', name: 'ChronoTask', kind: 'Task and team app' },
      { img: 'learnly', name: 'Learnly', kind: 'Learning dashboard' },
      { img: 'mediview', name: 'Mediview', kind: 'Health records app' },
      { img: 'artverse', name: 'ArtVerse', kind: 'Digital art marketplace' },
      { img: 'pixelnest', name: 'PixelNest', kind: 'Creative studio website' },
    ],
  },
  compare: {
    eyebrow: 'Why Geekie',
    title: 'The speed of a builder. The freedom of your own code.',
    cols: ['Geekie', 'Template builders', 'Hiring an agency'],
    rows: [
      { label: 'Built from your own words', values: [true, false, true] },
      { label: 'Time to go live', values: ['Minutes', 'Days', 'Weeks'] },
      { label: 'You own the code', values: [true, false, 'Usually'] },
      { label: 'Database and customer sign-in', values: [true, 'Extra apps', 'Extra cost'] },
      { label: 'Changes', values: ['Just ask', 'Do it yourself', 'Pay per change'] },
      { label: 'Domain, email and hosting in one account', values: [true, 'Some', false] },
      { label: 'Real engineers when you’re stuck', values: [true, false, true] },
      { label: 'Starting price', values: ['$1.99 a month', 'Monthly plan', 'Thousands up front'] },
    ] as { label: string; values: (boolean | string)[] }[],
    note: 'Database, sign-in, your own domain and code download come with Starter and up. Typical options shown; individual products differ.',
  },
};
