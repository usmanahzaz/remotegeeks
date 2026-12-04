import type { Metadata } from 'next';
import { getContent } from '@/lib/cms/get-content';
import { plansFor, toDisplay } from '@/lib/billing/catalog';
import { getInfraProviders } from '@/lib/launchpad/infra';
import { launchpadSalesOpen } from '@/lib/launchpad/visibility';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, ButtonLink, CtaBanner, FeatureGrid } from '@/components/ui';
import { PlanGrid } from '@/components/interactive';
import { FaqSection } from '@/components/hosting/sections';
import { DeployCard } from '@/components/launchpad/DeployCard';
import { BrandLogo, hasBrandLogo } from '@/components/launchpad/BrandLogo';
import s from '@/components/launchpad/launchpad.module.css';
import { CURRENCY } from '@/lib/billing/stripe';
import { breadcrumbLd, faqLd, pageMeta, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getContent('launchpad');
  return pageMeta({ title: meta.title, description: meta.description, path: '/launchpad' });
}

const WORKS_WITH = ['GitHub', 'Claude Code', 'Cursor'];
const STRIP_STACK = ['Next.js', 'React', 'Node.js', 'Python', 'Django', 'Laravel', 'PHP', 'Vue', 'Docker', 'PostgreSQL', 'Redis'];

/** Screenshots of the real portal (demo account "Kitefield", taken with scripts/dev/launchpad-demo.ts). */
const SHOTS = [
  { src: '/images/launchpad/projects.webp', alt: 'Launchpad dashboard listing projects and apps with their live status', title: 'Projects', text: '' },
  { src: '/images/launchpad/app.webp', alt: 'An app’s overview with its latest deployment and live build log', title: 'Live build logs', text: 'Watch every build as it happens, then roll back to any earlier deploy in one click.' },
  { src: '/images/launchpad/assistant.webp', alt: 'The AI assistant explaining why a build failed and how to fix it', title: 'An assistant that reads the logs', text: 'Failed build? It explains why in plain words and proposes the fix.' },
  { src: '/images/launchpad/metrics.webp', alt: 'CPU, memory, network and disk charts for an app', title: 'Metrics against your limits', text: 'CPU, memory, network and disk, with your plan’s limits drawn in.' },
];

export default async function LaunchpadPage() {
  const [content, plans, providers] = await Promise.all([getContent('launchpad'), plansFor('launchpad'), getInfraProviders()]);
  const salesOpen = launchpadSalesOpen();
  const { hero, deploy, ways, how, frameworks, assistant, infrastructure, features, pricing, faq, cta } = content;
  // Links saved in the CMS before plans could be bought point at plain sign-up; a visitor ready to start goes to the plans
  for (const link of [hero.primary, cta.primary, pricing.emptyCta]) if (link?.href === '/panel/signup?next=%2Fpanel') link.href = '/panel/launchpad/plans';

  return (
    <>
      <JsonLd items={[
        serviceLd({ name: 'RemoteGeeks Launchpad', description: content.meta.description, path: '/launchpad', category: 'Web application hosting', prices: plans.map((p) => ({ name: `Launchpad ${p.name}`, price: p.monthlyPrice, currency: CURRENCY.toUpperCase() })) }),
        breadcrumbLd([['Home', '/'], ['Launchpad', '/launchpad']]),
        faqLd(faq.items),
      ]} />
      {/* ---------- Hero ---------- */}
      <section className={s.hero}>
        <div className={`wrap ${s.heroGrid}`}>
          <div className={s.heroText}>
            <span className="eyebrow enter">{hero.eyebrow}</span>
            <h1 className={`enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>
              {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
            </h1>
            <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '160ms' }}>{hero.lead}</p>
            <div className={`enter ${s.ctas}`} style={{ ['--delay' as string]: '200ms' }}>
              <ButtonLink href={hero.primary.href} size="lg" arrow>{hero.primary.label}</ButtonLink>
              <ButtonLink href={hero.secondary.href} size="lg" variant="light">{hero.secondary.label}</ButtonLink>
            </div>
            <p className={`enter ${s.heroNote}`} style={{ ['--delay' as string]: '240ms' }}>{hero.note}</p>
            <div className={`enter ${s.worksWith}`} style={{ ['--delay' as string]: '280ms' }}>
              <span>Deploy from</span>
              {WORKS_WITH.map((n) => <span key={n} className={s.worksItem}><BrandLogo name={n} size={18} />{n}</span>)}
            </div>
          </div>
          <div className={`enter ${s.heroVisual}`} style={{ ['--delay' as string]: '260ms' }}>
            <DeployCard deploy={deploy} />
          </div>
        </div>
      </section>

      {/* ---------- Runs on (Launchpad settings) + stack ---------- */}
      <section className={s.strip} aria-label="Infrastructure and supported technology">
        <div className={`wrap ${s.stripInner}`}>
          {providers.length > 0 && (
            <div className={s.stripGroup}>
              <span className={s.stripLabel}>{infrastructure.providersLabel}</span>
              <span className={s.cloudList}>
                {providers.map((p) =>
                  p.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p.value} src={p.logo} alt={p.label} className={s.providerLogo} />
                  ) : (
                    <span key={p.value} className={s.cloud}>
                      {hasBrandLogo(p.value) ? <BrandLogo name={p.value} size={22} /> : <Icon name="cloud" size={20} stroke="var(--ink-2)" />}
                      {p.label}
                    </span>
                  ),
                )}
              </span>
            </div>
          )}
          <div className={s.stripGroup}>
            <span className={s.stripLabel}>Runs your stack</span>
            <span className={s.stackLogos}>
              {STRIP_STACK.map((n) => <span key={n} title={n}><BrandLogo name={n} size={26} /></span>)}
            </span>
          </div>
        </div>
      </section>

      {/* ---------- Three ways to deploy ---------- */}
      <section className="section">
        <div className={`wrap ${s.stack}`}>
          <SectionHead eyebrow={ways.eyebrow} title={ways.title} lead={ways.lead} />
          <Reveal stagger className={s.waysGrid}>
            {ways.items.map((w) => (
              <article key={w.label} className={`card card--hover ${s.way}`}>
                <span className={s.wayLabel}>
                  <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={w.icon} stroke="var(--accent)" /></span>
                  {w.label}
                </span>
                <h3 className={s.wayTitle}>{w.title}</h3>
                <p className={s.wayText}>{w.text}</p>
                <div className={`terminal ${s.wayTerm}`} aria-hidden="true">
                  {w.lines.map((line, i) => (
                    <span key={line} className={i === w.lines.length - 1 ? s.termOk : i === 0 ? s.termIn : undefined}>{line}</span>
                  ))}
                </div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Product screenshots (real portal, demo account) ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.stack}`}>
          <SectionHead eyebrow="The dashboard" title="A real control room, not a control panel." lead="Every app gets live build logs, metrics, rollbacks and an assistant that knows its setup. This is the actual Launchpad dashboard." />
          <Reveal className={s.shotMain}>
            <figure className={s.shot}>
              <span className={s.shotBar} aria-hidden="true"><i /><i /><i /><span>portal.remotegeeks.com/launchpad</span></span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={SHOTS[0].src} alt={SHOTS[0].alt} width={2880} height={1800} loading="lazy" />
            </figure>
          </Reveal>
          <Reveal stagger className={s.shotGrid}>
            {SHOTS.slice(1).map((sh) => (
              <figure key={sh.src} className={s.shotCard}>
                <span className={s.shot}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sh.src} alt={sh.alt} width={1440} height={900} loading="lazy" />
                </span>
                <figcaption><strong>{sh.title}</strong>{sh.text}</figcaption>
              </figure>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section id="how-it-works" className={`section ${s.anchor}`}>
        <div className={`wrap ${s.stack}`}>
          <SectionHead center eyebrow={how.eyebrow} title={how.title} />
          <Reveal stagger as="ol" className={s.flow}>
            {how.steps.map((step, i) => (
              <li key={step.title} className={s.flowStep} style={{ ['--i' as string]: i }}>
                <span className={s.flowNum}>{String(i + 1).padStart(2, '0')}</span>
                <span className={s.flowIcon}><Icon name={step.icon} size={22} stroke="var(--accent)" /></span>
                <strong>{step.title}</strong>
                <span>{step.text}</span>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Frameworks ---------- */}
      <section className="section">
        <div className={`wrap ${s.stack}`}>
          <SectionHead eyebrow={frameworks.eyebrow} title={frameworks.title} lead={frameworks.lead} />
          <Reveal stagger as="ul" className={s.frameworks}>
            {frameworks.items.map((f) => (
              <li key={f.label} className={s.framework}>
                <span className={s.monoTile} aria-hidden="true">{hasBrandLogo(f.label) ? <BrandLogo name={f.label} size={20} /> : f.mono}</span>{f.label}
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- AI assistant ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.split}`}>
          <Reveal className={s.splitText}>
            <span className="eyebrow">{assistant.eyebrow}</span>
            <h2 className="h2">{assistant.title}</h2>
            <p className="lead">{assistant.lead}</p>
            <ul className="check-list">
              {assistant.points.map((p) => <li key={p}><Icon name="check" stroke="var(--accent)" strokeWidth={2.2} />{p}</li>)}
            </ul>
          </Reveal>
          <Reveal delay={120}>
            <div className={`window ${s.assistant}`} role="img" aria-label={`Example: the assistant explains a failed deploy of ${assistant.app} and proposes: ${assistant.proposal}`}>
              <div className={s.assistMain} aria-hidden="true">
                <div className={s.assistHead}>
                  <strong>{assistant.app}</strong>
                  <span className={`${s.status} ${s.statusFailed}`}><span className={s.statusDot} />{assistant.failedStep}</span>
                </div>
                <div className={s.assistLogs}>
                  {assistant.logLines.map((l, i) => <span key={l} className={i === assistant.logLines.length - 1 ? s.logErr : undefined}>{l}</span>)}
                </div>
              </div>
              <aside className={s.assistPanel} aria-hidden="true">
                <span className={s.assistTitle}><Icon name="sparkle" size={15} stroke="var(--accent)" /> Assistant</span>
                <p className={s.bubbleYou}>{assistant.question}</p>
                <p className={s.bubbleAi}>{assistant.answer}</p>
                <div className={s.proposal}>
                  <span className={s.proposalLabel}>Proposed change</span>
                  <code>{assistant.proposal}</code>
                  <span className={s.proposalBtns}>
                    <span className={s.btnApply}>{assistant.applyLabel}</span>
                    <span className={s.btnDismiss}>{assistant.dismissLabel}</span>
                  </span>
                </div>
              </aside>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Infrastructure ---------- */}
      <section className="section">
        <div className={`wrap ${s.stack}`}>
          <SectionHead eyebrow={infrastructure.eyebrow} title={infrastructure.title} lead={infrastructure.lead} />
          <FeatureGrid items={infrastructure.points} min={300} />
          <p className={s.fine}>{infrastructure.certNote}</p>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.stack}`}>
          <SectionHead eyebrow={features.eyebrow} title={features.title} />
          <FeatureGrid items={features.items} />
        </div>
      </section>

      {/* ---------- Pricing (from Billing → Plans, product Launchpad) ---------- */}
      <section id="pricing" className={`section ${s.anchor}`}>
        <div className={`wrap ${s.stackCenter}`}>
          <SectionHead center eyebrow={pricing.eyebrow} title={pricing.title} lead={pricing.lead} />
          {plans.length > 0 ? (
            <>
              {!salesOpen && <p className={s.soon}><Icon name="rocket" size={16} stroke="var(--accent)" />Launching soon. Create your account now and we’ll email you the moment you can deploy.</p>}
              <Reveal style={{ width: '100%' }}><PlanGrid plans={plans.map((p) => ({ ...toDisplay(p, 'month', { month: pricing.unit }), href: `/panel/launchpad/plans?plan=${encodeURIComponent(p.slug)}&interval=month`, ...(!salesOpen && { cta: 'Get early access' }) }))} /></Reveal>
            </>
          ) : (
            <Reveal className={`card card--pad ${s.pricingEmpty}`}>
              <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name="rocket" stroke="var(--accent)" /></span>
              <h3 className="h3">{pricing.emptyTitle}</h3>
              <p className="muted">{pricing.emptyText}</p>
              <ButtonLink href={pricing.emptyCta.href} arrow>{pricing.emptyCta.label}</ButtonLink>
            </Reveal>
          )}
        </div>
      </section>

      <FaqSection {...faq} />

      <CtaBanner {...cta} />

      {providers.length > 0 && (
        <p className={`wrap ${s.trademarks}`}>{providers.map((p) => p.trademark).join(' ')}</p>
      )}
    </>
  );
}
