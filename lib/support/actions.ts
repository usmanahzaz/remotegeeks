'use server';

import { revalidatePath } from 'next/cache';
import { hit, TOO_MANY } from '@/lib/rate-limit';
import { audit } from '@/cms/audit';
import { TICKET_CATEGORIES } from '@/cms/collections/Tickets';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { addCustomerMessage, createTicket } from './tickets';

export type TicketFormState = { error?: string; fieldErrors?: Record<string, string>; redirectTo?: string; ok?: string };

const files = (fd: FormData) => fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);

export async function openTicket(_: TicketFormState, fd: FormData): Promise<TicketFormState> {
  const { customer, organisation } = await requirePanel();
  const subject = String(fd.get('subject') ?? '').trim();
  const body = String(fd.get('body') ?? '').trim();
  const category = String(fd.get('category') ?? 'other');
  const serviceId = Number(fd.get('service')) || undefined;
  const errors: Record<string, string> = {};
  if (subject.length < 4) errors.subject = 'Give your request a short title';
  if (subject.length > 150) errors.subject = 'Keep the title under 150 characters';
  if (body.length < 10) errors.body = 'Tell us a little more so we can help';
  if (body.length > 20_000) errors.body = 'That message is too long — attach a file instead';
  if (!TICKET_CATEGORIES.some((c) => c.value === category)) errors.category = 'Choose a topic';
  if (Object.keys(errors).length) return { fieldErrors: errors };

  const payload = await getPayloadClient();
  if (serviceId) {
    const { totalDocs } = await payload.count({ collection: 'services', where: { id: { equals: serviceId }, organisation: { equals: organisation.id } }, overrideAccess: true });
    if (!totalDocs) return { fieldErrors: { service: 'Choose one of your services' } };
  }
  // A simple guard against floods: at most 10 new tickets an hour per account
  const { totalDocs: recent } = await payload.count({ collection: 'tickets', where: { organisation: { equals: organisation.id }, createdAt: { greater_than: new Date(Date.now() - 3_600_000).toISOString() } }, overrideAccess: true });
  if (recent >= 10) return { error: 'You’ve opened several tickets in the last hour. Add to an existing one, or try again shortly.' };

  try {
    const ticket = await createTicket(payload, { org: organisation, customer, subject, category, serviceId, body, files: files(fd) });
    revalidatePath('/panel/support');
    return { redirectTo: `/panel/support/${ticket.reference}?new=1` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'We couldn’t open the ticket. Please try again.' };
  }
}

async function ownTicket(ref: string) {
  const ctx = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'tickets', where: { reference: { equals: ref }, organisation: { equals: ctx.organisation.id } }, limit: 1, depth: 0, overrideAccess: true });
  return { ctx, payload, ticket: docs[0] ?? null };
}

export async function replyToTicket(_: TicketFormState, fd: FormData): Promise<TicketFormState> {
  const ref = String(fd.get('ref'));
  const body = String(fd.get('body') ?? '').trim();
  const { ctx, payload, ticket } = await ownTicket(ref);
  if (!ticket) return { error: 'Ticket not found.' };
  if (!hit('ticket', String(ctx.customer.id))) return { error: TOO_MANY };
  if (body.length < 2) return { fieldErrors: { body: 'Write a reply first' } };
  if (body.length > 20_000) return { fieldErrors: { body: 'That message is too long — attach a file instead' } };
  try {
    await addCustomerMessage(payload, ticket, { org: ctx.organisation, customer: ctx.customer, body, files: files(fd) });
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'We couldn’t send your reply. Please try again.' };
  }
  revalidatePath(`/panel/support/${ref}`);
  return { ok: ticket.status === 'closed' ? 'Sent — the ticket is open again.' : 'Sent. We’ll email you when we reply.' };
}

export async function setTicketClosed(ref: string, closed: boolean): Promise<{ error?: string }> {
  const { ctx, payload, ticket } = await ownTicket(ref);
  if (!ticket) return { error: 'Ticket not found.' };
  await payload.update({ collection: 'tickets', id: ticket.id, overrideAccess: true, depth: 0, context: { skipAudit: true }, data: { status: closed ? 'closed' : 'open', closedAt: closed ? new Date().toISOString() : null } });
  await payload.create({ collection: 'ticket-messages', overrideAccess: true, depth: 0, data: { ticket: ticket.id, organisation: ctx.organisation.id, authorType: 'system', authorName: ctx.customer.name, body: closed ? `${ctx.customer.name} closed this ticket.` : `${ctx.customer.name} reopened this ticket.` } });
  await audit(payload, { action: closed ? 'tickets.closed' : 'tickets.reopened', actorType: 'customer', actorId: String(ctx.customer.id), actorEmail: ctx.customer.email, entity: 'tickets', entityId: String(ticket.id) });
  revalidatePath(`/panel/support/${ref}`);
  revalidatePath('/panel/support');
  return {};
}
