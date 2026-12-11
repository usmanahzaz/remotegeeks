import Image from 'next/image';
import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, CheckList, ArrowLink, ButtonLink, CtaBanner } from '@/components/ui';
import { Faq, PlanGrid } from '@/components/interactive';
import { BrandLogo } from '@/components/launchpad/BrandLogo';
import { ArticleCard, toCard } from '@/components/resources/ArticleCard';
import { plansFor, toDisplay, type CatalogPlan } from '@/lib/billing/catalog';
import { getDomainPrices, getEmailPlanPrices, getWorkspacePlanPrices } from '@/lib/pricing/catalog';
import { formatUsd } from '@/lib/pricing/rules';
import { getArticles } from '@/lib/resources/articles';
import { TEMPLATES } from '@/lib/launchpad/templates';
import s from '@/components/home/home.module.css';
import bs from '@/components/build/build.module.css';
import { faqLd, organizationLd, pageMeta, serviceLd, websiteLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';
import type { Metadata } from 'next';
import { buildOpen } from '@/lib/build/flags';
import { build } from '@/content/build';
import { BuildHero, BuildKinds, BuildStack, BuildSteps, BuildPricing, BuildServicesHead } from '@/components/build/BuildSections';

export async function generateMetadata(): Promise<Metadata> {
  if (buildOpen()) return pageMeta({ title: build.meta.title, description: build.meta.description, path: '/', absoluteTitle: true });
  const site = await getContent('site-settings');
  return pageMeta({ title: `${site.name}: App Hosting, Domains and Business Email`, description: site.description, path: '/', absoluteTitle: true });
}

/** A price source that can't be read hides its price line instead of breaking the page. */
async function safe<T>(label: string, load: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await load();
  } catch (err) {
    console.error(`[home] ${label} unavailable`, err);
    return fallback;
  }
}

const lowest = (values: number[]) => (values.length ? Math.min(...values) : null);

export default async function HomePage() {
  const [site, home, launchpadPlans, domainPrices, emailPlans, workspacePlans, articles] = await Promise.all([
    getContent('site-settings'),
    getContent('home'),
    safe('Launchpad plans', () => plansFor('launchpad'), [] as CatalogPlan[]),
    safe('domain prices', getDomainPrices, []),
    safe('email prices', getEmailPlanPrices, []),
    safe('Google Workspace prices', getWorkspacePlanPrices, []),
    safe('articles', getArticles, []),
  ]);
  const { hero, products, templates, assistant, latest, pricing, faq, cta } = home;

  // "From" prices, each from the same place its own page reads it
  const com = domainPrices.find((d) => d.extension === '.com');
  const from: Record<string, number | null> = {
    launchpad: lowest(launchpadPlans.map((p) => p.monthlyPrice)),
    domains: com ? com.promo ?? com.register : null,
    email: lowest(emailPlans.map((p) => p.monthly)),
    workspace: lowest(workspacePlans.map((p) => p.monthly)),
  };
  const priceLine = (kind: string, text: string) => (from[kind] != null && text.includes('{price}') ? text.replace('{price}', formatUsd(from[kind])) : null);

  const plans = launchpadPlans.map((p) => toDisplay(p, 'month'));
  // RemoteGeeks Build home page (staging and local until it launches): the prompt box leads, other services follow
  const buildOn = buildOpen();
  const faqItems = buildOn ? build.faq : faq.items;
  const posts = articles.slice(0, Math.max(1, latest.count || 3)).map(toCard);

  return (
    <>
      <JsonLd
        items={[
          organizationLd(buildOn ? build.about : site.description),
          websiteLd(),
          ...(buildOn ? [serviceLd({ name: 'Geekie', description: build.meta.description, path: '/geekie', category: 'AI website and app builder' })] : []),
          faqLd(faqItems),
        ]}
      />

      {buildOn && (
        <>
          <BuildHero />
          <BuildKinds />
          <BuildStack />
          <BuildSteps />
          <BuildPricing />
        </>
      )}

      {/* ---------- Hero ---------- */}
      {!buildOn && <section className={s.hero}>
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
              <div className={s.shot}>
                <Image src={hero.image.src} alt={hero.image.alt} width={2880} height={1800} sizes="(max-width: 1240px) 100vw, 1100px" priority />
              </div>
            </div>
          </div>
        </div>
      </section>}

      {/* ---------- Products ---------- */}
      <section id="products" className={s.products}>
        <div className="wrap stack" style={{ gap: 48 }}>
          {buildOn ? <BuildServicesHead /> : <SectionHead eyebrow={products.eyebrow} title={products.title} lead={products.lead} />}
          {buildOn ? (
            // With the builder home: one light row, no pictures or prices (those live on each product's page)
            <Reveal stagger className={bs.services}>
              {products.items.map((p) => (
                <Link key={p.name} href={p.link.href} className={`card card--hover ${bs.service}`}>
                  <span className={bs.serviceLabel}>{p.name}</span>
                  <h3 className={bs.serviceTitle}>{p.title}</h3>
                  <span className="muted">{p.text}</span>
                  <span className={bs.serviceMore}>{p.link.label}<Icon name="arrow" size={14} strokeWidth={2} /></span>
                </Link>
              ))}
            </Reveal>
          ) : (
          <Reveal stagger className={s.productGrid}>
            {products.items.map((p) => {
              const price = buildOn ? null : priceLine(p.kind, p.price);
              return (
                <article key={p.name} className={`card card--hover ${s.product}`}>
                  <div className={s.productMedia}>
                    <Image src={p.image.src} alt={p.image.alt} fill sizes="(max-width: 1000px) 100vw, 560px" />
                  </div>
                  <div className={s.productBody}>
                    <span className={s.productLabel}>{p.name}</span>
                    <h3 className="h3">{p.title}</h3>
                    <p className="muted" style={{ lineHeight: 1.55 }}>{p.text}</p>
                    {!buildOn && <CheckList items={p.features} />}
                  </div>
                  <div className={s.productFoot}>
                    {price ? <span className={s.price}>{price}</span> : <span />}
                    <ArrowLink href={p.link.href}>{p.link.label}</ArrowLink>
                  </div>
                </article>
              );
            })}
          </Reveal>
          )}
        </div>
      </section>

      {/* ---------- Launchpad templates (from the catalogue the portal uses) ---------- */}
      {!buildOn && <section className="section section--tint" aria-labelledby="templates-title">
        <div className="wrap stack" style={{ gap: 40 }}>
          <Reveal className="section-head">
            <span className="eyebrow">{templates.eyebrow}</span>
            <h2 id="templates-title" className="h2">{templates.title}</h2>
            <p className="lead">{templates.lead}</p>
          </Reveal>
          <Reveal stagger className={s.templateGrid}>
            {TEMPLATES.map((t) => (
              <Link key={t.slug} href={t.guide} className={`card card--hover ${s.template}`}>
                <span className={s.templateLogo}><BrandLogo name={t.logo} size={26} /></span>
                <span className={s.templateText}>
                  <h3 className={s.templateName}>{t.name}</h3>
                  <span className="muted">{t.tagline}</span>
                </span>
                <span className={s.templateMore}>
                  {templates.guideLabel}
                  <Icon name="arrow" size={14} strokeWidth={2} />
                </span>
              </Link>
            ))}
          </Reveal>
          <div><ArrowLink href={templates.link.href}>{templates.link.label}</ArrowLink></div>
        </div>
      </section>}

      {/* ---------- AI assistant ---------- */}
      {!buildOn && <section className="section">
        <div className="wrap">
          <Reveal className={s.ai}>
            <div aria-hidden="true" className={s.aiBg}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="pan" src="/images/hero-bg.jpg" alt="" />
            </div>
            <div className={s.aiText}>
              <span className="eyebrow" style={{ color: 'var(--peach)' }}>{assistant.eyebrow}</span>
              <h2>{assistant.title}</h2>
              <p>{assistant.text}</p>
              <div style={{ marginTop: 6 }}><CheckList items={assistant.points} color="var(--peach)" /></div>
              <ButtonLink href={assistant.link.href} variant="white" arrow className={s.aiBtn}>{assistant.link.label}</ButtonLink>
            </div>
            <div className={s.aiShot}>
              <Image src={assistant.image.src} alt={assistant.image.alt} width={2080} height={1300} sizes="(max-width: 900px) 100vw, 560px" />
            </div>
          </Reveal>
        </div>
      </section>}

      {/* ---------- Latest articles from Resources ---------- */}
      {posts.length > 0 && (
        <section className="section section--flush-top" aria-labelledby="latest-title">
          <div className="wrap stack" style={{ gap: 40 }}>
            <div className={s.latestHead}>
              <Reveal className="section-head">
                <span className="eyebrow">{latest.eyebrow}</span>
                <h2 id="latest-title" className="h2">{latest.title}</h2>
                <p className="lead">{latest.lead}</p>
              </Reveal>
              <ButtonLink href={latest.link.href} variant="light" arrow>{latest.link.label}</ButtonLink>
            </div>
            <Reveal stagger className={s.latestGrid}>
              {posts.map((a) => <ArticleCard key={a.slug} article={a} minRead={latest.minRead} />)}
            </Reveal>
          </div>
        </section>
      )}

      {/* ---------- Pricing (the site menu links here; with the builder home, its own pricing has this id) ---------- */}
      {!buildOn && <section id="pricing" className="section section--tint" style={{ borderBottom: 0 }}>
        <div className="wrap stack" style={{ gap: 36, alignItems: 'center' }}>
          <SectionHead center eyebrow={pricing.eyebrow} title={pricing.title} lead={pricing.lead} />
          {plans.length > 0 && <PlanGrid plans={plans} />}
          <ArrowLink href={pricing.link.href}>{pricing.link.label}</ArrowLink>
          <nav aria-label="Other prices" className={s.otherPrices}>
            {pricing.others.map((l) => <Link key={l.href} href={l.href} className="link-inline">{l.label}</Link>)}
          </nav>
        </div>
      </section>}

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
          <Reveal className={s.faqList} delay={80}><Faq items={faqItems} /></Reveal>
        </div>
      </section>

      <CtaBanner {...(buildOn ? build.cta : cta)} />
    </>
  );
}
