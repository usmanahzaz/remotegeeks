import type { CollectionConfig, Where } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff } from '../access';
import { customerOrgIds } from './Organisations';

/** One message in a ticket. Internal notes are never visible to customers. */
export const TicketMessages: CollectionConfig = {
  slug: 'ticket-messages',
  labels: { singular: 'Ticket message', plural: 'Ticket messages' },
  admin: { group: 'Support', useAsTitle: 'authorName', defaultColumns: ['ticket', 'authorName', 'internal', 'createdAt'], hidden: ({ user }) => (user as { role?: string } | null)?.role === 'content' },
  defaultSort: 'createdAt',
  access: {
    read: async ({ req }) =>
      isCustomerUser(req.user) ? ({ and: [{ organisation: { in: await customerOrgIds(req) } }, { internal: { not_equals: true } }] } as Where) : (customerStaff({ req }) as boolean),
    create: nobody, // written by the portal and the ticket reply hook
    update: nobody,
    delete: staff('admin'),
  },
  fields: [
    { type: 'row', fields: [
      { name: 'ticket', type: 'relationship', relationTo: 'tickets', required: true, index: true },
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
    ] },
    { type: 'row', fields: [
      { name: 'authorType', type: 'select', required: true, options: [{ label: 'Customer', value: 'customer' }, { label: 'Staff', value: 'staff' }, { label: 'System', value: 'system' }] },
      { name: 'authorName', type: 'text' },
      { name: 'customer', type: 'relationship', relationTo: 'customers' },
      { name: 'staffUser', type: 'relationship', relationTo: 'users' },
    ] },
    { name: 'body', type: 'textarea', required: true },
    { name: 'attachments', type: 'relationship', relationTo: 'ticket-files', hasMany: true },
    { name: 'internal', type: 'checkbox', label: 'Internal note', index: true },
  ],
};
