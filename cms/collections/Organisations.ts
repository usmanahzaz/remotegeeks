import type { Access, CollectionConfig } from 'payload';
import { anyStaff, isCustomerUser, ownerOrAdmin, staff } from '../access';
import { auditHooks } from '../audit';

/** Orgs the current customer is a member of (by role, optionally). */
export async function customerOrgIds(req: Parameters<Access>[0]['req'], roles?: string[]) {
  if (!isCustomerUser(req.user)) return [];
  const { docs } = await req.payload.find({
    collection: 'memberships',
    overrideAccess: true,
    depth: 0,
    limit: 100,
    where: { customer: { equals: req.user.id }, ...(roles ? { role: { in: roles } } : {}) },
  });
  return docs.map((m) => (typeof m.organisation === 'object' ? m.organisation.id : m.organisation));
}

/**
 * The account that owns services and pays the bills. A solo customer gets one automatically at sign-up;
 * agencies and teams can invite members (milestone 7).
 */
export const Organisations: CollectionConfig = {
  slug: 'organisations',
  admin: { useAsTitle: 'name', group: 'Customers', defaultColumns: ['name', 'billingEmail', 'createdAt'] },
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { id: { in: await customerOrgIds(req) } } : (anyStaff({ req }) as boolean)),
    update: async ({ req }) =>
      isCustomerUser(req.user) ? { id: { in: await customerOrgIds(req, ['owner', 'billing']) } } : (staff('support', 'billing')({ req }) as boolean),
    create: staff('support'),
    delete: ownerOrAdmin,
  },
  hooks: auditHooks('organisations'),
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'billingEmail', type: 'email' },
    {
      type: 'group',
      name: 'billingAddress',
      fields: [
        { name: 'line1', type: 'text' },
        { name: 'line2', type: 'text' },
        { type: 'row', fields: [{ name: 'city', type: 'text' }, { name: 'postalCode', type: 'text' }] },
        { name: 'country', type: 'text', admin: { description: 'Two-letter code, e.g. GB, US, PK' } },
      ],
    },
    { name: 'taxId', type: 'text', label: 'Tax / VAT ID' },
    {
      name: 'stripeCustomerId',
      type: 'text',
      index: true,
      access: { update: () => false }, // set by billing code only (milestone 1)
      admin: { position: 'sidebar', readOnly: true },
    },
    {
      name: 'supplier',
      type: 'group',
      label: 'ResellerClub',
      access: { read: ({ req }) => !isCustomerUser(req.user) },
      admin: { position: 'sidebar', description: 'Created automatically with the first order.' },
      fields: [
        { name: 'customerId', type: 'text', admin: { readOnly: true } },
        { name: 'contactId', type: 'text', label: 'Default contact ID', admin: { readOnly: true } },
      ],
    },
    { name: 'staffNotes', type: 'textarea', access: { read: ({ req }) => !isCustomerUser(req.user) }, admin: { position: 'sidebar' } },
    { name: 'members', type: 'join', collection: 'memberships', on: 'organisation' },
  ],
};
