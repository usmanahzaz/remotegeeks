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
    chips: [
      { label: 'Website', icon: 'globe', prompt: 'A website for my business with ' },
      { label: 'App', icon: 'layers', prompt: 'An app where my customers can ' },
      { label: 'Dashboard', icon: 'trend', prompt: 'A dashboard that shows ' },
      { label: 'Mobile app', icon: 'phone', prompt: 'An iPhone and Android app that ' },
      { label: 'Online store', icon: 'box', prompt: 'An online store that sells ' },
      { label: 'Booking', icon: 'calendar', prompt: 'A booking site where people can book ' },
    ] satisfies { label: string; icon: BuildIconName; prompt: string }[],
  },
  own: {
    eyebrow: 'You own your code',
    title: 'Built by AI. Owned by you.',
    lead: 'Other builders keep your app on their platform. We hand it over.',
    items: [
      { icon: 'code', title: 'Download the code', text: 'Plain React and Node code, no RemoteGeeks parts inside. Download it any time, or push it to your GitHub.' },
      { icon: 'database', title: 'Your data goes with it', text: 'Download your database whenever you like. Your customers and records are yours, not ours.' },
      { icon: 'migrate', title: 'Runs anywhere', text: 'One standard Dockerfile. Host it with us, on your own server, or anywhere else.' },
      { icon: 'users', title: 'Real engineers when you need them', text: 'Stuck, or need it checked before launch? Our engineers finish, fix and review it for you.' },
    ] satisfies { icon: BuildIconName; title: string; text: string }[],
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
    title: 'Start for $1.99. Grow when you need to.',
    lead: 'Every message builds or changes something. No surprise bills: you never pay more than your plan.',
    items: [
      {
        name: 'Basic', icon: 'sparkle', price: '$1.99', period: '/ month', headline: ['10 messages', '1 website'],
        features: ['Live on name.remotegeeks.online', 'Works on phones', 'Money back if the first build fails'],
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
    { q: 'What do I get for $1.99?', a: 'One website, built and changed with 10 messages, live on its own name.remotegeeks.online address. If the first build fails, you get your money back. Upgrade any time to add a database, sign-in, your own domain and the code.' },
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
