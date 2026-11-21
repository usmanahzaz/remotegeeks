import type { CollectionConfig } from 'payload';
import { anyStaff, isCustomerUser, nobody, ownerOrAdmin, staff } from '../access';
import { auditHooks } from '../audit';
import { resetPasswordHtml, verifyEmailHtml } from '../emails';

/**
 * Customer logins for the panel (/panel). Each customer belongs to one or more
 * organisations through `memberships`. Sign-up goes through lib/panel/actions.ts
 * (which also creates the organisation), so public REST creation is disabled.
 */
export const Customers: CollectionConfig = {
  slug: 'customers',
  admin: { useAsTitle: 'email', group: 'Customers', defaultColumns: ['email', 'name', '_verified', 'createdAt'] },
  auth: {
    verify: {
      generateEmailSubject: () => 'Confirm your RemoteGeeks email',
      generateEmailHTML: ({ token, user }) => verifyEmailHtml(token, (user as { name?: string }).name),
    },
    forgotPassword: {
      expiration: 60 * 60 * 1000,
      generateEmailSubject: () => 'Reset your RemoteGeeks password',
      generateEmailHTML: (args) => resetPasswordHtml(args?.token ?? ''),
    },
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    tokenExpiration: 7 * 24 * 60 * 60,
    cookies: { sameSite: 'Lax' },
  },
  access: {
    admin: () => false, // customers never enter /admin
    create: nobody,
    read: ({ req }) => (isCustomerUser(req.user) ? { id: { equals: req.user.id } } : (anyStaff({ req }) as boolean)),
    update: ({ req }) => (isCustomerUser(req.user) ? { id: { equals: req.user.id } } : (staff('support')({ req }) as boolean)),
    delete: ownerOrAdmin,
  },
  hooks: auditHooks('customers'), // logins are audited (with IP) in lib/panel/actions.ts
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'lastLoginAt', type: 'date', admin: { readOnly: true, position: 'sidebar' } },
    {
      name: 'memberships',
      type: 'join',
      collection: 'memberships',
      on: 'customer',
      admin: { description: 'Organisations this customer belongs to.' },
    },
  ],
};
