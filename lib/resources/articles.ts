import 'server-only';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import { loadArticleFiles } from './files';
import { isCategory, type ArticleCategory } from './categories';

/** An article as the site renders it, whether it came from the CMS or (CMS unavailable) from /content/articles. */
export type ArticleView = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: ArticleCategory;
  tags: string[];
  author: string;
  image: { src: string; alt: string; width: number; height: number } | null;
  body: string;
  seoTitle: string;
  seoDescription: string;
  canonical: string;
  featured: boolean;
  publishedAt: string;
  updatedAt: string | null;
  reviewedAt: string | null;
  readingTime: number;
  related: string[];
};

type MediaDoc = { url?: string; alt?: string; width?: number; height?: number; filename?: string; updatedAt?: string };
type ArticleDoc = {
  id: number | string;
  slug: string;
  title: string;
  subtitle?: string | null;
  excerpt?: string | null;
  category: string;
  tags?: string[] | null;
  author?: string | null;
  featuredImage?: MediaDoc | number | null;
  body: string;
  seo?: { title?: string | null; description?: string | null; canonical?: string | null } | null;
  featured?: boolean | null;
  publishedAt?: string | null;
  contentUpdatedAt?: string | null;
  reviewedAt?: string | null;
  readingTime?: number | null;
  relatedArticles?: ({ slug?: string } | number)[] | null;
  createdAt: string;
};

const relative = (url: string) => {
  const own = (process.env.NEXT_PUBLIC_SERVER_URL ?? '').replace(/\/$/, '');
  return own && url.startsWith(own) ? url.slice(own.length) : url;
};

/**
 * The image's address with its last change as a version (?v=…). A replaced cover keeps its file name, and browsers and
 * Cloudflare keep images for hours, so without a new address visitors would go on seeing the old picture.
 */
const versioned = (img: MediaDoc) => {
  const src = relative(img.url!);
  const t = img.updatedAt ? Date.parse(img.updatedAt) : NaN;
  return Number.isNaN(t) ? src : `${src}${src.includes('?') ? '&' : '?'}v=${t.toString(36)}`;
};

function fromDoc(d: ArticleDoc): ArticleView {
  const img = d.featuredImage && typeof d.featuredImage === 'object' && d.featuredImage.url ? d.featuredImage : null;
  return {
    id: String(d.id),
    slug: d.slug,
    title: d.title,
    subtitle: d.subtitle ?? '',
    excerpt: d.excerpt ?? '',
    category: isCategory(d.category) ? d.category : 'getting-started',
    tags: d.tags ?? [],
    author: d.author || 'RemoteGeeks Editorial Team',
    image: img ? { src: versioned(img), alt: img.alt ?? '', width: img.width ?? 1600, height: img.height ?? 900 } : null,
    body: d.body,
    seoTitle: d.seo?.title || d.title,
    seoDescription: d.seo?.description || d.excerpt || '',
    canonical: d.seo?.canonical ?? '',
    featured: !!d.featured,
    publishedAt: d.publishedAt ?? d.createdAt,
    updatedAt: d.contentUpdatedAt ?? null,
    reviewedAt: d.reviewedAt ?? null,
    readingTime: d.readingTime ?? 1,
    related: (d.relatedArticles ?? []).flatMap((r) => (typeof r === 'object' && r?.slug ? [r.slug] : [])),
  };
}

function fromFiles(): ArticleView[] {
  return loadArticleFiles().map((a) => ({
    id: a.slug,
    slug: a.slug,
    title: a.title,
    subtitle: a.subtitle,
    excerpt: a.excerpt,
    category: a.category,
    tags: a.tags,
    author: a.author || 'RemoteGeeks Editorial Team',
    image: a.image ? { src: a.image, alt: a.imageAlt, width: 1600, height: 900 } : null,
    body: a.body,
    seoTitle: a.seoTitle || a.title,
    seoDescription: a.seoDescription || a.excerpt,
    canonical: '',
    featured: a.featured,
    publishedAt: a.publishedAt,
    updatedAt: a.updatedAt !== a.publishedAt ? a.updatedAt : null,
    reviewedAt: a.reviewedAt,
    readingTime: Math.max(1, Math.round(a.body.split(/\s+/).length / 220)),
    related: a.related,
  }));
}

/**
 * Every published article, newest first. Falls back to the built-in Markdown files if the CMS can't be read or has
 * none yet (before the first seed), so /resources is never empty.
 */
export const getArticles = cache(async (): Promise<ArticleView[]> => {
  try {
    const payload = await getPayload({ config });
    const { docs } = await payload.find({
      collection: 'articles',
      where: { status: { equals: 'published' } },
      sort: '-publishedAt',
      limit: 500,
      depth: 1,
      overrideAccess: false,
    });
    if (docs.length) {
      const list = (docs as unknown as ArticleDoc[]).map(fromDoc);
      // Same day: keep a stable order by title
      return list.sort((a, b) => b.publishedAt.slice(0, 10).localeCompare(a.publishedAt.slice(0, 10)) || a.title.localeCompare(b.title));
    }
    // Articles exist but none is published: that is the admin's choice, not a reason to show the built-in ones
    if ((await payload.count({ collection: 'articles', overrideAccess: true })).totalDocs > 0) return [];
  } catch (err) {
    console.error('[resources] falling back to the built-in articles', err);
  }
  return fromFiles();
});

export async function getArticle(slug: string) {
  return (await getArticles()).find((a) => a.slug === slug) ?? null;
}

/** Up to `n` related articles: the chosen ones first, then the same category, then anything else. */
export function relatedTo(article: ArticleView, all: ArticleView[], n = 3) {
  const out: ArticleView[] = [];
  const add = (a?: ArticleView) => a && a.slug !== article.slug && !out.includes(a) && out.length < n && out.push(a);
  article.related.forEach((s) => add(all.find((a) => a.slug === s)));
  all.filter((a) => a.category === article.category).forEach(add);
  all.forEach(add);
  return out;
}

/** Fill keys missing from content saved in the CMS (added after it was saved) with the defaults. */
export function withDefaults<T>(saved: unknown, defaults: T): T {
  if (Array.isArray(defaults)) return (Array.isArray(saved) && saved.length ? saved : defaults) as T;
  if (defaults && typeof defaults === 'object') {
    const s = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = { ...s };
    for (const [k, v] of Object.entries(defaults)) out[k] = withDefaults(s[k], v);
    return out as T;
  }
  return (saved === undefined || saved === null || saved === '' ? defaults : saved) as T;
}
