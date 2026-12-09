import type { MetadataRoute } from 'next';
import { getArticles } from '@/lib/resources/articles';
import { ARTICLE_CATEGORIES } from '@/lib/resources/categories';
import { getDocs } from '@/lib/cms/docs';
import { LEGAL } from '@/content/legal';
import { SITE_URL } from '@/lib/resources/site';
import { buildOpen } from '@/lib/build/flags';

// Read from the CMS on request (builds have no database)
export const dynamic = 'force-dynamic';

/** Every public page: product pages, docs guides, Resources articles and their categories, legal pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = (path: string) => `${SITE_URL}${path}`;
  const pages: MetadataRoute.Sitemap = [
    { url: url('/'), changeFrequency: 'weekly', priority: 1 },
    ...(buildOpen() ? ['/geekie'] : []).map((p) => ({ url: url(p), changeFrequency: 'weekly' as const, priority: 0.9 })),
    ...['/launchpad', '/domains', '/premium-email', '/google-workspace', '/cloud-hosting'].map((p) => ({ url: url(p), changeFrequency: 'weekly' as const, priority: 0.9 })),
    { url: url('/resources'), changeFrequency: 'weekly', priority: 0.8 },
    { url: url('/docs'), changeFrequency: 'weekly', priority: 0.8 },
    ...['/about', '/contact', '/status'].map((p) => ({ url: url(p), changeFrequency: 'monthly' as const, priority: 0.5 })),
    ...Object.keys(LEGAL).map((s) => ({ url: url(`/legal/${s}`), changeFrequency: 'yearly' as const, priority: 0.2 })),
  ];
  try {
    const docs = await getDocs();
    pages.push(...docs.pages.map((p) => ({ url: url(`/docs/${p.slug}`), changeFrequency: 'monthly' as const, priority: 0.7 })));
  } catch {
    /* docs unavailable: leave them out this time */
  }
  const articles = await getArticles();
  const used = new Set(articles.map((a) => a.category));
  pages.push(
    ...ARTICLE_CATEGORIES.filter((c) => used.has(c.value)).map((c) => ({ url: url(`/resources?category=${c.value}`), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...articles.map((a) => ({
      url: url(`/resources/${a.slug}`),
      lastModified: new Date(a.updatedAt ?? a.reviewedAt ?? a.publishedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
      ...(a.image ? { images: [url(a.image.src)] } : {}),
    })),
  );
  return pages;
}
