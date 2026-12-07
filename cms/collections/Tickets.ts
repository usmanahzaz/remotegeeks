import type { CollectionConfig } from 'payload';
import { anyStaff, customerStaff, isCustomerUser, nobody, staff } from '../access';
import { auditHooks } from '../audit';
import { customerOrgIds } from './Organisations';

export const TICKET_CATEGORIES = [
  { label: 'Domains', value: 'domains' },
  { label: 'Premium Email', value: 'email' },
  { label: 'Billing & payments', value: 'billing' },
  { label: 'My account', value: 'account' },
  { label: 'Something else', value: 'other' },
] as const;

export const TICKET_STATUSES = [
  { label: 'Open — needs our reply', value: 'open' },
  { label: 'Waiting for customer', value: 'waiting_customer' },
  { label: 'On hold', value: 'on_hold' },
  { label: 'Closed', value: 'closed' },
] as const;

/**
 * Support tickets. Staff work them in the admin: write in "Reply" (or tick "Internal note") and save —
 * the reply is added to the conversation and the customer is emailed.
 */
export const Tickets: CollectionConfig = {
  slug: 'tickets',
  admin: {
    group: 'Support',
    useAsTitle: 'subject',
    defaultColumns: ['reference', 'subject', 'organisation', 'status', 'priority', 'assignee', 'lastMessageAt'],
    listSearchableFields: ['reference', 'subject'],
    description: 'Newest activity first. Filter by status “Open” to see what needs a reply.',
  },
  defaultSort: '-lastMessageAt',
  access: {
    read: async ({ req }) => (isCustomerUser(req.user) ? { organisation: { in: await customerOrgIds(req) } } : (customerStaff({ req }) as boolean)),
    create: nobody, // customers open tickets through the portal (server side)
    update: staff('support', 'admin', 'billing'),
    delete: staff('admin'),
  },
  hooks: {
    ...auditHooks('tickets'),
    beforeChange: [
      async ({ data, req, originalDoc }) => {
        // Pull a staff reply out of the form; afterChange turns it into a message
        const reply = typeof data.reply === 'string' ? data.reply.trim() : '';
        if (reply && req.user?.collection === 'users') {
          req.context.staffReply = { body: reply, internal: !!data.replyInternal };
          if (!data.replyInternal) {
            data.lastMessageAt = new Date().toISOString();
            // Replying hands the ticket to the customer unless staff chose another status
            // (only from "open": a reply on a ticket staff keep closed or on hold stays that way)
            if ((!data.status || data.status === originalDoc?.status) && (originalDoc?.status ?? 'open') === 'open') data.status = 'waiting_customer';
          }
          if (!data.assignee && !originalDoc?.assignee) data.assignee = req.user.id;
        }
        data.reply = null;
        data.replyInternal = false;
        if (data.status === 'closed' && originalDoc?.status !== 'closed') data.closedAt = new Date().toISOString();
        if (data.status && data.status !== 'closed') data.closedAt = null;
        return data;
      },
    ],
    afterChange: [
      ...auditHooks('tickets').afterChange,
      async ({ doc, req }) => {
        const r = req.context.staffReply as { body: string; internal: boolean } | undefined;
        if (!r) return doc;
        req.context.staffReply = undefined;
        const { addStaffReply } = await import('@/lib/support/tickets');
        await addStaffReply(req.payload, doc, req.user as { id: number; email?: string; name?: string | null }, r.body, r.internal, req);
        return doc;
      },
    ],
  },
  fields: [
    { type: 'row', fields: [
      { name: 'reference', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true, width: '30%' } },
      { name: 'subject', type: 'text', required: true },
    ] },
    { type: 'row', fields: [
      { name: 'organisation', type: 'relationship', relationTo: 'organisations', required: true, index: true },
      { name: 'customer', type: 'relationship', relationTo: 'customers', admin: { description: 'Who opened it' } },
      { name: 'service', type: 'relationship', relationTo: 'services', admin: { description: 'The service it’s about, if any' } },
    ] },
    { type: 'row', fields: [
      { name: 'status', type: 'select', required: true, defaultValue: 'open', index: true, options: TICKET_STATUSES.map((s) => ({ ...s })) },
      { name: 'category', type: 'select', required: true, defaultValue: 'other', options: TICKET_CATEGORIES.map((c) => ({ ...c })) },
      { name: 'priority', type: 'select', defaultValue: 'normal', options: [{ label: 'Normal', value: 'normal' }, { label: 'High', value: 'high' }, { label: 'Urgent', value: 'urgent' }] },
      { name: 'assignee', type: 'relationship', relationTo: 'users', index: true },
    ] },
    {
      type: 'collapsible',
      label: 'Reply',
      admin: { initCollapsed: false },
      fields: [
        { name: 'reply', type: 'textarea', label: 'Reply to the customer', admin: { rows: 6, description: 'Saved as a new message and emailed to the customer. Leave empty to only change status or assignee.' } },
        { name: 'replyInternal', type: 'checkbox', label: 'Internal note (only staff can see it, no email)' },
      ],
    },
    { name: 'messages', type: 'join', collection: 'ticket-messages', on: 'ticket', defaultSort: 'createdAt', admin: { defaultColumns: ['authorName', 'body', 'internal', 'createdAt'] } },
    {
      type: 'collapsible',
      label: 'Timeline',
      admin: { position: 'sidebar' },
      fields: [
        { name: 'lastMessageAt', type: 'date', index: true, admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'lastCustomerMessageAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        { name: 'closedAt', type: 'date', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
      ],
    },
  ],
};
