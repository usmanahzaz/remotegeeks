import 'server-only';
import { docs as defaults } from '@/content/docs';
import { getContent } from './get-content';

/** The docs as saved in the CMS; the built-in guides when the CMS has none (never an empty docs page). */
export async function getDocs() {
  const saved = await getContent('docs');
  return saved.pages?.length && saved.nav?.length ? saved : defaults;
}
