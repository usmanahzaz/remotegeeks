import 'server-only';
import crypto from 'crypto';
import { cookies, headers } from 'next/headers';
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

/** Private preview link: /api/preview?key=PREVIEW_KEY sets this cookie so a browser can see the full site. */
export const PREVIEW_COOKIE = 'rg-preview';
export const previewToken = () => {
  const key = process.env.PREVIEW_KEY;
  return key && key.length >= 16 ? crypto.createHmac('sha256', key).update('rg-preview-v1').digest('base64url') : null;
};

async function hasPreview() {
  const token = previewToken();
  const got = (await cookies()).get(PREVIEW_COOKIE)?.value;
  return !!token && !!got && got.length === token.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(token));
}

/**
 * While "Coming Soon → Enabled" is ticked in the CMS, send visitors to /coming-soon.
 * Staff signed in to the admin, and browsers that opened the private preview link, still see the site;
 * returns 'staff' or 'preview' so the page can show a notice.
 */
export async function comingSoonGate(): Promise<false | 'staff' | 'preview'> {
  if (!(await comingSoonEnabled())) return false;
  if (await isStaff()) return 'staff';
  if (await hasPreview()) return 'preview';
  redirect('/coming-soon');
}

export { isStaff };

/** NOINDEX=true keeps an environment (staging) out of search engines. */
export const robots = process.env.NOINDEX === 'true' ? { index: false, follow: false } : undefined;
