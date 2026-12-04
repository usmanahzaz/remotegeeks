import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';

// Depends on the address it is served from
export const dynamic = 'force-dynamic';

const LIVE_HOSTS = new Set(['remotegeeks.com', 'www.remotegeeks.com']);

/**
 * The live site: everything public may be indexed, the customer portal, CMS admin and API may not, and
 * search engines are pointed at the sitemap. Any other address (staging, previews, local) asks not to be indexed.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = ((await headers()).get('host') ?? '').toLowerCase().replace(/:\d+$/, '');
  if (!LIVE_HOSTS.has(host)) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/panel', '/admin', '/api'] },
    sitemap: 'https://remotegeeks.com/sitemap.xml',
    host: 'https://remotegeeks.com',
  };
}
