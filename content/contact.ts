import type { IconName } from '@/components/Icon';
import type { ContactField, ContactErrorCode } from '@/lib/contact';

export type ContactTopic = { value: string; label: string };
export type ContactChannel = { icon: IconName; title: string; text: string; href: string };
export type ContactInput = {
  name: Exclude<ContactField, 'topic'>;
  label: string;
  optional?: boolean;
  type?: 'text' | 'email';
  autoComplete?: string;
  placeholder: string;
  multiline?: boolean;
};

/** Contact page content. [sales email] / [COMPANY ADDRESS] etc. are design placeholders, to be filled in the CMS. */
export const contact = {
  hero: {
    eyebrow: 'Contact',
    title: 'Talk to our team.',
    lead: 'Questions about plans, migrations or a tricky deploy? Send a message and the right team will get back to you.',
  },

  form: {
    topicLabel: 'What can we help with?',
    topicAria: 'Topic',
    topics: [
      { value: 'launchpad', label: 'Launchpad' },
      { value: 'domains', label: 'Domains & Email' },
      { value: 'cloud', label: 'Cloud Hosting' },
      { value: 'sales', label: 'Sales' },
      { value: 'support', label: 'Support' },
      { value: 'billing', label: 'Billing' },
    ] as ContactTopic[],
    defaultTopic: 'launchpad',
    optionalLabel: '(optional)',
    fields: [
      { name: 'name', label: 'Full name', autoComplete: 'name', placeholder: 'Jane Cooper' },
      { name: 'email', label: 'Work email', type: 'email', autoComplete: 'email', placeholder: 'jane@company.com' },
      { name: 'company', label: 'Company', optional: true, autoComplete: 'organization', placeholder: 'Kitefield Inc.' },
      { name: 'website', label: 'Website or repository', optional: true, placeholder: 'kitefield.com or github.com/kitefield/app' },
    ] as ContactInput[],
    message: { name: 'message', label: 'Message', placeholder: 'Tell us a little about your project…', multiline: true } as ContactInput,
    consent: { before: 'By sending this you agree to our ', link: { label: 'privacy policy', href: '/legal/privacy' }, after: '.' },
    submit: 'Send message',
    pending: 'Sending…',
    errors: {
      name: { required: 'Please enter your name.' },
      email: { required: 'Please enter your email.', invalid: 'Please enter a valid email address.' },
      message: { required: 'Please tell us a little about your project.' },
      generic: 'Something went wrong sending your message. Please try again.',
    } as Partial<Record<ContactField, Partial<Record<ContactErrorCode, string>>>> & { generic: string },
    success: {
      title: 'Message sent.',
      /** `{topic}` is replaced with the chosen topic's label. */
      text: 'Thanks for reaching out. Our {topic} team will reply to your inbox soon.',
      again: 'Send another message',
    },
  },

  image: { src: '/images/contact.jpg', alt: 'A beige rotary telephone and a cream envelope on a soft peach background' },

  channels: [
    { icon: 'briefcase', title: 'Sales', text: 'Plans, pricing and larger setups', href: '/contact?topic=sales' },
    { icon: 'headset', title: 'Technical support', text: 'Open a ticket from your dashboard', href: '/panel/support' },
    { icon: 'file', title: 'Billing', text: 'Invoices, payments and receipts', href: '/panel/billing' },
    { icon: 'search', title: 'Documentation', text: 'Answers to common questions', href: '/docs' },
  ] as ContactChannel[],

  office: { icon: 'pin' as IconName, title: 'Office', text: '[COMPANY ADDRESS]' },
};
