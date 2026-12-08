import type { CollectionConfig } from 'payload';
import { customerStaff, nobody, staff } from '../access';
import { auditHooks } from '../audit';

/**
 * Google, GitHub and LinkedIn accounts customers sign in with (lib/auth/social.ts): the provider and the provider's own
 * account id. Written only by the portal (sign-in, Settings → Sign-in methods); shown on the customer to staff, never to
 * customers through the API. One provider account belongs to one customer (unique index). Staff can remove one.
 *
 * Its own collection rather than an array on the customer: writing a customer's sessions (every sign-in does) replaces
 * the customer's array rows, which would drop these.
 */
export const SocialLogins: CollectionConfig = {
  slug: 'social-logins',
  labels: { singular: 'Social sign-in', plural: 'Social sign-ins' },
  admin: { group: 'Customers', useAsTitle: 'provider', defaultColumns: ['provider', 'customer', 'email', 'linkedAt'] },
  access: {
    read: customerStaff,
    create: nobody,
    update: nobody,
    delete: staff('support', 'admin'),
  },
  hooks: auditHooks('social-logins'),
  indexes: [{ fields: ['provider', 'subject'], unique: true }],
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'customers', required: true, index: true }, // deleted with the customer (migration: ON DELETE cascade)
    { name: 'provider', type: 'select', required: true, options: [{ label: 'Google', value: 'google' }, { label: 'GitHub', value: 'github' }, { label: 'LinkedIn', value: 'linkedin' }] },
    { name: 'subject', label: 'Account ID at the provider', type: 'text', required: true, index: true, admin: { readOnly: true } },
    { name: 'email', label: 'Email at the provider', type: 'text', admin: { readOnly: true } },
    { name: 'linkedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
  ],
};
