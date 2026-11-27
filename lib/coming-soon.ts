import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPayload } from 'payload';
import config from '@payload-config';
import { getContent } from '@/lib/cms/get-content';

async function isStaff() {
  try {
    const payload = await getPayload({ config });
    const { user } = await payload.auth({ headers: await headers() });
    return user?.collection === 'users';
  } catch {
    return false;
  }
}

/**
 * On when ticked in the CMS, or forced by FORCE_COMING_SOON=true on the server
 * (used for a fresh live environment before anyone can sign in to the admin).
 */
export async function comingSoonEnabled() {
  if (process.env.FORCE_COMING_SOON === 'true') return true;
  return (await getContent('coming-soon')).enabled;
}

/**
 * While "Coming Soon → Enabled" is ticked in the CMS, send visitors to /coming-soon.
 * Staff signed in to the admin still see the site; returns true so it can show a notice.
 */
export async function comingSoonGate(): Promise<boolean> {
  if (!(await comingSoonEnabled())) return false;
  if (await isStaff()) return true;
  redirect('/coming-soon');
}

export { isStaff };

/** NOINDEX=true keeps an environment (staging) out of search engines. */
export const robots = process.env.NOINDEX === 'true' ? { index: false, follow: false } : undefined;
