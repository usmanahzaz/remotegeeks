import type { CollectionConfig } from 'payload';
import { nobody, ownerOrAdmin, staff } from '../access';

/** Messages sent through the website's contact form. Created by /api/contact; read-only in the admin. */
export const ContactSubmissions: CollectionConfig = {
  slug: 'contact-submissions',
  labels: { singular: 'Contact message', plural: 'Contact messages' },
  admin: { group: 'Inbox', useAsTitle: 'name', defaultColumns: ['name', 'email', 'topic', 'createdAt'] },
  access: { read: staff('support', 'admin'), create: nobody, update: nobody, delete: ownerOrAdmin },
  fields: [
    { name: 'topic', type: 'text' },
    { name: 'name', type: 'text' },
    { name: 'email', type: 'email' },
    { name: 'company', type: 'text' },
    { name: 'website', type: 'text' },
    { name: 'message', type: 'textarea' },
  ],
};
