import type { Metadata } from 'next';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ButtonLink, CtaBanner, FeatureGrid, SectionHead } from '@/components/ui';
import { getDomainPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import s from '@/components/hosting/hosting.module.css';
import d from './domains.module.css';
import { breadcrumbLd, pageMeta, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

const DESCRIPTION = 'Search and register your domain name, transfer one you own, and manage DNS in one simple dashboard. .com, .io, .ai, .pk and hundreds more.';
export const metadata: Metadata = pageMeta({ title: 'Domain Names: Search, Register and Transfer', description: DESCRIPTION, path: '/domains' });
export const dynamic = 'force-dynamic';

const POPULAR = ['.com', '.net', '.org', '.co', '.io', '.dev', '.app', '.xyz', '.online', '.store', '.tech', '.ai', '.pk', '.com.pk'];

export default async function DomainsPage() {
  const prices = await getDomainPrices();
  const byExt = new Map(prices.map((p) => [p.extension, p]));
  const list = [...POPULAR.map((e) => byExt.get(e)).filter(Boolean), ...prices.filter((p) => p.popular && !POPULAR.includes(p.extension))].slice(0, 12) as typeof prices;

  return (
    <>
      <JsonLd items={[serviceLd({ name: 'Domain registration', description: DESCRIPTION, path: '/domains', category: 'Domain name registration' }), breadcrumbLd([['Home', '/'], ['Domains', '/domains']])]} />
      <section className={s.webHero}>
        <div aria-hidden="true" className={s.heroGlow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pan" src="/images/hero-bg.jpg" alt="" />
        </div>
        <div className={`wrap ${d.hero}`}>
          <span className="eyebrow enter">Domains</span>
          <h1 className={`enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>Find the name <span className="serif-accent">that fits.</span></h1>
          <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '140ms' }}>Search, register and manage your domain in minutes — with free WHOIS privacy, simple DNS and one-click setup for Premium Email.</p>
          <form action="/panel/domains" method="get" className={`enter ${d.search}`} style={{ ['--delay' as string]: '200ms' }} role="search">
            <Icon name="search" size={18} />
            <input name="q" placeholder="Search for your name, e.g. yourbrand" aria-label="Domain name" autoComplete="off" required />
            <button type="submit" className="btn btn--dark btn--sm">Search</button>
          </form>
          {list.length > 0 && (
            <div className={`enter ${d.chips}`} style={{ ['--delay' as string]: '260ms' }}>
              {list.slice(0, 6).map((p) => <span key={p.extension}><strong>{p.extension}</strong> {formatUsd(p.promo ?? p.register)}</span>)}
            </div>
          )}
        </div>
      </section>

      {list.length > 0 && (
        <section className="section section--tint">
          <div className={`wrap ${s.stackGap}`}>
            <SectionHead center eyebrow="Pricing" title="Clear prices, no surprises." lead="First-year and renewal prices for popular extensions. Prices in US dollars." />
            <Reveal className={`card ${d.tableCard}`}>
              <table className={d.table}>
                <thead><tr><th>Extension</th><th>Register</th><th>Renew</th><th>Transfer</th></tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.extension}>
                      <td><strong>{p.extension}</strong></td>
                      <td>{p.promo != null ? <><s>{formatUsd(p.register)}</s> {formatUsd(p.promo)}</> : formatUsd(p.register)}<small>/yr</small></td>
                      <td>{formatUsd(p.renew)}<small>/yr</small></td>
                      <td>{p.transfer != null ? <>{formatUsd(p.transfer)}<small> incl. 1 yr</small></> : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Reveal>
            <p className="muted" style={{ fontSize: 14, textAlign: 'center' }}>Hundreds more extensions are available in the search.</p>
          </div>
        </section>
      )}

      <section className="section">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow="Included" title="Everything a domain needs." lead="No upsells for the basics." />
          <FeatureGrid min={230} items={[
            { icon: 'shield', title: 'Free WHOIS privacy', text: 'Your name, email and address stay out of public lookups where the extension allows.' },
            { icon: 'sliders', title: 'Simple DNS', text: 'Add A, CNAME, MX and TXT records in plain language — or point to Cloudflare in one click.' },
            { icon: 'lock', title: 'Transfer lock', text: 'Domains are locked against unauthorised transfers by default.' },
            { icon: 'mail', title: 'Email ready', text: 'Add Premium Email and we set up the DNS records for you.' },
          ]} />
        </div>
      </section>

      <section className="section section--tint">
        <div className="wrap">
          <Reveal className={d.transfer}>
            <div>
              <span className="eyebrow">Transfer</span>
              <h2>Already have a domain?</h2>
              <p>Move it to RemoteGeeks and manage everything in one place. Transfers include an extra year on your expiry date.</p>
            </div>
            <ButtonLink href="/panel/domains?new=transfer" arrow>Transfer a domain</ButtonLink>
          </Reveal>
        </div>
      </section>

      <CtaBanner title="Your name is waiting." text="Search now and claim it before someone else does." primary={{ label: 'Search domains', href: '/domains' }} secondary={{ label: 'Premium Email', href: '/premium-email' }} />
    </>
  );
}
