import type { Metadata } from 'next';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, FeatureGrid, ButtonLink, CtaBanner } from '@/components/ui';
import { BillingPlans } from '@/components/hosting/BillingPlans';
import { plansFor, toDisplay } from '@/lib/billing/catalog';
import { ShowcaseCard, FaqSection } from '@/components/hosting/sections';
import s from '@/components/hosting/hosting.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const webHosting = await getContent('web-hosting');
  return { title: webHosting.meta.title };
}

export default async function WebHostingPage() {
  const webHosting = await getContent('web-hosting');
  const { hero, plans, performance, wordpress, email, management, migration, faq, cta } = webHosting;
  const webPlans = await plansFor('web');
  const units = { month: plans.billing.find((b) => b.value === 'month')?.unit, year: plans.billing.find((b) => b.value === 'year')?.unit };
  const { panel } = hero;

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
            <div className={`enter ${s.heroCtas}`} style={{ ['--delay' as string]: '160ms' }}>
              <ButtonLink href={hero.primary.href} arrow>{hero.primary.label}</ButtonLink>
              <ButtonLink href={hero.secondary.href} variant="light">{hero.secondary.label}</ButtonLink>
            </div>
          </div>

          <div className={`enter ${s.heroVisual}`} style={{ ['--delay' as string]: '260ms' }}>
            <div className={s.panelStage}>
              <div aria-hidden="true" className={s.stageBg}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pan" src="/images/hero-bg.jpg" alt="" />
              </div>
              <div className={`window ${s.panel}`}>
                <div className={s.panelHead}>
                  <span className={s.panelSite}><b>{panel.domain}</b><small>{panel.meta}</small></span>
                  <span className={s.online}><span className={`live ${s.onlineDot}`} />{panel.status}</span>
                </div>
                <div className={s.panelBody}>
                  <div className={s.stats}>
                    {panel.stats.map((st) => (
                      <div key={st.label} className={s.stat}><small>{st.label}</small><strong>{st.value}</strong><small>{st.sub}</small></div>
                    ))}
                  </div>
                  <div className={s.tools}>
                    {panel.tools.map((t) => (
                      <span key={t.label} className={s.tool}><Icon name={t.icon} stroke="var(--ink)" />{t.label}</span>
                    ))}
                  </div>
                  <div className={s.cpanel}><span>{panel.cpanel.label}</span><span>{panel.cpanel.tag}</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Plans ---------- */}
      <section id="plans" className="section section--tint">
        <div className={`wrap ${s.stackCenter}`}>
          <SectionHead center eyebrow={plans.eyebrow} title={plans.title} lead={plans.lead} />
          <BillingPlans
            plansByInterval={{ year: webPlans.map((p) => toDisplay(p, 'year', units)), month: webPlans.map((p) => toDisplay(p, 'month', units)) }}
            billing={plans.billing}
            defaultValue={plans.defaultBilling}
            label={plans.billingLabel}
          />
          <p className="muted" style={{ fontSize: 14 }}>{plans.note}</p>
        </div>
      </section>

      {/* ---------- Performance ---------- */}
      <section className="section">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow={performance.eyebrow} title={performance.title} lead={performance.lead} />
          <FeatureGrid items={performance.items} />
        </div>
      </section>

      {/* ---------- WordPress + email ---------- */}
      <section className="section section--flush-top">
        <Reveal stagger className={`wrap ${s.showcaseGrid}`}>
          <ShowcaseCard icon="layout" label={wordpress.label} title={wordpress.title} text={wordpress.text}>
            <div className={s.list}>
              {wordpress.rows.map((r) => (
                <div key={r.label} className={s.row}>
                  <span>{r.label}</span>
                  <span className={`${s.mono12} ${r.tone === 'green' ? s.green : ''}`}>{r.value}</span>
                </div>
              ))}
              <div className={s.row}>
                <span>{wordpress.toggle.label}</span>
                <span className={s.switch} role="img" aria-label={wordpress.toggle.on ? 'On' : 'Off'} />
              </div>
            </div>
          </ShowcaseCard>
          <ShowcaseCard icon="mail" label={email.label} title={email.title} text={email.text}>
            <div className={s.list}>
              {email.mailboxes.map((m) => (
                <div key={m.address} className={`${s.row} ${s.mailRow}`}>
                  <span className={`${s.avatar} ${m.accent ? s.avatarAccent : ''}`}>{m.initial}</span>
                  <span className={s.mailText}><span>{m.address}</span><small>{m.meta}</small></span>
                </div>
              ))}
              <div className={s.createRow}>{email.create}</div>
            </div>
          </ShowcaseCard>
        </Reveal>
      </section>

      {/* ---------- Management & security ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.split}`}>
          <div className={s.splitHead}>
            <SectionHead eyebrow={management.eyebrow} title={management.title} lead={management.lead} />
          </div>
          <div className={s.splitBody}>
            <FeatureGrid items={management.items} min={230} />
          </div>
        </div>
      </section>

      {/* ---------- Migration ---------- */}
      <section id="migration" className="section">
        <div className="wrap">
          <Reveal className={s.migration}>
            <div className={s.migrationMedia}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/migration.jpg" alt="" loading="lazy" />
            </div>
            <div className={s.migrationText}>
              <span className="eyebrow">{migration.eyebrow}</span>
              <h2>{migration.title}</h2>
              <p>{migration.text}</p>
              <div style={{ marginTop: 6 }}>
                <ButtonLink href={migration.cta.href} arrow>{migration.cta.label}</ButtonLink>
              </div>
            </div>
            <ol className={s.migrationSteps}>
              {migration.steps.map((st, i) => (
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
