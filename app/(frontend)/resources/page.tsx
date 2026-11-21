import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ButtonLink } from '@/components/ui';
import { ArticleFilter } from '@/components/resources/ArticleFilter';
import { NewsletterForm } from '@/components/resources/NewsletterForm';
import s from '@/components/resources/resources.module.css';

export const metadata = { title: 'Resources' };

export default async function ResourcesPage() {
  const resources = await getContent('resources');
  const { hero, articles, links, newsletter } = resources;

  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className={s.hero}>
        <div aria-hidden="true" className={s.heroGlow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pan" src={hero.backdrop} alt="" />
        </div>
        <div className={`wrap ${s.heroInner}`}>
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
          <div className={`enter ${s.heroMedia}`} style={{ ['--delay' as string]: '240ms' }}>
            <div className={`zoom ${s.heroImage}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.image.src} alt={hero.image.alt} />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Articles ---------- */}
      <section id="articles" className={s.articles}>
        <div className="wrap stack" style={{ gap: 32 }}>
          <ArticleFilter {...articles} />
        </div>
      </section>

      {/* ---------- Quick links ---------- */}
      <section className={s.links}>
        <Reveal stagger className={`wrap ${s.linkGrid}`}>
          {links.map((l) => (
            <Link key={l.title} href={l.link.href} className={`card card--hover card--pad ${s.linkCard}`}>
              <span className="icon-tile icon-tile--accent"><Icon name={l.icon} stroke="var(--accent)" /></span>
              <span className={s.linkTitle}>{l.title}</span>
              <span className={s.linkText}>{l.text}</span>
              <span className={`link-arrow ${s.linkCta}`}>{l.link.label}<Icon name="arrow" size={16} strokeWidth={2} /></span>
            </Link>
          ))}
        </Reveal>
      </section>

      {/* ---------- Newsletter ---------- */}
      <section className={s.newsletter}>
        <div className="wrap">
          <Reveal className={s.newsBox}>
            <div className={s.newsText}>
              <span className={s.newsTitle}>{newsletter.title}</span>
              <span className={s.newsSub}>{newsletter.text}</span>
            </div>
            <NewsletterForm
              emailLabel={newsletter.emailLabel}
              placeholder={newsletter.placeholder}
              submit={newsletter.submit}
              done={newsletter.done}
            />
          </Reveal>
        </div>
      </section>
    </>
  );
}
