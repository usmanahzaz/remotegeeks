import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { BuildIcon } from './BuildIcon';
import { Reveal } from '@/components/Reveal';
import { SectionHead } from '@/components/ui';
import { build } from '@/content/build';
import { PromptBox } from './PromptBox';
import { Showcase } from './Showcase';
import s from './build.module.css';

/** Home page hero for RemoteGeeks Build: headline, the prompt box and the strip of example apps. */
export function BuildHero() {
  const { hero } = build;
  return (
    <section id="build" className={s.hero}>
      <div className={`wrap ${s.heroInner}`}>
        <h1 className={`display enter ${s.heroTitle}`}>
          {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
        </h1>
        <p className={`enter ${s.heroLead}`} style={{ ['--delay' as string]: '80ms' }}>{hero.lead}</p>
        <div className="enter" style={{ ['--delay' as string]: '160ms', width: '100%' }}>
          <PromptBox placeholders={hero.placeholders} button={hero.button} hint={hero.hint} chips={hero.chips} />
        </div>
      </div>
      <div className="enter" style={{ ['--delay' as string]: '260ms' }}>
        <Showcase />
      </div>
    </section>
  );
}

export function BuildOwn() {
  const { own } = build;
  return (
    <section className="section" aria-labelledby="own-title">
      <div className="wrap stack" style={{ gap: 48 }}>
        <Reveal className="section-head">
          <span className="eyebrow">{own.eyebrow}</span>
          <h2 id="own-title" className="h2">{own.title}</h2>
          <p className="lead">{own.lead}</p>
        </Reveal>
        <Reveal stagger className={s.ownGrid}>
          {own.items.map((i) => (
            <div key={i.title} className={`card ${s.ownCard}`}>
              <span className={s.ownIcon}><BuildIcon name={i.icon} size={22} /></span>
              <h3 className={s.ownTitle}>{i.title}</h3>
              <p className="muted">{i.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function BuildSteps() {
  const { steps } = build;
  return (
    <section className="section section--tint" aria-labelledby="steps-title">
      <div className="wrap stack" style={{ gap: 48 }}>
        <Reveal className="section-head">
          <span className="eyebrow">{steps.eyebrow}</span>
          <h2 id="steps-title" className="h2">{steps.title}</h2>
        </Reveal>
        <Reveal stagger className={s.steps}>
          {steps.items.map((st) => (
            <div key={st.n} className={s.step}>
              <span className={s.stepNum}>{st.n}</span>
              <h3 className={s.ownTitle}>{st.title}</h3>
              <p className="muted">{st.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

export function BuildPricing() {
  const { plans } = build;
  return (
    <section id="build-pricing" className="section" aria-labelledby="build-pricing-title">
      <div className="wrap stack" style={{ gap: 40 }}>
        <Reveal className="section-head section-head--center">
          <span className="eyebrow">{plans.eyebrow}</span>
          <h2 id="build-pricing-title" className="h2">{plans.title}</h2>
          <p className="lead">{plans.lead}</p>
        </Reveal>
        <Reveal stagger className={s.planGrid}>
          {plans.items.map((p) => (
            <article key={p.name} className={`card ${s.plan} ${p.featured ? s.planFeatured : ''}`}>
              <div className={s.planName}>
                <BuildIcon name={p.icon} size={18} />
                <h3>{p.name}</h3>
                {p.featured && <span className={s.planBadge}>Most popular</span>}
              </div>
              <p className={s.planPrice}>{p.price} <span>{p.period}</span></p>
              <div className={s.planHead}>{p.headline.map((h) => <span key={h}>{h}</span>)}</div>
              <ul className={s.planList}>
                {p.features.map((f) => <li key={f}><Icon name="check" size={16} strokeWidth={2.2} />{f}</li>)}
                {p.missing?.map((f) => <li key={f} className={s.planMissing}><span aria-hidden="true">–</span>{f}</li>)}
              </ul>
              <div className={s.planSmall}>{p.small.map((t) => <span key={t}>{t}</span>)}</div>
              <Link href={p.name === 'Geeks' ? '/contact' : '/#build'} className={`btn btn--sm ${p.featured ? 'btn--dark' : 'btn--light'} btn--block`}>
                {p.cta}
              </Link>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/** Heading over the existing products (Launchpad, domains, email) when the Build home page is on. */
export function BuildServicesHead() {
  const { services } = build;
  return <SectionHead eyebrow={services.eyebrow} title={services.title} lead={services.lead} />;
}
