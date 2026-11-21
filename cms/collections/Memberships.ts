import type { CollectionConfig } from 'payload';
import { anyStaff, isCustomerUser, ownerOrAdmin, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const TEAM_ROLES = [
  { label: 'Owner — everything, including billing and team', value: 'owner' },
  { label: 'Developer — services and deploys, no billing', value: 'developer' },
  { label: 'Billing — invoices and payment methods only', value: 'billing' },
  { label: 'Read only', value: 'readonly' },
] as const;

/** Links a customer to an organisation with a team role. */
export const Memberships: CollectionConfig = {
  slug: 'memberships',
  admin: { group: 'Customers', defaultColumns: ['customer', 'organisation', 'role', 'createdAt'] },
  access: {
    read: async ({ req }) =>
      isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (anyStaff({ req }) as boolean),
    create: staff('support'),
    update: staff('support'),
    delete: ownerOrAdmin,
  },
  hooks: auditHooks('memberships'),
  indexes: [{ fields: ['customer', 'organisation'], unique: true }],
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'customers', required: true, index: true },
    { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    { name: 'role', type: 'select', required: true, defaultValue: 'owner', options: TEAM_ROLES.map((r) => ({ ...r })) },
  ],
};
