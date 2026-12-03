import type { Metadata } from 'next';
import Link from 'next/link';
import { getContent } from '@/lib/cms/get-content';
import { resources as defaults } from '@/content/resources';
import { getArticles, withDefaults } from '@/lib/resources/articles';
import { ARTICLE_CATEGORIES, categoryInfo, isCategory } from '@/lib/resources/categories';
import { searchArticles } from '@/lib/resources/search';
import { SITE_URL, absolute, jsonLd } from '@/lib/resources/site';
import { Icon } from '@/components/Icon';
import { Reveal } from '@/components/Reveal';
import { ArticleCard, toCard } from '@/components/resources/ArticleCard';
import { NewsletterForm } from '@/components/resources/NewsletterForm';
import s from '@/components/resources/resources.module.css';

const PER_PAGE = 9;

type Search = Promise<{ q?: string | string[]; category?: string | string[]; page?: string | string[] }>;
const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? '';

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const sp = await searchParams;
  const cat = categoryInfo(one(sp.category));
  const q = one(sp.q).trim();
  const title = cat ? `${cat.label} · Resources` : 'Resources: hosting guides and tutorials';
  const description = cat
    ? `${cat.description} Practical, step-by-step articles from RemoteGeeks.`
    : 'Practical guides and tutorials on deploying apps, cloud hosting, security, DNS, domains and business email, from the team behind RemoteGeeks.';
  const path = cat ? `/resources?category=${cat.value}` : '/resources';
  return {
    title,
    description,
    alternates: { canonical: absolute(path) },
    robots: q || Number(one(sp.page)) > 1 ? { index: false, follow: true } : undefined,
    openGraph: { type: 'website', url: absolute(path), title, description, siteName: 'RemoteGeeks', images: [{ url: absolute('/images/resources.jpg') }] },
    twitter: { card: 'summary_large_image', title, description, images: [absolute('/images/resources.jpg')] },
  };
}

export default async function ResourcesPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const content = withDefaults(await getContent('resources'), defaults);
  const { hero, featured, tutorials, articles: lib, links, newsletter, article: labels } = content;
  const all = await getArticles();

  const q = one(sp.q).trim().slice(0, 100);
  const category = isCategory(one(sp.category)) ? one(sp.category) : '';
  const filtering = !!(q || category);
  const inCategory = category ? all.filter((a) => a.category === category) : all;
  const results = q ? searchArticles(inCategory, q) : inCategory;
  const pages = Math.max(1, Math.ceil(results.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(one(sp.page), 10) || 1));
  const shown = results.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const showcase = !filtering && page === 1;

  // Featured: the ticked ones (topic order, so the platform basics lead), topped up with the newest if fewer than three
  const order = (c: string) => ARTICLE_CATEGORIES.findIndex((x) => x.value === c);
  const picked = all.filter((a) => a.featured).sort((a, b) => order(a.category) - order(b.category));
  const featuredList = [...picked, ...all.filter((a) => !a.featured)].slice(0, 3);
  const tutorialList = all.filter((a) => a.category === 'tutorials').slice(0, 4);
  const counts = new Map(ARTICLE_CATEGORIES.map((c) => [c.value, all.filter((a) => a.category === c.value).length]));

  const href = (o: { category?: string; q?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (o.category) p.set('category', o.category);
    if (o.q) p.set('q', o.q);
    if (o.page && o.page > 1) p.set('page', String(o.page));
    const qs = p.toString();
    return `/resources${qs ? `?${qs}` : ''}#articles`;
  };

  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'RemoteGeeks Resources',
        url: `${SITE_URL}/resources`,
        description: hero.lead,
        isPartOf: { '@type': 'WebSite', name: 'RemoteGeeks', url: SITE_URL },
        mainEntity: { '@type': 'ItemList', itemListElement: all.slice(0, 30).map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}/resources/${a.slug}`, name: a.title })) },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: labels.breadcrumbHome, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: labels.breadcrumbRoot, item: `${SITE_URL}/resources` },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />

      {/* ---------- Hero with search ---------- */}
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
            <form role="search" action="/resources#articles" method="get" className={`enter ${s.search}`} style={{ ['--delay' as string]: '200ms' }}>
              <label className={s.searchField}>
                <span className="sr-only">{hero.searchLabel}</span>
                <Icon name="search" size={18} stroke="var(--muted)" />
                <input type="search" name="q" defaultValue={q} placeholder={hero.searchPlaceholder} maxLength={100} autoComplete="off" enterKeyHint="search" />
              </label>
              {category ? <input type="hidden" name="category" value={category} /> : null}
              <button type="submit" className="btn btn--dark">{hero.searchSubmit}</button>
            </form>
          </div>
          <div className={`enter ${s.heroMedia}`} style={{ ['--delay' as string]: '240ms' }}>
            <div className={`zoom ${s.heroImage}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hero.image.src} alt={hero.image.alt} width={1200} height={900} fetchPriority="high" />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Featured ---------- */}
      {showcase && featuredList.length ? (
        <section className={s.featured} aria-labelledby="featured-title">
          <div className="wrap stack" style={{ gap: 28 }}>
            <div className="section-head">
              <span className="eyebrow">{featured.eyebrow}</span>
              <h2 id="featured-title" className="h2">{featured.title}</h2>
            </div>
            <div className={s.featuredGrid}>
              {featuredList.map((a, i) => (
                <ArticleCard key={a.slug} article={toCard(a)} minRead={labels.minRead} large={i === 0} priority={i === 0} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------- Tutorials ---------- */}
      {showcase && tutorialList.length ? (
        <section className={s.tutorials} aria-labelledby="tutorials-title">
          <div className="wrap stack" style={{ gap: 28 }}>
            <div className={s.rowHead}>
              <div className="section-head">
                <span className="eyebrow">{tutorials.eyebrow}</span>
                <h2 id="tutorials-title" className="h2">{tutorials.title}</h2>
              </div>
              <Link href={href({ category: 'tutorials' })} className="link-arrow">
                {tutorials.linkLabel}
                <Icon name="arrow" size={16} strokeWidth={2} />
              </Link>
            </div>
            <ul className={s.tutorialList}>
              {tutorialList.map((a, i) => (
                <li key={a.slug}>
                  <Link href={`/resources/${a.slug}`} className={`card card--hover ${s.tutorial}`}>
                    <span className={s.tutorialNum} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                    <span className={s.tutorialTitle}>{a.title}</span>
                    <span className={s.tutorialText}>{a.excerpt}</span>
                    <span className={s.tutorialMeta}>{a.readingTime} {labels.minRead}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {/* ---------- Library: filters, results, pagination ---------- */}
      <section id="articles" className={s.articles} aria-labelledby="library-title">
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className={s.articlesHead}>
            <div className="section-head">
              <span className="eyebrow">{lib.eyebrow}</span>
              <h2 id="library-title" className="h2">
                {q ? <>{lib.resultsFor} “{q}”</> : category ? categoryInfo(category)?.label : lib.title}
              </h2>
              {category && !q ? <p className={s.catLead}>{categoryInfo(category)?.description}</p> : null}
            </div>
            {q ? (
              <Link href={href({ category })} className="btn btn--light btn--sm">{lib.clearSearch}</Link>
            ) : null}
          </div>

          <nav aria-label={lib.filterLabel} className={s.chips}>
            <Link href={href({ q })} className={s.chip} aria-current={!category ? 'page' : undefined}>
              {lib.allLabel} <span>{all.length}</span>
            </Link>
            {ARTICLE_CATEGORIES.filter((c) => counts.get(c.value)).map((c) => (
              <Link key={c.value} href={href({ category: c.value, q })} className={s.chip} aria-current={category === c.value ? 'page' : undefined}>
                {c.label} <span>{counts.get(c.value)}</span>
              </Link>
            ))}
          </nav>

          <p className="sr-only" aria-live="polite">{results.length} articles</p>
          {shown.length ? (
            <div className={s.grid}>
              {shown.map((a) => (
                <ArticleCard key={a.slug} article={toCard(a)} minRead={labels.minRead} />
              ))}
            </div>
          ) : (
            <div className={s.empty}>
              <strong>{q ? lib.noResultsTitle : lib.emptyTitle}</strong>
              <span>{q ? lib.noResultsText : lib.emptyText}</span>
              <Link href="/resources#articles" className="link-arrow">{lib.allLabel}<Icon name="arrow" size={16} strokeWidth={2} /></Link>
            </div>
          )}

          {pages > 1 ? (
            <nav aria-label={lib.pagesLabel} className={s.pager}>
              {page > 1 ? <Link href={href({ category, q, page: page - 1 })} rel="prev" className="btn btn--light btn--sm">{lib.previous}</Link> : <span />}
              <ol>
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <li key={n}>
                    <Link href={href({ category, q, page: n })} aria-current={n === page ? 'page' : undefined} aria-label={`${lib.pagesLabel} ${n}`}>{n}</Link>
                  </li>
                ))}
              </ol>
              {page < pages ? <Link href={href({ category, q, page: page + 1 })} rel="next" className="btn btn--light btn--sm">{lib.next}</Link> : <span />}
            </nav>
          ) : null}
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
              <h2 className={s.newsTitle}>{newsletter.title}</h2>
              <span className={s.newsSub}>{newsletter.text}</span>
            </div>
            <NewsletterForm {...newsletter} placeholder={newsletter.placeholder.includes('@') ? defaults.newsletter.placeholder : newsletter.placeholder} source="/resources" />
          </Reveal>
        </div>
      </section>
    </>
  );
}
