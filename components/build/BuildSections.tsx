import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { BuildIcon } from './BuildIcon';
import { Reveal } from '@/components/Reveal';
import { SectionHead } from '@/components/ui';
import { build } from '@/content/build';
import { PromptBox } from './PromptBox';
import { Showcase } from './Showcase';
import { PickButton, PlanCards } from './BuildBits';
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
        <div className="enter" style={{ ['--delay' as string]: '160ms', width: '100%', position: 'relative', zIndex: 5 }}>
          <PromptBox placeholders={hero.placeholders} button={hero.button} hint={hero.hint} />
        </div>
      </div>
      <div className="enter" style={{ ['--delay' as string]: '260ms' }}>
        <Showcase />
      </div>
    </section>
  );
}

/** "What will you build?": one card per kind, each opening the prompt box's idea picker. */
export function BuildKinds() {
  const { kinds } = build;
  return (
    <section className="section" aria-labelledby="kinds-title">
      <div className="wrap stack" style={{ gap: 44 }}>
        <Reveal className="section-head">
          <h2 id="kinds-title" className="h2">{kinds.title}</h2>
          <p className="lead">{kinds.lead}</p>
        </Reveal>
        <Reveal stagger className={s.kinds}>
          {kinds.items.map((k, i) => (
            <article key={k.id} className={`${s.kind} ${i === 0 ? s.kindLead : ''}`}>
              <div className={s.kindArt} aria-hidden="true">
                {'phone' in k && k.phone ? (
                  <div className={s.kindPhone}><img src={`/images/build-showcase/${k.img}.webp`} alt="" width={400} height={564} loading="lazy" decoding="async" /></div>
                ) : (
                  <div className={s.kindShot}><img src={`/images/build-showcase/${k.img}.webp`} alt="" width={880} height={550} loading="lazy" decoding="async" /></div>
                )}
              </div>
              <div className={s.kindBody}>
                <h3 className={s.kindTitle}>{k.title}</h3>
                <p>{k.text}</p>
                <PickButton kind={k.id} className={`btn btn--sm ${i === 0 ? 'btn--white' : 'btn--dark'}`}>{k.cta}</PickButton>
              </div>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/** "Everything it needs. Nothing to set up.": what comes with every site, as rows that open. */
export function BuildStack() {
  const { stack } = build;
  return (
    <section className="section section--tint" aria-labelledby="stack-title">
      <div className={`wrap ${s.stackGrid}`}>
        <Reveal className={s.stackIntro}>
          <h2 id="stack-title" className="h2">{stack.title} <span className="serif-accent">{stack.titleAccent}</span></h2>
          <p className="lead">{stack.lead}</p>
          <div className={s.stackArt} aria-hidden="true">
            <div className={s.stackShot}><img src="/images/build-showcase/fretboard-progress.webp" alt="" width={880} height={550} loading="lazy" decoding="async" /></div>
            {stack.badges.map((b, i) => (
              <span key={b} className={s.stackBadge} style={{ ['--i' as string]: i }}><Icon name="check" size={14} strokeWidth={2.4} />{b}</span>
            ))}
          </div>
        </Reveal>
        <Reveal className={s.rows}>
          {stack.items.map((it, i) => (
            <details key={it.title} className={s.row} open={i === 0}>
              <summary>
                <span>{it.title}</span>
                <span className={s.rowIcon} aria-hidden="true"><Icon name="plus" size={18} strokeWidth={2} /></span>
              </summary>
              <p>{it.text}</p>
            </details>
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
  const { start, paid } = plans.intro;
  const list = (items: string[]) => (
    <ul className={s.introList}>{items.map((f) => <li key={f}><Icon name="check" size={16} strokeWidth={2.2} />{f}</li>)}</ul>
  );
  return (
    <section id="build-pricing" className="section" aria-labelledby="build-pricing-title">
      <div className={`wrap ${s.introGrid}`}>
        <Reveal className={s.introHead}>
          <span className="eyebrow">{plans.eyebrow}</span>
          <h2 id="build-pricing-title" className={s.introTitle}>{plans.title}</h2>
          <p className="lead">{plans.lead}</p>
        </Reveal>
        <PlanCards
          show={paid.cta}
          hide={paid.hide}
          start={
            <>
              <div>
                <p className={s.introLabel}>{start.label}</p>
                <p className={s.introPrice}>{start.price}<span>{start.period}</span></p>
                <Link href="/#build" className={`btn btn--dark btn--sm ${s.introBtn}`}>{start.cta}</Link>
              </div>
              {list(start.features)}
            </>
          }
          paid={
            <>
              <div>
                <p className={s.introLabel}>{paid.label}</p>
                <p className={s.introPrice}>{paid.price}<span>{paid.period}</span></p>
                <p className={s.introNote}>{paid.note}</p>
              </div>
              {list(paid.features)}
            </>
          }
          all={
            <div className={s.planGrid}>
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
            </div>
          }
        />
      </div>
    </section>
  );
}

/** Heading over the existing products (Launchpad, domains, email) when the Build home page is on. */
export function BuildServicesHead() {
  const { services } = build;
  return <SectionHead eyebrow={services.eyebrow} title={services.title} lead={services.lead} />;
}
