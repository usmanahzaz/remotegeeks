/**
 * Coming soon page (/coming-soon). Tick "Enabled" in the CMS to send every visitor here;
 * signed-in staff still see the full site. Sign-ups land in Inbox → Early access.
 * FORCE_COMING_SOON=true on the server keeps it on whatever the CMS says.
 */
export const comingSoon = {
  enabled: false,
  eyebrow: 'Launching soon',
  title: 'Hosting for websites and apps,',
  titleAccent: 'almost here.',
  lead: 'RemoteGeeks brings cPanel web hosting and cloud infrastructure together in one account, with real engineers behind it. We are now signing our first customers on founding contracts.',
  perks: [
    'Founding-customer pricing, locked in while you stay with us',
    'Free migration of your websites and apps, done by our team',
    'A direct line to the engineers building the platform',
  ],
  image: { src: '/images/cloud-blocks.jpg', alt: 'Rounded cream blocks connected by terracotta cables' },
  form: {
    title: 'Request early access',
    text: 'Tell us what you need and we will get back to you within one working day.',
    nameLabel: 'Your name',
    emailLabel: 'Work email',
    companyLabel: 'Company',
    interestLabel: 'What are you looking for?',
    messageLabel: 'Anything we should know?',
    messagePlaceholder: 'Number of sites, current host, timeline…',
    button: 'Request early access',
    pending: 'Sending…',
    privacy: 'We only use your details to contact you about RemoteGeeks. No spam.',
    successTitle: 'Thanks, you’re on the list.',
    successText: 'We’ll be in touch soon about founding contracts.',
    error: 'Something went wrong. Please try again in a moment.',
  },
  footerNote: 'Web hosting and cloud infrastructure, built by engineers.',
};
