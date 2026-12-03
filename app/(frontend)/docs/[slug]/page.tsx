import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDocs } from '@/lib/cms/docs';
import { DocsExplorer } from '@/components/docs/DocsExplorer';

/** One guide at its own address, so it can be linked to, bookmarked and found by search engines. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = (await getDocs()).pages.find((p) => p.slug === slug);
  return page ? { title: `${page.title} · Docs`, description: page.lede } : {};
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const docs = await getDocs();
  if (!docs.pages.some((p) => p.slug === slug)) notFound();
  return <DocsExplorer content={docs} initial={slug} />;
}
