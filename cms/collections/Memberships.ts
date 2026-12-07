import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, ownerOrAdmin, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const TEAM_ROLES = [
  { label: 'Account owner — this customer’s services, billing and team', value: 'owner' },
  { label: 'Developer — this customer’s services, no billing', value: 'developer' },
  { label: 'Billing — this customer’s invoices and payment methods', value: 'billing' },
  { label: 'Read only — can view this customer’s account', value: 'readonly' },
] as const;

/** Links a customer to an organisation with a team role. */
export const Memberships: CollectionConfig = {
  slug: 'memberships',
  admin: { group: 'Customers', defaultColumns: ['customer', 'organisation', 'role', 'createdAt'], description: 'Which customer accounts a person can use in the customer portal, and what they can do there. These roles never give access to this admin panel.' },
  access: {
    read: async ({ req }) =>
      isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean),
    create: staff('support'),
    update: staff('support'),
    delete: ownerOrAdmin,
  },
  hooks: auditHooks('memberships'),
  indexes: [{ fields: ['customer', 'organisation'], unique: true }],
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'customers', required: true, index: true },
    { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    { name: 'role', type: 'select', required: true, defaultValue: 'owner', options: TEAM_ROLES.map((r) => ({ ...r })), admin: { description: 'Applies only inside this customer account in the portal — not to the admin panel or other customers.' } },
  ],
};
