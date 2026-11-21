import { revalidatePath } from 'next/cache';

/**
 * Re-render pages after a CMS edit so the live site updates immediately.
 * Outside a Next.js request (e.g. the seed script) there is nothing to revalidate.
 */
export function revalidateSite(path: string, everything = false) {
  try {
    if (everything) revalidatePath('/', 'layout');
    else revalidatePath(path);
  } catch {
    /* not running inside Next.js */
  }
}
