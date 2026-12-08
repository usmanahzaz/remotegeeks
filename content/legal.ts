/**
 * Legal pages: plain-English terms written for this business (domains, email, hosting resold from suppliers,
 * Stripe billing). Have a lawyer review them. Set `draft: false` to remove the "being finalised" banner.
 */
export const LEGAL_COMPANY = {
  name: 'Digital Otters FZE LLC, trading as Remote Geeks',
  address: 'SPC Free Zone, Sharjah, United Arab Emirates',
  email: 'support@remotegeeks.com',
  law: 'the United Arab Emirates, as applied in the Emirate of Sharjah',
};

/** `only: 'build'`: shown only where RemoteGeeks Build is open (see lib/build/flags.ts), so live doesn't describe it early. */
export type LegalSection = { heading: string; body: string[]; only?: 'build' };
type Doc = { title: string; summary: string; updated: string; draft: boolean; sections: LegalSection[] };
const c = LEGAL_COMPANY;

export const LEGAL: Record<string, Doc> = {
  terms: {
    title: 'Terms of Service',
    summary: 'The agreement between you and RemoteGeeks when you use our website, customer portal and services.',
    updated: '5 December 2026',
    draft: true,
    sections: [
      { heading: 'Who we are', body: [`RemoteGeeks is operated by ${c.name}, ${c.address} (“RemoteGeeks”, “we”, “us”). By creating an account or buying a service you agree to these terms on behalf of yourself and, if applicable, the organisation you represent.`] },
      { heading: 'Your account', body: ['You must give accurate information and keep it up to date, keep your password safe, and tell us promptly about any unauthorised use. You are responsible for what happens under your account, including actions by team members you invite.', 'You must be at least 18, or the age of majority where you live, to open an account.'] },
      { heading: 'Our services', body: ['We provide domain registration and management, business email and related services. Some services are supplied through trusted partners (for example domain registries and registrars, and email providers). Their own terms may also apply — for domains, see our Domain Registration Agreement.', 'We work to keep services available and secure, but no online service is free of interruptions. Planned maintenance is announced where practical.'] },
      { heading: 'Payments, renewals and cancellation', body: ['Prices are shown in US dollars before tax unless stated otherwise. You authorise us (through our payment processor, Stripe) to charge your payment method for orders and renewals.', 'Domains renew yearly and email plans renew monthly or yearly, automatically, until you turn off auto-renew or cancel. We remind you before domain renewals. If a renewal payment fails, we will retry and contact you; services may be suspended or expire if payment is not made.', 'You can cancel an email plan at any time; it stays active until the end of the paid period. See our Refund Policy for refunds.'] },
      {
        heading: 'RemoteGeeks Build (AI website and app builder)', only: 'build',
        body: [
          'RemoteGeeks Build creates and changes websites and apps from your written requests, using artificial intelligence. Results are generated automatically and can contain mistakes. Check your project before you publish it: you are responsible for its content, for what it does, and for meeting the laws that apply to it (for example privacy notices, consumer rules and claims about your business).',
          'You own what you build. As between you and us, the websites, apps, code, text and designs created for your projects, and anything you add to them (together, “your project”), belong to you. To the extent we have any rights in your project, we transfer them to you as it is created, at no extra cost. You may use, change, sell and host your project anywhere, during and after your subscription. This does not cover: open-source software your project uses (such as React, Vite and Tailwind CSS), which stays under its own licence; our names, logos and the “Built with RemoteGeeks” badge; and general ideas, layouts and common code, which the AI may also produce for others.',
          'Downloading the code is included on the Starter plan and above. On Basic your project is still yours, but downloading it needs an upgrade.',
          'You give us permission to store, process, build, preview and host your project only as needed to provide the service. We do not use your projects or messages to train AI models. Our AI provider processes your messages and project files to produce each result and, under its commercial terms, does not use them to train its models.',
        ],
      },
      {
        heading: 'Build plans, messages and fair use', only: 'build',
        body: [
          'Each Build plan includes a number of messages a month. A message that builds or changes something uses one; a change that fails, or that we throw away because it doesn’t work, uses none. Unused plan messages expire at the end of each billing month. Top-up messages are kept from month to month while you have a plan, and are used after your plan’s messages; they end when your plan ends.',
          'Plans include fair use of the AI behind the builder. If an account uses an unusually large amount in a billing month, building may pause until the next billing month; you can top up or upgrade to continue sooner. We may also pause building briefly for everyone to protect the service.',
          'Sites you put live are hosted by us on a remotegeeks.online address (or your own domain on plans that include it). If your plan ends or isn’t paid, your live sites may be taken offline after we notify you; on plans that include it, download your code first.',
          'You may not use Build to make phishing or look-alike sign-in pages, malware or crypto miners, scams, or anything illegal or harmful. We check requests and projects automatically and may refuse a request, or take a site offline, if it breaks these rules.',
        ],
      },
      { heading: 'Acceptable use', body: ['You may not use our services for anything illegal, to send spam or unsolicited bulk email, for phishing or malware, to infringe others’ rights, or to disrupt our systems or other customers. We may suspend services that put our network, partners or other customers at risk, and will tell you why where we can.'] },
      { heading: 'Your content and data', body: ['You keep ownership of your content, including email. You give us permission to store and process it only as needed to provide the services. Our Privacy Policy explains how we handle personal data.'] },
      { heading: 'Liability', body: [`To the extent the law allows, our total liability for any claim relating to the services is limited to the amount you paid us for the affected service in the 12 months before the claim, and we are not liable for indirect or consequential losses such as lost profits or data. Nothing in these terms limits liability that cannot be limited by law.`] },
      { heading: 'Changes and ending this agreement', body: ['We may update these terms; for material changes we will notify you in advance by email or in the portal. You can close your account at any time. We may end this agreement if you seriously or repeatedly break it.'] },
      { heading: 'Law and contact', body: [`These terms are governed by the law of ${c.law}. Questions? Email ${c.email}.`] },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    summary: 'What personal data we collect, why, who we share it with, and your rights.',
    updated: '8 December 2026',
    draft: true,
    sections: [
      { heading: 'Who is responsible', body: [`${c.name} (${c.address}) is the controller of personal data processed through RemoteGeeks. Contact: ${c.email}.`] },
      { heading: 'What we collect', body: ['Account details: name, email address, company, password (stored only as a secure hash).', 'Billing details: billing address and tax ID. Card details are handled by Stripe and never stored by us.', 'Domain registrant details: name, address, email and phone, which domain registries require.', 'Service and support data: your services, orders, support conversations and attachments, and records of important account activity for security.', 'Technical data: IP address, browser type and basic logs, used for security and to keep the service running.'] },
      { heading: 'Why we use it', body: ['To provide and bill for the services you order (contract); to keep accounts and systems secure and prevent abuse (legitimate interests); to meet legal obligations such as tax and domain registry rules (legal obligation); to send service emails such as receipts, renewal reminders and support replies; and to measure how well our advertising works (with your consent where the law requires it, otherwise legitimate interests, and you can always say no — see Cookies). We do not sell your personal data, and we only send marketing if you have agreed to it.'] },
      { heading: 'Who we share it with', body: ['Suppliers who help us deliver the services, only as needed: our domain and email supplier (ResellerClub and the relevant registries, and Titan for email), Stripe for payments, our hosting provider, and our email delivery provider. If you allow advertising cookies, our advertising partners (Google, Meta, LinkedIn and X) receive information about your visit and whether you signed up or bought something, so we can measure and improve our ads. Domain registrant details may be published in WHOIS where required, unless WHOIS privacy is available and switched on. We may disclose data when the law requires it.'] },
      { heading: 'RemoteGeeks Build', only: 'build', body: ['When you use RemoteGeeks Build, your messages and project files are sent to our AI provider, Anthropic, to produce each result. Anthropic processes them on our behalf and, under its commercial terms, does not use them to train its models. We keep your projects, their versions and your messages for as long as your account is open, so you can see and undo changes.'] },
      { heading: 'International transfers', body: ['Our suppliers may process data outside your country. Where required, we rely on appropriate safeguards such as standard contractual clauses.'] },
      { heading: 'How long we keep it', body: ['Account and service data for as long as your account is open, then for as long as the law requires for tax, accounting and dispute purposes. Security logs and support conversations only for as long as they are needed for those purposes, after which they are deleted or anonymised.'] },
      { heading: 'Your rights', body: [`Depending on where you live, you can ask to access, correct, delete or export your data, or object to or restrict some processing. Email ${c.email}. You can also complain to your local data protection authority.`] },
      { heading: 'Cookies', body: ['Essential cookies sign you in, keep your account secure and remember your choices (for example your domain cart). They are always on.', 'Advertising and analytics cookies, from Google (Ads and Analytics), Meta, LinkedIn and X, help us see which ads bring visitors and whether those visitors sign up or buy. In the EU, EEA, UK and Switzerland they are only used after you click Accept. Elsewhere they are on unless you turn them off, and we treat a Global Privacy Control signal from your browser as a no. You can change your choice at any time with Cookie settings at the bottom of every page of our website; turning them off can be seen as opting out of the “sharing” of personal information for advertising under some US state laws.'] },
      { heading: 'Security', body: ['We use encryption in transit, encrypt sensitive credentials at rest, restrict staff access by role and keep an audit log of important actions.'] },
    ],
  },
  refunds: {
    title: 'Refund Policy',
    summary: 'When and how we refund payments.',
    updated: '5 December 2026',
    draft: true,
    sections: [
      { heading: 'Domains', body: ['Domain registrations, renewals and transfers are paid to the registry when they are processed, so they are generally non-refundable once completed. If we cannot complete a registration or transfer you paid for, we refund it in full.'] },
      { heading: 'Premium Email', body: ['New email plans can be refunded in full within 14 days of purchase if you are not happy. After that, you can cancel at any time and the plan runs until the end of the paid period; we do not refund partial periods. Reducing the number of mailboxes credits unused time to your next invoice.'] },
      { heading: 'RemoteGeeks Build', only: 'build', body: ['You can cancel a Build plan at any time; it runs until the end of the month you paid for. We don’t refund part months, used messages or unused top-up messages. A change that fails, or that we throw away because it doesn’t work, doesn’t use a message, so there is nothing to refund for it.'] },
      { heading: 'Mistakes and outages', body: ['If we charged you by mistake, or a significant outage caused by us affected your service, contact us and we will put it right — by refund or credit.'] },
      { heading: 'How refunds work', body: [`Refunds go back to the original payment method and usually appear within 5–10 business days. To ask for a refund, open a support ticket or email ${c.email}.`] },
    ],
  },
  'domain-registration': {
    title: 'Domain Registration Agreement',
    summary: 'Extra terms that apply when you register, renew or transfer a domain through us.',
    updated: '5 December 2026',
    draft: true,
    sections: [
      { heading: 'Registration through our partner', body: ['Domains are registered through our accredited registrar partner (ResellerClub / PDR Ltd.) and the relevant registry. By registering a domain you also agree to the registrar’s and registry’s policies, including ICANN’s Registrants’ Benefits and Responsibilities and the Uniform Domain-Name Dispute-Resolution Policy (UDRP) where it applies.'] },
      { heading: 'Accurate contact details', body: ['You must give accurate and current registrant contact details and keep them up to date. The registry may email you to verify them; if you do not respond, the domain can be suspended. Providing false details can lead to the domain being cancelled.'] },
      { heading: 'Renewal and expiry', body: ['A domain is registered for the period you paid for. With auto-renew on, we try to renew it about 30 days before expiry using your saved card. If it is not renewed, it may stop working at expiry, enter a grace or redemption period where restoring it can cost more, and can then be released for anyone to register.'] },
      { heading: 'Transfers', body: ['To transfer a domain away, unlock it and request the transfer code in the portal. Transfers may be blocked for 60 days after registration or a change of registrant, as registry rules require. Transfers in usually add one year to the expiry date.'] },
      { heading: 'Disputes and your responsibility', body: ['You are responsible for making sure your domain name does not infringe anyone’s rights. Disputes over a domain name are handled under the applicable dispute policy, and we follow the outcome.'] },
      { heading: 'WHOIS privacy', body: ['Where available, WHOIS privacy hides your contact details from public lookups. Registries and authorities may still access them, and some extensions do not allow privacy.'] },
    ],
  },
};
