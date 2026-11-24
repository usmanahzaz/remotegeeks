import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, FeatureGrid, CheckList, ArrowLink, ButtonLink, CtaBanner } from '@/components/ui';
import { Faq, TabbedPricing } from '@/components/interactive';
import { HeroDashboard } from '@/components/home/HeroDashboard';
import { plansFor, toDisplay } from '@/lib/billing/catalog';
import { DeploySteps } from '@/components/home/DeploySteps';
import s from '@/components/home/home.module.css';

export default async function HomePage() {
  const home = await getContent('home');
  const { hero, stack, products, compare, customers, ai, infrastructure, pricing, faq, cta } = home;
  const pricingTabs = await Promise.all(
    pricing.tabs.map(async (t) => ({ ...t, plans: (await plansFor(t.value)).map((p) => toDisplay(p, 'month')) })),
  );

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={s.hero}>
        <div className={`wrap ${s.heroText}`}>
          <Link href={hero.badge.href} className={`enter ${s.announce}`}>
            <b>{hero.badge.label}</b>
            {hero.badge.text}
            <Icon name="arrow" size={16} strokeWidth={2} />
          </Link>
          <h1 className={`display enter ${s.heroTitle}`} style={{ ['--delay' as string]: '80ms' }}>
            {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
          </h1>
          <div className={`enter ${s.heroRow}`} style={{ ['--delay' as string]: '160ms' }}>
            <p className={s.heroLead}>{hero.lead}</p>
            <div className={s.heroCtas}>
              <ButtonLink href={hero.primary.href} arrow>{hero.primary.label}</ButtonLink>
              <ButtonLink href={hero.secondary.href} variant="light">{hero.secondary.label}</ButtonLink>
            </div>
          </div>
        </div>
        <div className={`wrap ${s.heroStage}`}>
          <div className={s.stage}>
            <div aria-hidden="true" className={s.stageBg}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pan" src="/images/hero-bg.jpg" alt="" />
            </div>
            <div className={`enter ${s.stageInner}`} style={{ ['--delay' as string]: '260ms' }}>
              <HeroDashboard dashboard={home.dashboard} />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Stack ---------- */}
      <section aria-label="Supported technologies" className={s.stack}>
        <div className={`wrap ${s.stackInner}`}>
          <span className={s.stackLabel}>{stack.label}</span>
          <div className="marquee" style={{ width: '100%' }}>
            <div className={`marquee__track ${s.stackTrack}`}>
              {[...stack.items, ...stack.items].map((t, i) => <span key={i} aria-hidden={i >= stack.items.length}>{t}</span>)}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Products ---------- */}
      <section id="products" className={s.products}>
        <div className="wrap stack" style={{ gap: 48 }}>
          <SectionHead eyebrow={products.eyebrow} title={products.title} lead={products.lead} />
          <Reveal stagger className={s.productGrid}>
            {[products.web, products.cloud].map((p, i) => (
              <article key={p.label} className={`card card--hover ${s.product}`}>
                <div className={s.productMedia}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i === 0 ? '/images/product-web.jpg' : '/images/product-cloud.jpg'} alt="" loading="lazy" />
                </div>
                <div className={s.productBody}>
                  <span className={s.productLabel}>
                    <span className="icon-tile icon-tile--accent icon-tile--md"><Icon name={i === 0 ? 'globe' : 'cloud'} stroke="var(--accent)" /></span>
                    {p.label}
                  </span>
                  <h3 className="h3">{p.title}</h3>
                  <p className="muted" style={{ lineHeight: 1.55 }}>{p.text}</p>
                  <CheckList items={p.features} grid />
                  <div style={{ marginTop: 6 }}><ArrowLink href={p.link.href}>{p.link.label}</ArrowLink></div>
                </div>
                <div className={s.productFoot}>
                  {'chips' in p ? (
                    <div className={s.chips}>
                      {p.chips.map((c) => <span key={c} className="pill"><span className="dot" />{c}</span>)}
                    </div>
                  ) : (
                    <div className={s.cmd}>
                      <span className="muted">$</span> {products.cloud.command}<br />
                      <span style={{ color: 'var(--green)' }}>✓</span> Built and deployed to <b style={{ fontWeight: 500, color: 'var(--ink)' }}>{products.cloud.result}</b>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Compare ---------- */}
      <section id="compare" className="section section--flush-top">
        <div className="wrap stack" style={{ gap: 40 }}>
          <SectionHead eyebrow={compare.eyebrow} title={compare.title} lead={compare.lead} />
          <Reveal className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '24%' }} />
                  {[['globe', 'Web Hosting'], ['cloud', 'Cloud Hosting']].map(([icon, label]) => (
                    <th key={label} scope="col">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="icon-tile icon-tile--accent icon-tile--sm"><Icon name={icon as 'globe'} stroke="var(--accent)" /></span>
                        {label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compare.rows.map((r) => (
                  <tr key={r.label}><th scope="row">{r.label}</th><td>{r.web}</td><td>{r.cloud}</td></tr>
                ))}
                <tr>
                  <td />
                  <td><ArrowLink href="/web-hosting">Explore Web Hosting</ArrowLink></td>
                  <td><ArrowLink href="/cloud-hosting">Explore Cloud Hosting</ArrowLink></td>
                </tr>
              </tbody>
            </table>
          </Reveal>
        </div>
      </section>

      {/* ---------- Customers ---------- */}
      <section className="section section--tint" style={{ padding: '96px 0' }}>
        <div className="wrap stack" style={{ gap: 44 }}>
          <SectionHead eyebrow={customers.eyebrow} title={customers.title} />
          <FeatureGrid items={customers.items} min={200} />
        </div>
      </section>

      {/* ---------- Deploy steps ---------- */}
      <section className="section">
        <div className="wrap">
          <Reveal><DeploySteps deploy={home.deploy} /></Reveal>
        </div>
      </section>

      {/* ---------- AI ---------- */}
      <section className="section section--flush-top">
        <div className="wrap">
          <Reveal className={s.ai}>
            <div aria-hidden="true" className={s.aiBg}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pan" src="/images/hero-bg.jpg" alt="" />
            </div>
            <div className={s.aiText}>
              <span className="eyebrow" style={{ color: 'var(--peach)' }}>{ai.eyebrow}</span>
              <h2>{ai.title}</h2>
              <p>{ai.text}</p>
              <div style={{ marginTop: 6 }}><CheckList items={ai.features} color="var(--peach)" /></div>
              <ButtonLink href={ai.link.href} variant="white" arrow className={s.aiBtn}>{ai.link.label}</ButtonLink>
            </div>
            <div className={s.aiCode}>
              <div className={`float ${s.codeWin}`}>
                <div className={s.codeHead}>app.py</div>
                <pre><code>
<span style={{ color: '#F9D58B' }}>from</span> fastapi <span style={{ color: '#F9D58B' }}>import</span> FastAPI{'\n'}
<span style={{ color: '#F9D58B' }}>import</span> os{'\n\n'}
app = FastAPI(){'\n'}
db_url = os.environ[<span style={{ color: '#A8C686' }}>&quot;DATABASE_URL&quot;</span>]{'\n\n'}
<span style={{ color: '#87867F' }}>@app.post(&quot;/ask&quot;)</span>{'\n'}
<span style={{ color: '#F9D58B' }}>async def</span> <span style={{ color: '#9CB8D9' }}>ask</span>(q: str):{'\n'}
{'    '}<span style={{ color: '#87867F' }}># call your model here</span>{'\n'}
{'    '}<span style={{ color: '#F9D58B' }}>return</span> {'{'}<span style={{ color: '#A8C686' }}>&quot;answer&quot;</span>: ...{'}'}
                </code></pre>
                <div className={s.codeFoot}><span>{ai.domain}</span><span style={{ color: 'var(--green-light)' }}>● live</span></div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Infrastructure ---------- */}
      <section className="section section--flush-top">
        <div className="wrap stack" style={{ gap: 44 }}>
          <SectionHead eyebrow={infrastructure.eyebrow} title={infrastructure.title} lead={infrastructure.lead} />
          <FeatureGrid items={infrastructure.items} />
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="section section--tint" style={{ borderBottom: 0 }}>
        <div className="wrap stack" style={{ gap: 36, alignItems: 'center' }}>
          <SectionHead center eyebrow={pricing.eyebrow} title={pricing.title} lead={pricing.lead} />
          <TabbedPricing tabs={pricingTabs} />
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="section">
        <div className={`wrap ${s.faqLayout}`}>
          <Reveal className={s.faqIntro}>
            <span className="eyebrow">{faq.eyebrow}</span>
            <h2 className="h2">{faq.title}</h2>
            <p className="muted" style={{ lineHeight: 1.6 }}>
              Can&apos;t find what you need? <Link href="/contact" className="link-inline">Talk to our team</Link>.
            </p>
          </Reveal>
          <Reveal className={s.faqList} delay={80}><Faq items={faq.items} /></Reveal>
        </div>
      </section>

      <CtaBanner {...cta} />
    </>
  );
}
