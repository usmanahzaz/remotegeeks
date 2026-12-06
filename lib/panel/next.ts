/**
 * Where sign-in may send the customer afterwards: a portal page, or the GitHub connection callback (GitHub's return
 * trip has to finish after signing in, or the connection is lost). Never another site.
 */
export function isSafeNext(v: unknown): v is string {
  if (typeof v !== 'string' || v.startsWith('//') || v.includes('\\')) return false;
  return v === '/panel' || v.startsWith('/panel/') || v.startsWith('/panel?') || v.startsWith('/api/launchpad/github/callback?');
}

/**
 * Is `origin` one of our own addresses (the site, www., portal., or the staging/local address)? Sign-in cookies belong to
 * one address, so links that must come back signed in (GitHub's return, the email confirmation link) go to the address
 * the customer started on.
 */
export function isOwnOrigin(origin: string, siteUrl = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:3000') {
  let o: URL; let site: URL;
  try { o = new URL(origin); site = new URL(siteUrl); } catch { return false; }
  const local = (h: string) => h === 'localhost' || h.endsWith('.localhost'); // loopback only (portal.localhost in development)
  if (o.origin !== origin || (o.protocol !== 'https:' && !local(o.hostname))) return false;
  const base = site.hostname.replace(/^www\./, '');
  return o.hostname === base || o.hostname.endsWith(`.${base}`) || (local(o.hostname) && site.hostname === 'localhost');
}
