import { getArticle } from '@/lib/resources/articles';
import { categoryLabel } from '@/lib/resources/categories';
import { comingSoonEnabled } from '@/lib/coming-soon';
import { SITE_URL } from '@/lib/resources/site';

export const dynamic = 'force-dynamic';

/** An article as plain Markdown, for AI tools and anyone who wants the source (listed in /llms.txt). */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await getArticle(slug);
  if (!a || (await comingSoonEnabled())) return new Response('Not found', { status: 404 });
  const url = `${SITE_URL}/resources/${a.slug}`;
  const head = [
    `# ${a.title}`,
    '',
    a.subtitle ? `> ${a.subtitle}\n` : '',
    `Source: ${url}`,
    `Category: ${categoryLabel(a.category)} · Published: ${a.publishedAt.slice(0, 10)}${a.updatedAt ? ` · Updated: ${a.updatedAt.slice(0, 10)}` : ''}${a.reviewedAt ? ` · Facts checked: ${a.reviewedAt.slice(0, 10)}` : ''}`,
    '',
  ].filter((l, i) => l !== '' || i !== 2);
  // Relative links and images become absolute so the text still works out of context
  const body = a.body.replace(/\]\((\/[^)\s]*)/g, `](${SITE_URL}$1`);
  return new Response(`${head.join('\n')}\n${body}\n`, {
    headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex', link: `<${url}>; rel="canonical"` },
  });
}
