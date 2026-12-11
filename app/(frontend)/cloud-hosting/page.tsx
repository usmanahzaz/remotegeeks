import type { Metadata } from 'next';
import { getContent } from '@/lib/cms/get-content';
import { type InfraExtra } from '@/content/cloud-hosting';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { SectionHead, ButtonLink, CtaBanner } from '@/components/ui';
import { PlanGrid } from '@/components/interactive';
import { plansFor, toDisplay } from '@/lib/billing/catalog';
import { ServiceCanvas } from '@/components/hosting/ServiceCanvas';
import { ShowcaseCard, FaqSection } from '@/components/hosting/sections';
import s from '@/components/hosting/hosting.module.css';
import { breadcrumbLd, faqLd, pageMeta, seoTitle, serviceLd } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

const CLOUD_DESCRIPTION = 'Push code from GitHub and get a live, SSL-secured URL. Apps, containers, databases and AI workloads side by side in one project, without the ops work.';

export async function generateMetadata(): Promise<Metadata> {
  const cloudHosting = await getContent('cloud-hosting');
  return pageMeta({ title: seoTitle(cloudHosting.meta.title, 'Cloud Hosting: Deploy Apps, Containers and Databases'), description: CLOUD_DESCRIPTION, path: '/cloud-hosting' });
}

function Extra({ extra }: { extra: InfraExtra }) {
  switch (extra.kind) {
    case 'code':
      return <pre className={`${s.extra} ${s.code}`}><code>{extra.code}</code></pre>;
    case 'chips':
      return <span className={`${s.extra} ${s.chips}`}>{extra.chips.map((c) => <span key={c}>{c}</span>)}</span>;
    case 'domain':
      return <span className={`${s.extra} ${s.domainBox}`}><span>{extra.domain}</span><span className={s.green}>{extra.status}</span></span>;
    case 'instances':
      return (
        <span className={`${s.extra} ${s.instances}`}>
          {extra.label}
          <span aria-label={`${extra.active} of ${extra.total}`} role="img">
            {Array.from({ length: extra.total }, (_, i) => <i key={i} className={i >= extra.active ? s.empty : undefined} />)}
          </span>
        </span>
      );
  }
}

export default async function CloudHostingPage() {
  const cloudHosting = await getContent('cloud-hosting');
  const cloudPlans = await plansFor('cloud');
  const { hero, canvas, github, languages, infrastructure, pricing, faq, cta } = cloudHosting;

  return (
    <>
      <JsonLd items={[serviceLd({ name: 'Cloud Hosting', description: CLOUD_DESCRIPTION, path: '/cloud-hosting', category: 'Managed cloud hosting' }), breadcrumbLd([['Home', '/'], ['Cloud Hosting', '/cloud-hosting']]), faqLd(faq.items)]} />
      {/* ---------- Hero ---------- */}
      <section className={s.cloudHero}>
        <div className={`wrap ${s.cloudHeroText}`}>
          <span className="eyebrow enter">{hero.eyebrow}</span>
          <h1 className={`enter ${s.cloudTitle}`} style={{ ['--delay' as string]: '80ms' }}>
            {hero.title} <span className="serif-accent">{hero.titleAccent}</span>
          </h1>
          <p className={`enter ${s.cloudLead}`} style={{ ['--delay' as string]: '160ms' }}>{hero.lead}</p>
          <div className={`enter ${s.cloudCtas}`} style={{ ['--delay' as string]: '160ms' }}>
            <ButtonLink href={hero.primary.href} arrow>{hero.primary.label}</ButtonLink>
            <ButtonLink href={hero.secondary.href} variant="light">{hero.secondary.label}</ButtonLink>
          </div>
        </div>
        <div className={`wrap ${s.cloudStageWrap}`}>
          <div className={s.cloudStage}>
            <div aria-hidden="true" className={s.stageBg}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/cloud-blocks.jpg" alt="" />
            </div>
            <div className={`enter ${s.cloudStageInner}`} style={{ ['--delay' as string]: '260ms' }}>
              <ServiceCanvas canvas={cloudHosting.canvas} />
            </div>
          </div>
          <p className={s.canvasHint}>{canvas.hint}</p>
        </div>
      </section>

      {/* ---------- GitHub + languages ---------- */}
      <section className="section">
        <Reveal stagger className={`wrap ${s.showcaseGrid}`}>
          <ShowcaseCard icon={github.icon} label={github.label} title={github.title} text={github.text}>
            <div className={s.list}>
              {github.commits.map((c) => (
                <div key={c.sha} className={`${s.row} ${s.commitRow}`}>
                  <span className={s.commitDot} />
                  <span>{c.message}</span>
                  <span className={s.mono12}>{c.sha}</span>
                </div>
              ))}
            </div>
          </ShowcaseCard>
          <ShowcaseCard icon={languages.icon} label={languages.label} title={languages.title} text={languages.text}>
            <div className={s.langs}>
              {languages.items.map((l) => (
                <span key={l.label} className={s.lang}><span className={s.monoTile}>{l.mono}</span>{l.label}</span>
              ))}
            </div>
          </ShowcaseCard>
        </Reveal>
      </section>

      {/* ---------- Infrastructure ---------- */}
      <section className="section section--tint">
        <div className={`wrap ${s.stackGap}`}>
          <SectionHead eyebrow={infrastructure.eyebrow} title={infrastructure.title} />
          <Reveal stagger className="grid-auto">
            {infrastructure.items.map((f) => (
              <div key={f.title} className={`card card--hover card--pad feature-card ${s.infraCard}`}>
                <span className="icon-tile"><Icon name={f.icon} stroke="var(--ink)" /></span>
                <span className={`feature-card__title ${s.infraTitle}`}>{f.title}</span>
                <span className="feature-card__text">{f.text}</span>
                <Extra extra={f.extra} />
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Pricing ---------- */}
      <section id="pricing" className="section">
        <div className={`wrap ${s.stackCenter}`}>
          <SectionHead center eyebrow={pricing.eyebrow} title={pricing.title} lead={pricing.lead} />
          <Reveal style={{ width: '100%' }}><PlanGrid plans={cloudPlans.map((p) => toDisplay(p, 'month', { month: pricing.unit }))} /></Reveal>
        </div>
      </section>

      <FaqSection {...faq} />

      <CtaBanner {...cta} />
    </>
  );
}
