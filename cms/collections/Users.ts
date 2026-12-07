import type { CollectionConfig, Where } from 'payload';
import { STAFF_ROLES, isStaffUser, ownerOrAdmin, staffField, staffRole } from '../access';
import { auditHooks, auditLogin } from '../audit';

/**
 * Staff accounts (sign in at /admin). Customers live in the separate `customers` collection.
 * Roles: owner (everything) · admin · support · billing · content (CMS pages only).
 */
export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Staff member', plural: 'Staff' },
  admin: { useAsTitle: 'email', group: 'Admin', defaultColumns: ['email', 'name', 'role', 'updatedAt'] },
  auth: { maxLoginAttempts: 5, lockTime: 15 * 60 * 1000, tokenExpiration: 8 * 60 * 60 },
  access: {
    // Only staff can reach the admin panel at all
    admin: ({ req }) => isStaffUser(req.user),
    read: ({ req }) => (staffRole(req.user) === 'owner' || staffRole(req.user) === 'admin' ? true : isStaffUser(req.user) ? { id: { equals: req.user.id } } : false),
    // Creating the very first account is open (Payload's first-user screen); afterwards owner/admin only
    create: async (args) => {
      const { totalDocs } = await args.req.payload.count({ collection: 'users', overrideAccess: true });
      return totalDocs === 0 || (ownerOrAdmin(args) as boolean);
    },
    // Admins manage staff, but an owner's account (role, email, password, deletion) is changed only by an owner
    update: ({ req }): boolean | Where => {
      const role = staffRole(req.user);
      if (role === 'owner') return true;
      if (role === 'admin') return { or: [{ role: { not_equals: 'owner' } }, { id: { equals: req.user!.id } }] };
      return isStaffUser(req.user) ? { id: { equals: req.user.id } } : false;
    },
    delete: ({ req }): boolean | Where => {
      const role = staffRole(req.user);
      if (role === 'owner') return { id: { not_equals: req.user!.id } }; // an owner can't delete themselves (no lock-out)
      if (role === 'admin') return { role: { not_equals: 'owner' } };
      return false;
    },
  },
  hooks: {
    ...auditHooks('users'),
    afterLogin: [auditLogin('users')],
    beforeChange: [
      async ({ data, operation, req }) => {
        // The first staff account becomes the owner
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true });
          if (totalDocs === 0) data.role = 'owner';
        }
        return data;
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text' },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'support',
      options: STAFF_ROLES.map((r) => ({ label: r[0].toUpperCase() + r.slice(1), value: r })),
      // Only owners/admins can change roles (owners only can grant owner — enforced below)
      access: { update: staffField('admin') },
      // Only an owner grants the owner role (an unchanged role is always fine, so admins can edit other fields)
      validate: (value: unknown, { req, previousValue }: { req: { user?: unknown }; previousValue?: unknown }) =>
        value === 'owner' && value !== previousValue && staffRole(req.user as never) && staffRole(req.user as never) !== 'owner'
          ? 'Only an owner can grant the owner role.'
          : true,
      admin: { position: 'sidebar', description: 'Owner: everything. Admin: all but ownership. Support: customers & tickets. Billing: invoices & payments. Content: website pages.' },
    },
  ],
};
