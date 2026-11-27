import type { CollectionConfig } from 'payload';
import { nobody, ownerOrAdmin, staff } from '../access';
import { INTERESTS } from '../../lib/early-access';

/**
 * People who asked for early access on the coming soon page. Created by /api/waitlist;
 * staff track each lead through the status field. Export: /api/waitlist/export (CSV).
 */
export const EarlyAccess: CollectionConfig = {
  slug: 'early-access',
  labels: { singular: 'Early access request', plural: 'Early access' },
  admin: {
    group: 'Inbox',
    useAsTitle: 'email',
    defaultColumns: ['name', 'email', 'company', 'interest', 'status', 'createdAt'],
    description: 'Sign-ups from the coming soon page. Download them all as CSV at /api/waitlist/export.',
  },
  access: { read: staff('support', 'admin', 'billing'), create: nobody, update: staff('support', 'admin', 'billing'), delete: ownerOrAdmin },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'email', type: 'email', required: true, unique: true, index: true },
    { name: 'company', type: 'text' },
    { name: 'interest', type: 'select', options: INTERESTS.map((i) => ({ label: i.label, value: i.value })) },
    { name: 'message', type: 'textarea' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'new',
      options: [
        { label: 'New', value: 'new' },
        { label: 'Contacted', value: 'contacted' },
        { label: 'In talks', value: 'talks' },
        { label: 'Contract signed', value: 'signed' },
        { label: 'Not interested', value: 'lost' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'notes', type: 'textarea', admin: { description: 'Internal notes. Never shown to the person.' } },
  ],
};
