import 'server-only';
import { cache } from 'react';
import { getPayload } from 'payload';
import config from '@payload-config';
import { PAGES, type PageSlug, type PageContent } from './pages';
import { fromCms } from './schema';

/**
 * Read a page's content from the CMS. Falls back to the defaults in /content
 * if the CMS hasn't been seeded or the database is unavailable, so the site never breaks.
 */
export const getContent = cache(async <S extends PageSlug>(slug: S): Promise<PageContent<S>> => {
  const defaults = PAGES[slug].defaults as PageContent<S>;
  try {
    const payload = await getPayload({ config });
    const doc = (await payload.findGlobal({ slug, depth: 1 })) as unknown as Record<string, unknown>;
    if (!doc?.updatedAt) return defaults; // never saved yet
    return fromCms(defaults as Record<string, unknown>, doc) as PageContent<S>;
  } catch (err) {
    console.error(`[cms] falling back to default content for "${slug}"`, err);
    return defaults;
  }
});
