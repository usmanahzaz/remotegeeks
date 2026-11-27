import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { StatusPill } from '@/components/panel/StatusPill';
import { EmptyState, PageHead, Section, SoonNote, formatDate } from '@/components/panel/ui';
import { getPayloadClient, requirePanel } from '@/lib/panel/session';
import { getDomainPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import s from '@/components/panel/panel.module.css';

export const metadata = { title: 'Domains' };

export default async function DomainsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: start } = await searchParams;
  const { customer, organisation } = await requirePanel();
  const payload = await getPayloadClient();
  const prices = await getDomainPrices();
  const suggested = (prices.some((p) => p.popular) ? prices.filter((p) => p.popular) : prices).slice(0, 6);
  const { docs } = await payload.find({ collection: 'services', where: { organisation: { equals: organisation.id }, product: { equals: 'domain' } }, sort: 'label', depth: 0, limit: 200, user: customer, overrideAccess: false });

  return (
    <>
      <PageHead title="Domains" lead="Register, transfer and manage your domain names." />

      <section className={`card enter ${s.searchHero}`} style={{ ['--delay' as string]: '60ms' }} id="register">
        <h2>{start === 'transfer' ? 'Bring a domain you already own' : 'Find your perfect domain'}</h2>
        <div className={s.searchBar} role="search" aria-label="Domain search">
          <Icon name="search" size={18} />
          <input name="q" placeholder={start === 'transfer' ? 'yourdomain.com' : 'Search for a name, e.g. yourbrand'} autoComplete="off" spellCheck={false} autoFocus={!!start} aria-label="Domain name" />
          <button type="button" className="btn btn--dark btn--sm" disabled aria-disabled="true" style={{ opacity: 0.55, cursor: 'not-allowed' }}>
            {start === 'transfer' ? 'Check transfer' : 'Search'}
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className={s.tldRow}>
            {suggested.map((p) => (
              <span key={p.extension} className={s.tld}>
                <strong>{p.extension}</strong>{' '}
                {start === 'transfer'
                  ? formatUsd(p.transfer ?? p.renew)
                  : p.promo != null ? <><s className={s.was}>{formatUsd(p.register)}</s> {formatUsd(p.promo)}</> : formatUsd(p.register)}
              </span>
            ))}
          </div>
          <SoonNote>Live search and checkout open shortly</SoonNote>
        </div>
      </section>

      <Section title="Your domains" delay={120}>
        {docs.length === 0 ? (
          <EmptyState icon="globe" title="No domains yet" text="Domains you register or transfer to RemoteGeeks appear here, with renewal dates, nameservers and DNS in one place.">
            <Link href="/panel/domains?new=transfer" className="btn btn--light btn--sm">Transfer a domain</Link>
          </EmptyState>
        ) : (
          <div className={s.rows}>
            {docs.map((d) => (
              <div key={d.id} className={s.row}>
                <span className="icon-tile icon-tile--accent"><Icon name="globe" stroke="var(--accent)" /></span>
                <span className={s.rowMain}><span className={s.rowTitle}>{d.label}</span><span className={s.rowSub}>{d.cancelAtPeriodEnd ? 'Expires' : 'Renews'} {formatDate(d.currentPeriodEnd)}</span></span>
                <StatusPill status={d.status} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {start === 'transfer' && (
        <Section title="How a transfer works" delay={180}>
          <div className={s.steps}>
            <div className={s.step}><span>Unlock the domain at your current registrar<small>And ask them for the transfer (auth/EPP) code.</small></span></div>
            <div className={s.step}><span>Enter the domain and code here<small>The transfer includes one extra year on your expiry date.</small></span></div>
            <div className={s.step}><span>Approve the email from the registry<small>Most transfers finish within 5–7 days. We keep you posted.</small></span></div>
          </div>
        </Section>
      )}
    </>
  );
}
