import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDocs } from '@/lib/cms/docs';
import { DocsExplorer } from '@/components/docs/DocsExplorer';
import { absolute } from '@/lib/resources/site';
import { breadcrumbLd, pageMeta } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';

/** One guide at its own address, so it can be linked to, bookmarked and found by search engines. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = (await getDocs()).pages.find((p) => p.slug === slug);
  if (!page) return {};
  const description = page.lede.length < 90 ? `${page.lede} A step-by-step RemoteGeeks guide.` : page.lede;
  return pageMeta({ title: `${page.title} · Docs`, description, path: `/docs/${page.slug}` });
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const docs = await getDocs();
  if (!docs.pages.some((p) => p.slug === slug)) notFound();
  const page = docs.pages.find((p) => p.slug === slug)!;
  return (
    <>
      <JsonLd items={[
        { '@type': 'TechArticle', headline: page.title, description: page.lede, url: absolute(`/docs/${slug}`), inLanguage: 'en-GB', publisher: { '@type': 'Organization', name: 'RemoteGeeks', url: absolute('/') } },
        breadcrumbLd([['Home', '/'], ['Docs', '/docs'], [page.title, `/docs/${slug}`]]),
      ]} />
      <DocsExplorer content={docs} initial={slug} />
    </>
  );
}
