import type { Metadata } from 'next';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, ButtonLink } from '@/components/ui';
import { BillingPlans } from '@/components/hosting/BillingPlans';
import { FaqSection } from '@/components/hosting/sections';
import { EmailCompare } from '@/components/email/Compare';
import { PeopleMarquee, WinClients, DarkSteps, Essentials, PhotoCta } from '@/components/email/Showcase';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import type { Tier } from '@/lib/email/titan-plans';
import type { Plan } from '@/components/interactive';
import s from '@/components/hosting/hosting.module.css';
import e from '@/components/email/site.module.css';
import { CURRENCY } from '@/lib/billing/stripe';
import { breadcrumbLd, faqLd, pageMeta, seoTitle, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getContent('premium-email');
  return pageMeta({ title: seoTitle(page.meta.title, 'Premium Email: Business Email on Your Domain'), description: page.hero.lead, path: '/premium-email' });
}

export default async function PremiumEmailPage() {
  const page = await getContent('premium-email');
  const { hero, plans, compare, faq } = page;
  const emailPlans = await getEmailPlanPrices();
  const unit = (v: 'month' | 'year') => plans.billing.find((b) => b.value === v)?.unit ?? '';

  // Prices from Pricing → Email plans; yearly shows the monthly equivalent
  const toPlan = (p: (typeof emailPlans)[number], interval: 'month' | 'year'): Plan => {
    const yearly = interval === 'year' && p.yearly != null;
    return {
      name: p.name,
      blurb: p.blurb ?? '',
      price: formatUsd(yearly ? Math.round((p.yearly! / 12) * 100) / 100 : p.monthly),
      unit: unit(yearly ? 'year' : 'month'),
      cta: plans.cta,
      href: `/panel/email/new?plan=${p.slug}${yearly ? '&interval=year' : ''}`,
      featured: p.featured || p.tier === 'business',
      features: p.features,
    };
  };
  const hasYearly = emailPlans.some((p) => p.yearly != null);
  const tiers = emailPlans.map((p) => p.tier).filter(Boolean) as Tier[];

  return (
    <>
      <JsonLd items={[
        serviceLd({ name: 'Premium Email', description: page.hero.lead, path: '/premium-email', category: 'Business email hosting', prices: emailPlans.map((p) => ({ name: p.name, price: p.monthly, currency: CURRENCY.toUpperCase() })) }),
        breadcrumbLd([['Home', '/'], ['Premium Email', '/premium-email']]),
        faqLd(faq.items),
      ]} />
      {/* ---------- Hero ---------- */}
      <section className={s.webHero}>
        <div aria-hidden="true" className={s.heroGlow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pan" src="/images/hero-bg.jpg" alt="" />
        </div>
        <div className={`wrap ${s.heroGrid}`}>
          <div className={s.heroText}>
            <span className="eyebrow enter">{hero.eyebrow}</span>
            <h1 className={`enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>
              {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
            </h1>
            <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '160ms' }}>{hero.lead}</p>
            <ul className={`enter ${e.points}`} style={{ ['--delay' as string]: '200ms' }}>
              {hero.points.map((pt) => <li key={pt}><Icon name="check" size={16} strokeWidth={2.4} stroke="var(--accent)" />{pt}</li>)}
            </ul>
            <div className={`enter ${s.heroCtas}`} style={{ ['--delay' as string]: '240ms' }}>
              <ButtonLink href={hero.primary.href} arrow>{hero.primary.label}</ButtonLink>
              <ButtonLink href={hero.secondary.href} variant="light">{hero.secondary.label}</ButtonLink>
            </div>
          </div>

          <div className={`enter ${s.heroVisual}`} style={{ ['--delay' as string]: '300ms' }}>
            <div className={s.panelStage}>
              <div aria-hidden="true" className={s.stageBg}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pan" src="/images/hero-bg.jpg" alt="" />
              </div>
              <div className={`window ${e.inbox}`}>
                <div className={e.inboxHead}>
                  <span className={e.inboxTitle}><Icon name="mail" size={16} />Inbox</span>
                  <span className={e.inboxDomain}>@{hero.inbox.domain}</span>
                </div>
                <div>
                  {hero.inbox.rows.map((r, i) => (
                    <div key={r.from} className={`${e.mail} ${r.unread ? e.unread : ''}`} style={{ animationDelay: `${500 + i * 120}ms` }}>
                      <span className={e.avatar}>{r.initial}</span>
                      <span className={e.mailText}><b>{r.subject}</b><small>{r.from}</small></span>
                      <span className={e.time}>{r.time}</span>
                    </div>
                  ))}
                </div>
                <div className={e.receipt}><Icon name="check" size={14} strokeWidth={2.6} />{hero.inbox.badge}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <PeopleMarquee />

      {/* ---------- Plans ---------- */}
      <section id="plans" className="section section--tint">
        <div className={`wrap ${s.stackCenter}`}>
          <SectionHead center eyebrow={plans.eyebrow} title={plans.title} lead={plans.lead} />
          {emailPlans.length ? (
            <BillingPlans
              plansByInterval={{ year: emailPlans.map((p) => toPlan(p, 'year')), month: emailPlans.map((p) => toPlan(p, 'month')) }}
              billing={hasYearly ? plans.billing : plans.billing.filter((b) => b.value === 'month')}
              defaultValue={hasYearly ? plans.defaultBilling : 'month'}
              label={plans.billingLabel}
            />
          ) : (
            <p className="muted">{plans.empty}</p>
          )}
          <p className="muted" style={{ fontSize: 14 }}>{plans.note}</p>
        </div>
      </section>

      <WinClients />
      <DarkSteps />
      <Essentials />

      {/* ---------- Compare ---------- */}
      <section id="compare" className="section section--tint">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead center eyebrow={compare.eyebrow} title={compare.title} />
          <Reveal className={`card ${e.compareCard}`}>
            <EmailCompare tiers={tiers.length ? tiers : undefined} names={Object.fromEntries(emailPlans.filter((p) => p.tier).map((p) => [p.tier, p.name]))} />
          </Reveal>
        </div>
      </section>

      <FaqSection {...faq} />
      <PhotoCta fromPrice={emailPlans.length ? formatUsd(Math.min(...emailPlans.map((p) => p.monthly))) : undefined} />
    </>
  );
}
