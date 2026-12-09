import type { BuildIconName } from '@/components/build/BuildIcon';

/**
 * Words for RemoteGeeks Build (the AI website and app builder) on the home page and /build.
 * Kept in code while the builder is in development; moves into the CMS once it launches.
 */
export type BuildPlan = {
  name: string;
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
  meta: {
    title: 'RemoteGeeks: Build websites and apps with AI. You own the code.',
    description:
      'Describe a website, app or dashboard and RemoteGeeks builds it, puts it online and hands you the code. Domains, business email and hosting in the same place.',
  },
  hero: {
    title: 'Describe it.',
    titleAccent: 'We build it. You own it.',
    lead: 'Websites, apps, dashboards and mobile apps from a few sentences. Live in minutes, and the code is yours to keep.',
    placeholders: [
      'A booking site for my barber shop with online payments',
      'A dashboard that shows my sales by week',
      'A website for my bakery with a menu and opening hours',
      'An app where clients check the status of their orders',
      'A members area where my students see their lessons',
    ],
    button: 'Build it',
    hint: 'From $1.99. No card needed to see the plan.',
  },
  kinds: {
    title: 'What will you build?',
    lead: 'Pick a starting point. We ask what it is for and write a strong first prompt for you.',
    items: [
      { id: 'website', title: 'Websites', text: 'A site for your business that looks great on phones, with your menu, prices, gallery and reviews. Live on its own address in minutes.', cta: 'Build a website', img: 'crumb-bakery' },
      { id: 'app', title: 'Apps', text: 'Bookings, client portals, orders and CRMs, with a database and sign-in for your customers and your team.', cta: 'Build an app', img: 'fretboard-progress' },
      { id: 'dashboard', title: 'Dashboards', text: 'Sales, stock, money and projects as clear charts and totals, so you see how the business is doing at a glance.', cta: 'Build a dashboard', img: 'wick-and-wax-dashboard' },
      { id: 'mobile', title: 'Mobile apps', text: 'Real iPhone and Android apps you try on your own phone while you build, then publish under your own name.', cta: 'Build a mobile app', img: 'bean-club-app', phone: true },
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
      { title: 'iPhone and Android apps', text: 'Pro and up build real phone apps. Try them on your phone while you build and publish them under your own App Store and Google Play accounts.' },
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
    intro: {
      start: { label: 'Start with one website', price: '$1.99', period: '/mo', cta: 'Start for $1.99', features: ['1 website, 10 messages', 'Live on its own address', 'Works on phones', 'Checked before you see it'] },
      paid: { label: 'Paid plans from', price: '$20', period: '/mo', note: 'More messages, more features, more help.', cta: 'See all plans', hide: 'Hide plans', features: ['Unlimited projects', 'Database and user sign-in', 'Your own domain', 'Download your code'] },
    },
    items: [
      {
        name: 'Basic', icon: 'sparkle', price: '$1.99', period: '/ month', headline: ['10 messages', '1 website'],
        features: ['Live on name.remotegeeks.online', 'Works on phones', 'Checked before you see it'],
        missing: ['No database or sign-in', 'No code, no own domain'],
        small: ['"Built with RemoteGeeks" badge', 'Top-up: 15 messages for $4.99'], cta: 'Start for $1.99',
      },
      {
        name: 'Starter', icon: 'rocket', price: '$20', period: '/ month', headline: ['100 messages', 'Unlimited projects'],
        features: ['Database and user sign-in', 'Your own domain', 'Your code: download and GitHub', 'Installable on phones', 'No badge'],
        small: ['Live sites: 3', 'Top-up: 30 messages for $10'], cta: 'Choose Starter',
      },
      {
        name: 'Pro', icon: 'bolt', price: '$50', period: '/ month', headline: ['250 messages', 'Unlimited projects'], featured: true,
        features: ['Everything in Starter', 'iPhone and Android app', 'Opus mode for hard work', 'Priority builds'],
        small: ['Live sites: 10', 'Mobile apps: 1 · App Store builds: 10 a month', 'Opus message counts as 2'], cta: 'Choose Pro',
      },
      {
        name: 'Business', icon: 'briefcase', price: '$100', period: '/ month', headline: ['500 messages', 'Unlimited projects'],
        features: ['Everything in Pro', 'Team members', 'Priority human help'],
        small: ['Live sites: unlimited (fair use)', 'Mobile apps: 3 · App Store builds: 10 a month'], cta: 'Choose Business',
      },
      {
        name: 'Geeks', icon: 'users', price: '$299', period: '/ month', headline: ['600 messages', 'Real engineers, 5 hours a month'],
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
    { q: 'Can it build mobile apps?', a: 'Yes. Pro and up build real iPhone and Android apps. You try them on your phone while you build, and publish them under your own App Store and Google Play accounts. On the Geeks plan we publish them for you.' },
    { q: 'What if the AI gets stuck?', a: 'Ask it to try again, or hand it to our engineers. The Geeks plan includes 5 engineer hours a month; on other plans you can order help when you need it.' },
  ],
  cta: {
    title: 'What will you build first?',
    text: 'Start for $1.99. Keep the code.',
    primary: { label: 'Start building', href: '/#build' },
    secondary: { label: 'See pricing', href: '/#build-pricing' },
  },
};
