import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, PRODUCT_ICON, PRODUCT_LABEL, Section, formatDate } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'My services' };

export default async function ServicesPage() {
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id } }, sort: '-createdAt', depth: 0, limit: 200, user: customer, overrideAccess: false });
  const live = docs.filter((d) => d.status !== 'cancelled');
  const ended = docs.filter((d) => d.status === 'cancelled');

  const list = (items: typeof docs) => (
    <div className={s.rows}>
      {items.map((d) => (
        <div key={d.id} className={s.row}>
          <span className="icon-tile icon-tile--accent"><Icon name={PRODUCT_ICON[d.product] ?? 'layers'} stroke="var(--accent)" /></span>
          <span className={s.rowMain}>
            <span className={s.rowTitle}>{d.label}</span>
            <span className={s.rowSub}>{PRODUCT_LABEL[d.product] ?? d.product}{d.currentPeriodEnd ? ` · ${d.cancelAtPeriodEnd || d.status === 'cancelled' ? 'Ends' : 'Renews'} ${formatDate(d.currentPeriodEnd)}` : ''}</span>
          </span>
          <StatusPill status={d.status} />
        </div>
      ))}
    </div>
  );

  return (
    <>
      <PageHead title="My services" lead="Everything you have with RemoteGeeks, in one list." />
      <Section title="Active" delay={60}>
        {live.length ? list(live) : (
          <EmptyState icon="layers" title="Nothing here yet" text="Your domains, email plans and Launchpad hosting will all be listed here with their status and renewal date.">
            <Link href="/panel/domains" className="btn btn--light btn--sm">Find a domain</Link>
            <Link href="/panel/email" className="btn btn--light btn--sm">Premium Email</Link>
          </EmptyState>
        )}
      </Section>
      {ended.length > 0 && <Section title="Ended" delay={120}>{list(ended)}</Section>}
    </>
  );
}
