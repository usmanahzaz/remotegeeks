import type { Metadata } from 'next';
import { withBrand } from '@/lib/seo';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent } from '@/lib/cms/get-content';
import { resources as defaults } from '@/content/resources';
import { getArticle, getArticles, relatedTo, withDefaults } from '@/lib/resources/articles';
import { categoryInfo, categoryLabel } from '@/lib/resources/categories';
import { renderMarkdown } from '@/lib/resources/markdown';
import { SITE_URL, absolute, formatDate, jsonLd } from '@/lib/resources/site';
import { Icon } from '@/components/Icon';
import { ArticleCard, toCard } from '@/components/resources/ArticleCard';
import { ArticleEnhancements } from '@/components/resources/ArticleEnhancements';
import { ArticleFeedback } from '@/components/resources/ArticleFeedback';
import { CopyLinkButton } from '@/components/resources/CopyLinkButton';
import { NewsletterForm } from '@/components/resources/NewsletterForm';
import s from '@/components/resources/article.module.css';
import rs from '@/components/resources/resources.module.css';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const a = await getArticle(slug);
  if (!a) return {};
  const url = absolute(`/resources/${a.slug}`);
  const images = a.image ? [{ url: absolute(a.image.src), width: a.image.width, height: a.image.height, alt: a.image.alt }] : [];
  return {
    title: { absolute: withBrand(a.seoTitle) },
    description: a.seoDescription,
    keywords: a.tags,
    authors: [{ name: a.author }],
    alternates: { canonical: a.canonical || url },
    openGraph: {
      type: 'article',
      url,
      siteName: 'RemoteGeeks',
      title: a.seoTitle,
      description: a.seoDescription,
      publishedTime: a.publishedAt,
      modifiedTime: a.updatedAt ?? a.publishedAt,
      section: categoryLabel(a.category),
      tags: a.tags,
      images,
    },
    twitter: { card: 'summary_large_image', title: a.seoTitle, description: a.seoDescription, images: images.map((i) => i.url) },
  };
}

export default async function ArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const all = await getArticles();
  const a = all.find((x) => x.slug === slug);
  if (!a) notFound();

  const content = withDefaults(await getContent('resources'), defaults);
  const { article: t, newsletter } = content;
  const cat = categoryInfo(a.category);
  const { html, toc, faq } = renderMarkdown(a.body);
  const related = relatedTo(a, all, 3);

  // Previous / next within the category (newest first), or across all articles when the category has only this one
  const seq = all.filter((x) => x.category === a.category).length > 1 ? all.filter((x) => x.category === a.category) : all;
  const at = seq.findIndex((x) => x.slug === a.slug);
  const prev = at > 0 ? seq[at - 1] : null;
  const next = at < seq.length - 1 ? seq[at + 1] : null;

  const url = `${SITE_URL}/resources/${a.slug}`;
  const updated = a.updatedAt && a.updatedAt.slice(0, 10) !== a.publishedAt.slice(0, 10) ? a.updatedAt : null;
  const share = [
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
    { label: 'X', href: `https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(a.title)}` },
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
  ];

  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': a.category === 'tutorials' ? 'TechArticle' : 'Article',
        '@id': `${url}#article`,
        headline: a.title,
        description: a.seoDescription,
        url,
        mainEntityOfPage: url,
        image: a.image ? [absolute(a.image.src)] : undefined,
        datePublished: a.publishedAt,
        dateModified: updated ?? a.reviewedAt ?? a.publishedAt,
        articleSection: categoryLabel(a.category),
        keywords: a.tags.join(', '),
        timeRequired: `PT${a.readingTime}M`,
        inLanguage: 'en-GB',
        author: a.author === 'RemoteGeeks Editorial Team' ? { '@type': 'Organization', name: a.author, url: SITE_URL } : { '@type': 'Person', name: a.author },
        publisher: { '@type': 'Organization', name: 'RemoteGeeks', url: SITE_URL, logo: { '@type': 'ImageObject', url: absolute('/images/logo.png') } },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.breadcrumbHome, item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: t.breadcrumbRoot, item: `${SITE_URL}/resources` },
          { '@type': 'ListItem', position: 3, name: categoryLabel(a.category), item: `${SITE_URL}/resources?category=${a.category}` },
          { '@type': 'ListItem', position: 4, name: a.title, item: url },
        ],
      },
      ...(faq.length
        ? [{ '@type': 'FAQPage', '@id': `${url}#faq`, mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) }]
        : []),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />
      <article className={s.page}>
        {/* ---------- Header ---------- */}
        <header className={s.head}>
          <div className={`wrap ${s.headInner}`}>
            <nav aria-label="Breadcrumb" className={s.crumbs}>
              <ol>
                <li><Link href="/">{t.breadcrumbHome}</Link></li>
                <li><Link href="/resources">{t.breadcrumbRoot}</Link></li>
                <li><Link href={`/resources?category=${a.category}#articles`}>{categoryLabel(a.category)}</Link></li>
                <li aria-current="page"><span>{a.title}</span></li>
              </ol>
            </nav>
            <Link href={`/resources?category=${a.category}#articles`} className={s.category}>{categoryLabel(a.category)}</Link>
            <h1 className={s.title}>{a.title}</h1>
            {a.subtitle ? <p className={s.subtitle}>{a.subtitle}</p> : null}
            <ul className={s.meta}>
              <li>{t.byline} <strong>{a.author}</strong></li>
              <li>{t.published} <time dateTime={a.publishedAt.slice(0, 10)}>{formatDate(a.publishedAt)}</time></li>
              {updated ? <li>{t.updated} <time dateTime={updated.slice(0, 10)}>{formatDate(updated)}</time></li> : null}
              {a.reviewedAt ? <li>{t.reviewed} <time dateTime={a.reviewedAt.slice(0, 10)}>{formatDate(a.reviewedAt)}</time></li> : null}
              <li>{a.readingTime} {t.minRead}</li>
            </ul>
          </div>
          {a.image ? (
            <div className={`wrap ${s.heroWrap}`}>
              <div className={s.hero}>
                <Image src={a.image.src} alt={a.image.alt} width={a.image.width} height={a.image.height} sizes="(max-width: 1200px) 100vw, 1136px" priority />
              </div>
            </div>
          ) : null}
        </header>

        {/* ---------- Body with table of contents ---------- */}
        <div className={`wrap ${s.layout}`}>
          {toc.length > 2 ? (
            <aside className={s.tocCol}>
              <details className={s.tocMobile}>
                <summary>{t.tocTitle}</summary>
                <ol>{toc.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.label}</a></li>)}</ol>
              </details>
              <nav aria-label={t.tocTitle} className={s.toc}>
                <span className={s.tocTitle}>{t.tocTitle}</span>
                <ol>{toc.map((h) => <li key={h.id}><a href={`#${h.id}`} data-toc={h.id}>{h.label}</a></li>)}</ol>
              </nav>
            </aside>
          ) : null}

          <div className={s.main}>
            <div id="article-body" className={s.prose} dangerouslySetInnerHTML={{ __html: html }} />

            {a.tags.length ? (
              <ul className={s.tags} aria-label="Tags">
                {a.tags.map((tag) => <li key={tag}><Link href={`/resources?q=${encodeURIComponent(tag)}#articles`}>#{tag}</Link></li>)}
              </ul>
            ) : null}

            {cat ? (
              <aside className={s.cta} aria-label={cat.cta.title}>
                <div>
                  <strong>{cat.cta.title}</strong>
                  <span>{cat.cta.text}</span>
                </div>
                <Link href={cat.cta.href} className="btn btn--accent">{cat.cta.label}<Icon name="arrow" size={16} strokeWidth={2} className="arrow" /></Link>
              </aside>
            ) : null}

            <div className={s.actions}>
              <div className={s.share}>
                <span>{t.shareTitle}</span>
                {share.map((x) => (
                  <a key={x.label} href={x.href} target="_blank" rel="noopener noreferrer" className={s.shareLink}>{x.label}<span className="sr-only"> (opens in a new tab)</span></a>
                ))}
                <CopyLinkButton url={url} label={t.copyLink} done={t.copied} className={s.shareLink} />
              </div>
              <ArticleFeedback slug={a.slug} question={t.feedbackQuestion} yes={t.feedbackYes} no={t.feedbackNo} thanks={t.feedbackThanks} support={t.support} />
            </div>

            {prev || next ? (
              <nav className={s.pager} aria-label="More articles">
                {prev ? (
                  <Link href={`/resources/${prev.slug}`} rel="prev" className={`card card--hover ${s.pagerLink}`}>
                    <span>← {t.previous}</span><strong>{prev.title}</strong>
                  </Link>
                ) : <span />}
                {next ? (
                  <Link href={`/resources/${next.slug}`} rel="next" className={`card card--hover ${s.pagerLink} ${s.pagerNext}`}>
                    <span>{t.next} →</span><strong>{next.title}</strong>
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
        </div>
      </article>

      {related.length ? (
        <section className={s.related} aria-labelledby="related-title">
          <div className="wrap stack" style={{ gap: 28 }}>
            <h2 id="related-title" className="h2">{t.relatedTitle}</h2>
            <div className={rs.grid}>
              {related.map((r) => <ArticleCard key={r.slug} article={toCard(r)} minRead={t.minRead} />)}
            </div>
          </div>
        </section>
      ) : null}

      <section className={rs.newsletter}>
        <div className="wrap">
          <div className={rs.newsBox}>
            <div className={rs.newsText}>
              <h2 className={rs.newsTitle}>{newsletter.title}</h2>
              <span className={rs.newsSub}>{newsletter.text}</span>
            </div>
            <NewsletterForm {...newsletter} placeholder={newsletter.placeholder.includes('@') ? defaults.newsletter.placeholder : newsletter.placeholder} source={`/resources/${a.slug}`} />
          </div>
        </div>
      </section>

      <ArticleEnhancements copied={t.copied} />
    </>
  );
}
