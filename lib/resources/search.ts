import { categoryLabel } from './categories';

type Searchable = { title: string; excerpt: string; tags: string[]; category: string; body: string };

/**
 * Rank articles for a search. Every word must appear somewhere; a hit in the title counts most, then tags, the
 * excerpt and the category, then the body.
 */
export function searchArticles<T extends Searchable>(items: T[], query: string): T[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}.+#-]/gu, ''))
    .filter((w) => w.length > 1)
    .slice(0, 8);
  if (!words.length) return items;
  const scored = items.flatMap((a) => {
    const title = a.title.toLowerCase();
    const tags = a.tags.join(' ').toLowerCase();
    const meta = `${a.excerpt} ${categoryLabel(a.category)}`.toLowerCase();
    const body = a.body.toLowerCase();
    let score = 0;
    for (const w of words) {
      const s = (title.includes(w) ? 8 : 0) + (tags.includes(w) ? 5 : 0) + (meta.includes(w) ? 3 : 0) + Math.min(body.split(w).length - 1, 10) * 0.3;
      if (!s) return [];
      score += s;
    }
    return [{ a, score }];
  });
  return scored.sort((x, y) => y.score - x.score).map((x) => x.a);
}
