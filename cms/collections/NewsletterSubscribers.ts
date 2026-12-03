import type { CollectionConfig } from 'payload';
import { nobody, ownerOrAdmin, staff } from '../access';

/** People who asked for new guides by email (the form on /resources and on articles). Created by /api/newsletter. */
export const NewsletterSubscribers: CollectionConfig = {
  slug: 'newsletter-subscribers',
  labels: { singular: 'Newsletter subscriber', plural: 'Newsletter' },
  admin: {
    group: 'Inbox',
    useAsTitle: 'email',
    defaultColumns: ['email', 'source', 'status', 'createdAt'],
    description: 'Sign-ups for new guides by email. Nothing is sent automatically: use this list for the monthly email.',
  },
  access: { read: staff('support', 'admin', 'content'), create: nobody, update: staff('admin', 'content'), delete: ownerOrAdmin },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true, index: true },
    { name: 'source', type: 'text', admin: { description: 'The page they signed up on.' } },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'subscribed',
      options: [
        { label: 'Subscribed', value: 'subscribed' },
        { label: 'Unsubscribed', value: 'unsubscribed' },
      ],
      admin: { position: 'sidebar' },
    },
  ],
};
