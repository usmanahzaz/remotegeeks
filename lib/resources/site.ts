/** The public address of the site, for canonical links, sitemaps and structured data. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SERVER_URL || 'https://remotegeeks.com').replace(/\/$/, '');

export const absolute = (path: string) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`);

/** JSON for a <script type="application/ld+json">: "<" and "@" escaped so nothing in it can end the tag or be rewritten. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/@/g, '\\u0040');

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
