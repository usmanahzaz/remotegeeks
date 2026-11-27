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
 * While "Coming Soon → Enabled" is ticked in the CMS, send visitors to /coming-soon.
 * Staff signed in to the admin still see the site; returns true so it can show a notice.
 */
export async function comingSoonGate(): Promise<boolean> {
  const cs = await getContent('coming-soon');
  if (!cs.enabled) return false;
  if (await isStaff()) return true;
  redirect('/coming-soon');
}

export { isStaff };
