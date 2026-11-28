import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, relativeDays } from '@/components/panel/ui';
import { TICKET_CATEGORIES } from '@/cms/collections/Tickets';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Support' };

const ago = (iso?: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return relativeDays(iso);
};

export default async function SupportPage() {
  const { organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'tickets', where: { organisation: { equals: organisation.id } }, sort: '-lastMessageAt', limit: 100, depth: 0, overrideAccess: true });
  const open = docs.filter((t) => t.status !== 'closed');
  const closed = docs.filter((t) => t.status === 'closed');
  const cat = (v: string) => TICKET_CATEGORIES.find((c) => c.value === v)?.label ?? v;

  const list = (items: typeof docs) => (
    <div className={s.rows}>
      {items.map((t) => (
        <Link key={t.id} href={`/panel/support/${t.reference}`} className={s.row}>
          <span className="icon-tile icon-tile--accent"><Icon name="headset" stroke="var(--accent)" /></span>
          <span className={s.rowMain}>
            <span className={s.rowTitle}>{t.subject}</span>
            <span className={s.rowSub}>{t.reference} · {cat(t.category)} · updated {ago(t.lastMessageAt ?? t.updatedAt)}</span>
          </span>
          <StatusPill status={`ticket_${t.status}`} />
          <Icon name="chevron" size={16} style={{ color: 'var(--faint)' }} />
        </Link>
      ))}
    </div>
  );

  return (
    <>
      <PageHead title="Support" lead="Real people, ready to help with your domains, email and billing." action={<Link href="/panel/support/new" className="btn btn--dark btn--sm"><Icon name="plus" size={15} strokeWidth={2.2} />New ticket</Link>} />
      <Section title="Open tickets" delay={60}>
        {open.length ? list(open) : (
          <EmptyState icon="headset" title="No open tickets" text="Stuck on something? Open a ticket and the whole conversation lives here. We email you every time we reply.">
            <Link href="/panel/support/new" className="btn btn--light btn--sm">Open a ticket</Link>
          </EmptyState>
        )}
      </Section>
      {closed.length > 0 && <Section title="Solved" delay={120}>{list(closed)}</Section>}
    </>
  );
}
