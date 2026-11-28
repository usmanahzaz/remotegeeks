import crypto from 'crypto';
import type { Payload, PayloadRequest } from 'payload';
import { audit } from '../../cms/audit';
import { staffTicketHtml, ticketOpenedHtml, ticketReplyHtml } from '../../cms/emails';
import { notifyCustomer } from '../billing/notify';
import { TICKET_FILE_MAX, TICKET_FILE_TYPES } from '../../cms/collections/TicketFiles';
import type { Customer, Organisation, Ticket } from '@/cms/payload-types';

/** Ticket workflow shared by the portal (customers) and the admin (staff replies). */
export const ticketRef = () => `T-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
const base = () => process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000';
const MAX_FILES = 5;

/** Validate and store attachments; returns their ids. Throws a readable message if a file isn't allowed. */
export async function saveAttachments(payload: Payload, organisationId: number, files: File[]) {
  const real = files.filter((f) => f && f.size > 0);
  if (real.length > MAX_FILES) throw new Error(`Attach up to ${MAX_FILES} files.`);
  const ids: number[] = [];
  for (const f of real) {
    if (f.size > TICKET_FILE_MAX) throw new Error(`${f.name} is larger than 10 MB.`);
    if (!TICKET_FILE_TYPES.includes(f.type)) throw new Error(`${f.name}: attach images, PDFs, text or zip files.`);
    const doc = await payload.create({
      collection: 'ticket-files', overrideAccess: true, depth: 0,
      data: { organisation: organisationId },
      file: { data: Buffer.from(await f.arrayBuffer()), mimetype: f.type, name: f.name.replace(/[^\w.\- ]+/g, '_').slice(-120), size: f.size },
    });
    ids.push(doc.id);
  }
  return ids;
}

/** Owners/admins/support, or just the assignee when there is one. */
async function staffRecipients(payload: Payload, ticket: Ticket) {
  if (ticket.assignee) {
    const u = await payload.findByID({ collection: 'users', id: typeof ticket.assignee === 'object' ? ticket.assignee.id : ticket.assignee, depth: 0, overrideAccess: true }).catch(() => null);
    if (u?.email) return [u.email];
  }
  const { docs } = await payload.find({ collection: 'users', where: { role: { in: ['owner', 'admin', 'support'] } }, limit: 30, depth: 0, overrideAccess: true });
  return docs.map((u) => u.email).filter(Boolean);
}

async function emailStaff(payload: Payload, ticket: Ticket, orgName: string, body: string, isNew: boolean) {
  try {
    const to = await staffRecipients(payload, ticket);
    if (to.length) await payload.sendEmail({ to, subject: `[RemoteGeeks] ${isNew ? 'New ticket' : 'Reply'} ${ticket.reference}: ${ticket.subject}`, html: staffTicketHtml(ticket.reference, ticket.subject, orgName, body, isNew, `${base()}/admin/collections/tickets/${ticket.id}`) });
  } catch (err) {
    payload.logger.warn({ err }, 'staff ticket email not sent');
  }
}

export async function createTicket(payload: Payload, input: { org: Organisation; customer: Customer; subject: string; category: string; serviceId?: number; body: string; files: File[] }) {
  const attachments = await saveAttachments(payload, input.org.id, input.files);
  const now = new Date().toISOString();
  const ticket = await payload.create({
    collection: 'tickets', overrideAccess: true, depth: 0, context: { skipAudit: true },
    data: { reference: ticketRef(), subject: input.subject, organisation: input.org.id, customer: input.customer.id, service: input.serviceId, category: input.category as Ticket['category'], status: 'open', priority: 'normal', lastMessageAt: now, lastCustomerMessageAt: now },
  });
  await payload.create({ collection: 'ticket-messages', overrideAccess: true, depth: 0, data: { ticket: ticket.id, organisation: input.org.id, authorType: 'customer', authorName: input.customer.name, customer: input.customer.id, body: input.body, attachments } });
  await audit(payload, { action: 'tickets.opened', actorType: 'customer', actorId: String(input.customer.id), actorEmail: input.customer.email, entity: 'tickets', entityId: String(ticket.id), meta: { reference: ticket.reference } });
  await notifyCustomer(payload, input.org.id, `[${ticket.reference}] ${input.subject}`, ticketOpenedHtml(ticket.reference, input.subject));
  await emailStaff(payload, ticket, input.org.name, input.body, true);
  return ticket;
}

export async function addCustomerMessage(payload: Payload, ticket: Ticket, input: { org: Organisation; customer: Customer; body: string; files: File[] }) {
  const attachments = await saveAttachments(payload, input.org.id, input.files);
  const now = new Date().toISOString();
  await payload.create({ collection: 'ticket-messages', overrideAccess: true, depth: 0, data: { ticket: ticket.id, organisation: input.org.id, authorType: 'customer', authorName: input.customer.name, customer: input.customer.id, body: input.body, attachments } });
  // A customer reply (re)opens the ticket for staff
  const updated = await payload.update({ collection: 'tickets', id: ticket.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { status: 'open', lastMessageAt: now, lastCustomerMessageAt: now, closedAt: null } });
  await emailStaff(payload, updated, input.org.name, input.body, false);
  return updated;
}

/** Called by the ticket's afterChange hook when staff write a reply in the admin. */
export async function addStaffReply(payload: Payload, ticket: Ticket, user: { id: number; email?: string; name?: string | null }, body: string, internal: boolean, req?: PayloadRequest) {
  const name = user.name?.split(' ')[0] ? `${user.name.split(' ')[0]} at RemoteGeeks` : 'RemoteGeeks support';
  await payload.create({ collection: 'ticket-messages', overrideAccess: true, depth: 0, req, data: { ticket: ticket.id, organisation: ticket.organisation as number, authorType: 'staff', authorName: name, staffUser: user.id, body, internal } });
  if (!internal) await notifyCustomer(payload, ticket.organisation as number, `Re: [${ticket.reference}] ${ticket.subject}`, ticketReplyHtml(ticket.reference, ticket.subject, name, body));
}
