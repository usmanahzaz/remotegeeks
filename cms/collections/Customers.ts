import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, ownerOrAdmin, staff, staffField } from '../access';
import { TwoFactorRequired } from '../../lib/auth/two-factor-error';
import { auditHooks } from '../audit';
import { resetPasswordHtml, verifyEmailHtml } from '../emails';

/**
 * Customer logins for the panel (/panel). Each customer belongs to one or more
 * organisations through `memberships`. Sign-up goes through lib/panel/actions.ts
 * (which also creates the organisation), so public REST creation is disabled.
 */
export const Customers: CollectionConfig = {
  slug: 'customers',
  // No GraphQL for customer accounts: sign-in and account changes only go through the portal (see middleware.ts)
  graphQL: false,
  admin: { useAsTitle: 'email', group: 'Customers', defaultColumns: ['email', 'name', '_verified', 'createdAt'] },
  auth: {
    verify: {
      generateEmailSubject: () => 'Confirm your RemoteGeeks email',
      // Sign-up passes where the customer was (address + destination) through the request context (lib/panel/actions.ts)
      generateEmailHTML: ({ req, token, user }) => {
        const c = (req?.context ?? {}) as { signupOrigin?: unknown; signupNext?: unknown };
        return verifyEmailHtml(token, (user as { name?: string }).name, { origin: typeof c.signupOrigin === 'string' ? c.signupOrigin : undefined, next: typeof c.signupNext === 'string' ? c.signupNext : undefined });
      },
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
    read: ({ req }) => (isCustomerUser(req.user) ? { id: { equals: req.user.id } } : (customerStaff({ req }) as boolean)),
    update: ({ req }) => (isCustomerUser(req.user) ? { id: { equals: req.user.id } } : (staff('support')({ req }) as boolean)),
    delete: ownerOrAdmin,
  },
  hooks: {
    ...auditHooks('customers'), // logins are audited (with IP) in lib/panel/actions.ts
    // Two-step sign-in: the password alone gets no token (see lib/auth/two-factor-error.ts)
    beforeLogin: [
      ({ user, context }) => {
        const method = (user as { twoFactorMethod?: string | null }).twoFactorMethod;
        if (method && method !== 'off' && !context?.twoFactorDone) throw new TwoFactorRequired();
        return user;
      },
    ],
    // Runs before Payload processes the password (beforeChange is too late for that)
    beforeOperation: [
      ({ args, operation, req, context }) => {
        if (operation === 'update' && req.user?.collection === 'customers' && args.data) {
          if (args.data.password && !context?.passwordChange) delete args.data.password;
        }
        return args;
      },
    ],
    // Email changes aren't supported for customers (no re-verification flow yet): keep the current one
    beforeValidate: [
      ({ data, req, operation, originalDoc }) => {
        if (operation === 'update' && req.user?.collection === 'customers' && data && originalDoc?.email) data.email = originalDoc.email;
        return data;
      },
    ],
    // Staff turning two-step sign-in off (a customer who lost their phone and codes) also clears the stored secrets
    beforeChange: [
      // Customers editing their own record (REST) may change their name only: never verification or bookkeeping fields
      ({ data, req, operation }) => {
        if (operation === 'update' && req.user?.collection === 'customers' && data) for (const k of ['_verified', '_verificationToken', 'lastLoginAt', 'createdAt', 'loginAttempts', 'lockUntil']) delete (data as Record<string, unknown>)[k];
        return data;
      },
      ({ data, originalDoc, operation }) => {
        if (operation === 'update' && data?.twoFactorMethod === 'off' && originalDoc?.twoFactorMethod && originalDoc.twoFactorMethod !== 'off') data.twoFactor = null;
        return data;
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'lastLoginAt', type: 'date', admin: { readOnly: true, position: 'sidebar' } },
    {
      // Customers change this only through the portal's Security settings (which ask for a code); staff can only turn it off
      name: 'twoFactorMethod',
      label: 'Two-step sign-in',
      type: 'select',
      defaultValue: 'off',
      options: [{ label: 'Off', value: 'off' }, { label: 'Authenticator app', value: 'app' }, { label: 'Email codes', value: 'email' }],
      access: { create: () => false, update: staffField('support', 'admin') },
      // The portal writes it directly (payload.db) after checking a code; through the API it can only be turned off
      validate: (value: unknown, { previousValue }: { previousValue?: unknown }) =>
        value === previousValue || value === 'off' || 'Staff can only turn two-step sign-in off. Customers turn it on in Security settings.',
      admin: { position: 'sidebar', description: 'To help a customer who lost their phone and recovery codes: confirm who they are, then set this to Off.' },
    },
    {
      // Encrypted app secret, hashed email/recovery codes, wrong-code counter (lib/auth/two-factor.ts). Never sent out.
      name: 'twoFactor',
      type: 'json',
      hidden: true,
      access: { read: () => false, create: () => false, update: () => false },
    },
    {
      name: 'memberships',
      type: 'join',
      collection: 'memberships',
      on: 'customer',
      admin: { description: 'Organisations this customer belongs to.' },
    },
  ],
};
