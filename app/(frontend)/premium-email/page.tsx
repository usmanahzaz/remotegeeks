import type { Metadata } from 'next';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, FeatureGrid, ButtonLink, CtaBanner } from '@/components/ui';
import { BillingPlans } from '@/components/hosting/BillingPlans';
import { FaqSection } from '@/components/hosting/sections';
import { EmailCompare } from '@/components/email/Compare';
import { getEmailPlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import type { Tier } from '@/lib/email/titan-plans';
import type { Plan } from '@/components/interactive';
import s from '@/components/hosting/hosting.module.css';
import e from '@/components/email/site.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const page = await getContent('premium-email');
  return { title: page.meta.title, description: page.hero.lead };
}

export default async function PremiumEmailPage() {
  const page = await getContent('premium-email');
  const { hero, plans, why, tools, enterprise, compare, setup, faq, cta } = page;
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
      href: `/panel/email/new?plan=${p.slug}`,
      featured: p.featured || p.tier === 'business',
      features: p.features,
    };
  };
  const hasYearly = emailPlans.some((p) => p.yearly != null);
  const tiers = emailPlans.map((p) => p.tier).filter(Boolean) as Tier[];

  return (
    <>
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

      {/* ---------- Why ---------- */}
      <section className="section">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow={why.eyebrow} title={why.title} lead={why.lead} />
          <FeatureGrid items={why.items} min={230} />
        </div>
      </section>

      {/* ---------- Everyday tools ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}><SectionHead eyebrow={tools.eyebrow} title={tools.title} lead={tools.lead} /></div>
          <div className={s.splitBody}><FeatureGrid items={tools.items} min={230} /></div>
        </div>
      </section>

      {/* ---------- Enterprise ---------- */}
      <section className="section">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow={enterprise.eyebrow} title={enterprise.title} lead={enterprise.lead} />
          <Reveal stagger className={e.extras}>
            {enterprise.items.map((it) => (
              <div key={it.title} className={`card ${e.extra}`}>
                <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={it.icon} size={16} stroke="var(--accent)" /></span>
                <b>{it.title}</b>
                <span>{it.text}</span>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Compare ---------- */}
      <section id="compare" className="section section--tint">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead center eyebrow={compare.eyebrow} title={compare.title} />
          <Reveal className={`card ${e.compareCard}`}>
            <EmailCompare tiers={tiers.length ? tiers : undefined} names={Object.fromEntries(emailPlans.filter((p) => p.tier).map((p) => [p.tier, p.name]))} />
          </Reveal>
        </div>
      </section>

      {/* ---------- Setup ---------- */}
      <section className="section">
        <div className="wrap">
          <Reveal className={e.setup}>
            <div className={e.setupHead}>
              <span className="eyebrow">{setup.eyebrow}</span>
              <h2>{setup.title}</h2>
              <ButtonLink href={setup.cta.href} arrow>{setup.cta.label}</ButtonLink>
            </div>
            <ol className={s.migrationSteps}>
              {setup.steps.map((st, i) => (
                <li key={st.title} className={s.mstep}>
                  <span className={`${s.mstepNum} ${i === 0 ? s.mstepNumOn : ''}`}>{i + 1}</span>
                  <span className={s.mstepBody}><b>{st.title}</b><span>{st.text}</span></span>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      <FaqSection {...faq} />
      <CtaBanner {...cta} />
    </>
  );
}
