import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { AutoRefresh } from '@/components/panel/AutoRefresh';
import { Notice } from '@/components/panel/forms';
import { StatusPill } from '@/components/panel/StatusPill';
import { PageHead, PRODUCT_LABEL } from '@/components/panel/ui';
import { CloseTicket, ReplyForm } from '@/components/support/forms';
import { TICKET_CATEGORIES } from '@/cms/collections/Tickets';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import type { TicketFile } from '@/cms/payload-types';
import t from '@/components/support/support.module.css';
import s from '@/components/panel/panel.module.css';

export async function generateMetadata({ params }: { params: Promise<{ ref: string }> }) {
  return { title: (await params).ref };
}

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Relative link, so it works on portal.<domain> and the main site alike (access is checked on download). */
const fileUrl = (f: TicketFile) => `/api/ticket-files/file/${encodeURIComponent(f.filename ?? '')}`;
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

export default async function TicketPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ new?: string }> }) {
  const { ref } = await params;
  const { new: isNew } = await searchParams;
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'tickets', where: { reference: { equals: ref }, organisation: { equals: organisation.id } }, limit: 1, depth: 1, overrideAccess: true });
  const ticket = docs[0];
  if (!ticket) notFound();
  // Customers never see internal notes
  const { docs: messages } = await payload.find({ collection: 'ticket-messages', where: { ticket: { equals: ticket.id }, internal: { not_equals: true } }, sort: 'createdAt', limit: 500, depth: 1, overrideAccess: true });
  const service = typeof ticket.service === 'object' ? ticket.service : null;
  const closed = ticket.status === 'closed';

  return (
    <>
      <AutoRefresh active={!closed} every={15000} />
      <div className="enter"><Link href="/panel/support" className="link-arrow" style={{ fontSize: 14, color: 'var(--muted)' }}>← Support</Link></div>
      <PageHead
        title={ticket.subject}
        lead={<span className={t.ticketMeta}><span>{ticket.reference}</span><span>{TICKET_CATEGORIES.find((c) => c.value === ticket.category)?.label}</span>{service && <span>{service.label} ({PRODUCT_LABEL[service.product] ?? service.product})</span>}</span>}
        action={<span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><StatusPill status={`ticket_${ticket.status}`} /><CloseTicket reference={ticket.reference} closed={closed} /></span>}
      />
      {isNew && <Notice tone="ok">Ticket opened. We’ve emailed you a copy and will reply here as soon as we can.</Notice>}

      <section className={`card enter ${s.panelCard}`} style={{ ['--delay' as string]: '60ms' }}>
        <div className={t.thread}>
          {messages.map((m) => {
            if (m.authorType === 'system') return <span key={m.id} className={t.system}>{m.body} · {when(m.createdAt)}</span>;
            const mine = m.authorType === 'customer';
            const files = (m.attachments ?? []).filter((f): f is TicketFile => typeof f === 'object' && !!f);
            return (
              <div key={m.id} className={`${t.msg} ${mine ? t.msgMine : ''}`}>
                <span className={`${t.avatar} ${mine ? '' : t.avatarStaff}`}>{mine ? initials(m.authorName ?? customer.name) : 'RG'}</span>
                <div className={t.bubble}>
                  <span className={t.meta}><strong>{mine ? (m.customer && typeof m.customer === 'object' && m.customer.id === customer.id ? 'You' : m.authorName) : m.authorName}</strong>{when(m.createdAt)}</span>
                  <div className={t.body}>{m.body}</div>
                  {files.length > 0 && (
                    <div className={t.files}>
                      {files.map((f) => f.mimeType?.startsWith('image/')
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <a key={f.id} href={fileUrl(f)} target="_blank" rel="noopener noreferrer" style={{ padding: 0, border: 0, background: 'none' }}><img src={fileUrl(f)} alt={f.filename ?? 'Attachment'} className={t.thumb} loading="lazy" /></a>
                        : <a key={f.id} href={fileUrl(f)} target="_blank" rel="noopener noreferrer"><Icon name="file" size={13} />{f.filename}</a>)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <ReplyForm reference={ticket.reference} closed={closed} />
      </section>
    </>
  );
}
