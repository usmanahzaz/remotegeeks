import type { Access, CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, ownerOrAdmin, staff } from '../access';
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
    read: async ({ req }) => (isCustomerUser(req.user) ? { id: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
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
      // Staff and our own server code only: the order engine trusts these IDs
      access: { read: ({ req }) => !isCustomerUser(req.user), create: ({ req }) => !isCustomerUser(req.user), update: ({ req }) => !isCustomerUser(req.user) },
      admin: { position: 'sidebar', description: 'Created automatically with the first order.' },
      fields: [
        { name: 'customerId', type: 'text', admin: { readOnly: true } },
        { name: 'contactId', type: 'text', label: 'Default contact ID', admin: { readOnly: true } },
        // Which owner details that contact holds: a different set at checkout gets its own contact
        { name: 'contactKey', type: 'text', admin: { hidden: true } },
      ],
    },
    { name: 'staffNotes', type: 'textarea', access: { read: ({ req }) => !isCustomerUser(req.user), create: ({ req }) => !isCustomerUser(req.user), update: ({ req }) => !isCustomerUser(req.user) }, admin: { position: 'sidebar' } },
    { name: 'members', type: 'join', collection: 'memberships', on: 'organisation' },
    // Everything about this customer in one place (staff only)
    {
      type: 'tabs',
      admin: { condition: (_, __, { user }) => (user as { collection?: string } | null)?.collection === 'users' },
      tabs: [
        { label: 'Services', fields: [{ name: 'allServices', type: 'join', collection: 'services', on: 'organisation', defaultSort: '-createdAt', admin: { defaultColumns: ['label', 'product', 'status', 'currentPeriodEnd'] } }] },
        { label: 'Domains', fields: [{ name: 'allDomains', type: 'join', collection: 'domains', on: 'organisation', defaultSort: 'name', admin: { defaultColumns: ['name', 'status', 'expiresAt', 'autoRenew', 'dnsMode'] } }] },
        { label: 'Orders', fields: [{ name: 'allOrders', type: 'join', collection: 'orders', on: 'organisation', defaultSort: '-createdAt', admin: { defaultColumns: ['reference', 'status', 'total', 'paidAt'] } }] },
        { label: 'Tickets', fields: [{ name: 'allTickets', type: 'join', collection: 'tickets', on: 'organisation', defaultSort: '-lastMessageAt', admin: { defaultColumns: ['reference', 'subject', 'status', 'lastMessageAt'] } }] },
      ],
    },
  ],
};
