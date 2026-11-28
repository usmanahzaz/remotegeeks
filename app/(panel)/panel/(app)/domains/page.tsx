import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { DomainSearch } from '@/components/domains/DomainSearch';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, formatDate, relativeDays } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getDomainPrices } from '@/lib/pricing/catalog';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Domains' };

export default async function DomainsPage({ searchParams }: { searchParams: Promise<{ new?: string; q?: string }> }) {
  const { new: start, q } = await searchParams;
  const { organisation, role } = await requirePanel();
  const payload = await getPayloadClient();
  const prices = await getDomainPrices();
  const suggested = (prices.some((p) => p.popular) ? prices.filter((p) => p.popular) : prices).slice(0, 6);

  const [{ docs: domains }, { docs: inProgress }] = await Promise.all([
    payload.find({ collection: 'domains', where: { organisation: { equals: organisation.id }, status: { not_equals: 'gone' } }, sort: 'name', limit: 500, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'order-items', where: { organisation: { equals: organisation.id }, kind: { in: ['domain_register', 'domain_transfer'] }, status: { in: ['paid', 'provisioning', 'waiting_funds', 'waiting_supplier', 'failed'] } }, sort: '-createdAt', limit: 20, depth: 1, overrideAccess: true }),
  ]);
  const pending = inProgress.filter((i) => !domains.some((d) => d.name === i.label && d.status === 'active'));

  return (
    <>
      <PageHead title="Domains" lead="Find, register and transfer domains, then manage them in one place." />
      <DomainSearch
        initialMode={start === 'transfer' ? 'transfer' : 'register'}
        initialQuery={q?.slice(0, 100)}
        suggestions={suggested.map((p) => ({ extension: p.extension, price: p.promo ?? p.register, regular: p.register, transfer: p.transfer }))}
        canBuy={role === 'owner' || role === 'billing'}
      />

      {pending.length > 0 && (
        <Section title="Setting up" delay={90}>
          <div className={s.rows}>
            {pending.map((i) => {
              const order = typeof i.order === 'object' ? i.order : null;
              return (
                <Link key={i.id} href={order ? `/panel/orders/${order.reference}` : '/panel/domains'} className={s.row}>
                  <span className="icon-tile icon-tile--accent"><Icon name={i.kind === 'domain_transfer' ? 'migrate' : 'globe'} stroke="var(--accent)" /></span>
                  <span className={s.rowMain}><span className={s.rowTitle}>{i.label}</span><span className={s.rowSub}>{i.statusNote ?? (i.kind === 'domain_transfer' ? 'Transfer in progress' : 'Registering')}</span></span>
                  <StatusPill status={i.status} />
                </Link>
              );
            })}
          </div>
        </Section>
      )}

      <Section title="Your domains" delay={120}>
        {domains.length === 0 ? (
          <EmptyState icon="globe" title="No domains yet" text="Search above to register a new domain, or switch to Transfer to bring one you already own. Everything you manage — renewals, nameservers, DNS — lives here." />
        ) : (
          <div className={s.rows}>
            {domains.map((d) => (
              <Link key={d.id} href={`/panel/domains/${d.name}`} className={s.row}>
                <span className="icon-tile icon-tile--accent"><Icon name="globe" stroke="var(--accent)" /></span>
                <span className={s.rowMain}>
                  <span className={s.rowTitle}>{d.name}</span>
                  <span className={s.rowSub}>
                    {d.expiresAt ? `${d.autoRenew ? 'Renews' : 'Expires'} ${formatDate(d.expiresAt)} (${relativeDays(d.expiresAt)})` : 'Expiry date pending'}
                    {!d.autoRenew && d.expiresAt ? ' · auto-renew off' : ''}
                  </span>
                </span>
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
