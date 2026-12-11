import { getArticles } from '@/lib/resources/articles';
import { ARTICLE_CATEGORIES } from '@/lib/resources/categories';
import { getDocs } from '@/lib/cms/docs';
import { comingSoonEnabled } from '@/lib/coming-soon';
import { SITE_URL } from '@/lib/resources/site';
import { buildOpen } from '@/lib/build/flags';

export const dynamic = 'force-dynamic';

/**
 * /llms.txt (llmstxt.org): a plain index of the docs and Resources articles for AI tools. Every article is also
 * available as Markdown at /resources/<slug>/markdown.
 */
export async function GET() {
  if (await comingSoonEnabled()) return new Response('Not found', { status: 404 });
  const [articles, docs] = await Promise.all([getArticles(), getDocs().catch(() => null)]);
  const lines = [
    '# RemoteGeeks',
    '',
    buildOpen()
      ? '> RemoteGeeks makes Geekie, an AI builder that turns a few sentences into a working website, app or dashboard, puts it online and hands over the code. RemoteGeeks also sells Launchpad app hosting (deploy from GitHub, a zip file, a template or an AI tool), domains, Premium Email and Google Workspace, all managed from one account.'
      : '> RemoteGeeks sells Launchpad app hosting (deploy from GitHub, a zip file, a template or an AI tool), domains, Premium Email and Google Workspace from one dashboard.',
    '',
    '## Documentation',
    '',
    ...(docs?.pages ?? []).map((p) => `- [${p.title}](${SITE_URL}/docs/${p.slug}): ${p.lede}`),
    '',
  ];
  for (const c of ARTICLE_CATEGORIES) {
    const list = articles.filter((a) => a.category === c.value);
    if (!list.length) continue;
    lines.push(`## ${c.label}`, '', ...list.map((a) => `- [${a.title}](${SITE_URL}/resources/${a.slug}/markdown): ${a.excerpt}`), '');
  }
  lines.push('## Products', '', ...(buildOpen() ? [`- [Geekie, the AI website and app builder](${SITE_URL}/geekie): describe it, Geekie builds it; plans and FAQ`] : []), `- [Launchpad plans](${SITE_URL}/launchpad#pricing)`, `- [Domains](${SITE_URL}/domains)`, `- [Premium Email](${SITE_URL}/premium-email)`, `- [Google Workspace](${SITE_URL}/google-workspace)`, `- [Cloud Hosting](${SITE_URL}/cloud-hosting)`, '');
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
