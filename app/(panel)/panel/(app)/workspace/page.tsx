import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, SoonNote, formatDate } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getWorkspacePlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Google Workspace' };

export default async function WorkspaceListPage() {
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const plans = await getWorkspacePlanPrices();
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'workspace' } }, sort: 'label', depth: 0, limit: 100, user: customer, overrideAccess: false });
  const from = plans.length ? Math.min(...plans.map((p) => p.monthly)) : null;

  return (
    <>
      <PageHead title="Google Workspace" lead="Gmail on your domain, with Drive, Meet, Docs and Gemini." action={plans.length ? <Link href="/panel/workspace/new" className="btn btn--dark btn--sm">Get Google Workspace</Link> : <SoonNote>Plans open shortly</SoonNote>} />
      <Section title="Your subscriptions" delay={60}>
        {docs.length === 0 ? (
          <EmptyState icon="layers" title="No Google Workspace yet" text={from != null ? `Plans from ${formatUsd(from)} per user per month. Pick a plan, choose how many users and your domain, and we set it up.` : 'Google Workspace plans open shortly.'}>
            {plans.length > 0 && <Link href="/panel/workspace/new" className="btn btn--dark btn--sm">Choose a plan</Link>}
            <Link href="/google-workspace" className="btn btn--light btn--sm">Compare plans</Link>
          </EmptyState>
        ) : (
          <div className={s.rows}>
            {docs.map((d) => (
              <Link key={d.id} href={`/panel/workspace/${d.domain ?? d.label}`} className={s.row}>
                <span className="icon-tile icon-tile--accent"><Icon name="layers" stroke="var(--accent)" /></span>
                <span className={s.rowMain}><span className={s.rowTitle}>{d.label}</span><span className={s.rowSub}>{d.quantity ?? 1} user{(d.quantity ?? 1) > 1 ? 's' : ''} · {d.cancelAtPeriodEnd ? 'Ends' : 'Renews'} {formatDate(d.currentPeriodEnd)}</span></span>
                <StatusPill status={d.status} />
                <Icon name="chevron" size={16} style={{ color: 'var(--faint)' }} />
              </Link>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}
