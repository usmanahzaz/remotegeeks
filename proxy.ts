import { NextResponse, type NextRequest } from 'next/server';

/**
 * Routing helpers, run before every request (Next 16 "proxy", formerly middleware; always on the Node.js runtime).
 * Cheap checks only — real auth happens server-side:
 *  - mail.<domain> serves the branded webmail sign-in (/webmail)
 *  - portal.<domain> serves the customer portal at the root: portal.remotegeeks.com/domains → /panel/domains.
 *    The app's own links use /panel/…, which on the portal host are redirected to the short form.
 *  - passes the current panel URL to server components (x-url) so sign-in can return you there
 *  - remembers a plan picked while signed out (rg-intent) so the dashboard can offer to finish the order
 */
// Static files only — not any path with a dot (domain pages like /domains/example.com must be rewritten)
const PASS_THROUGH = /^\/(api|admin|_next|images|media|coming-soon|legal|favicon|\.well-known)(\/|$)|\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|map|txt|xml|json|webmanifest|woff2?|ttf|otf|pdf|mp4|webm)$/i;

export const isPortalHost = (host: string | null) => !!host && /^portal\./i.test(host);

export const isMailHost = (host: string | null) => !!host && /^(mail|webmail)\./i.test(host);

/** The builder's preview address (BUILD_PREVIEW_ORIGIN) serves the preview page and nothing else. */
const PREVIEW_HOST = (() => { try { return process.env.BUILD_PREVIEW_ORIGIN ? new URL(process.env.BUILD_PREVIEW_ORIGIN).host.toLowerCase() : ''; } catch { return ''; } })();

/**
 * Pages are never cached (Next marks them no-store already). "no-transform" also stops the CDN in front from
 * rewriting them: its email protection swapped the addresses in our HTML for "[email protected]" links, so the
 * browser's copy no longer matched the page React expected and it threw (React error #418) on every page with an
 * email address on it.
 */
const PAGE_CACHE = 'private, no-cache, no-store, max-age=0, must-revalidate, no-transform';
const isPage = (path: string) => !/^\/(api|_next)(\/|$)/.test(path) && !/\.[a-z0-9]{2,5}$/i.test(path);

// Addresses people type that the portal doesn't have: the main site's pages
const PORTAL_TO_SITE = /^\/(contact|about|pricing|premium-email|google-workspace|docs|resources|legal)(\/|$)/;

export function proxy(req: NextRequest) {
  const res = route(req);
  if (isPage(req.nextUrl.pathname) && !res.headers.get('location')) res.headers.set('Cache-Control', PAGE_CACHE);
  return res;
}

/**
 * The CMS's own sign-in endpoints for customers (and the GraphQL API for anyone not on staff) are closed: customers sign
 * in, reset passwords and confirm emails only through the portal, which adds rate limits, the password policy,
 * two-step sign-in and passkey handling. These raw endpoints would skip all of that.
 */
const CUSTOMER_AUTH_API = /^\/api\/customers\/(login|logout|refresh-token|forgot-password|reset-password|unlock|verify(\/|$)|first-register|init|me)/;

/** The account type named in the session token (unverified: only used to refuse early; the CMS verifies the token). */
function tokenCollection(req: NextRequest): string | null {
  const auth = req.headers.get('authorization') ?? '';
  const token = req.cookies.get('rg-token')?.value ?? (/^JWT\s+/i.test(auth) ? auth.replace(/^JWT\s+/i, '') : '');
  if (!token) return /^users API-Key /i.test(auth) ? 'users' : null;
  try {
    const part = token.split('.')[1] ?? '';
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))) as { collection?: string };
    return typeof json.collection === 'string' ? json.collection : null;
  } catch {
    return null;
  }
}

function route(req: NextRequest): NextResponse {
  const url = req.nextUrl;
  if (PREVIEW_HOST && req.headers.get('host')?.toLowerCase() === PREVIEW_HOST && url.pathname !== '/api/build/preview') {
    return new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', 'X-Robots-Tag': 'noindex' } });
  }
  if (CUSTOMER_AUTH_API.test(url.pathname)) return NextResponse.json({ errors: [{ message: 'Not found' }] }, { status: 404 });
  // Edit locks are an admin-screen feature: only staff sessions may create, read or remove them (the CMS would let
  // any signed-in customer lock staff out of a record). The signature is still checked by the CMS itself.
  if (/^\/api\/payload-locked-documents(\/|$)/.test(url.pathname) && tokenCollection(req) !== 'users') return NextResponse.json({ errors: [{ message: 'Forbidden' }] }, { status: 403 });
  const portal = isPortalHost(req.headers.get('host'));

  // mail.remotegeeks.com → the branded webmail sign-in page
  if (isMailHost(req.headers.get('host')) && !PASS_THROUGH.test(url.pathname) && url.pathname !== '/webmail') {
    const to = url.clone();
    to.pathname = '/webmail';
    return NextResponse.rewrite(to);
  }

  if (portal && PORTAL_TO_SITE.test(url.pathname)) {
    const site = (process.env.NEXT_PUBLIC_SERVER_URL || 'https://remotegeeks.com').replace(/\/$/, '');
    return NextResponse.redirect(`${site}${url.pathname === '/pricing' ? '/launchpad#pricing' : url.pathname}${url.search}`, 308);
  }

  if (portal && !PASS_THROUGH.test(url.pathname)) {
    // /panel/domains → /domains (keeps the address bar short)
    if (url.pathname === '/panel' || url.pathname.startsWith('/panel/')) {
      const short = url.clone();
      short.pathname = url.pathname.slice('/panel'.length) || '/';
      return NextResponse.redirect(short, 308);
    }
    const internal = url.clone();
    internal.pathname = url.pathname === '/' ? '/panel' : `/panel${url.pathname}`;
    return handlePanel(req, internal, true);
  }

  if (url.pathname === '/panel' || url.pathname.startsWith('/panel/')) return handlePanel(req, null, false);
  return NextResponse.next();
}

function handlePanel(req: NextRequest, rewriteTo: URL | null, portal: boolean) {
  const internalPath = rewriteTo?.pathname ?? req.nextUrl.pathname;
  const headers = new Headers(req.headers);
  headers.set('x-url', internalPath + req.nextUrl.search);
  // Browsers without Fetch Metadata (Safari before 16.4) send neither Origin nor Sec-Fetch-Site on a normal page
  // load, and the CMS then ignores the sign-in cookie. A GET page load changes nothing, so it is marked same-site here;
  // anything that changes data is a POST, which always carries Origin and is checked as before.
  if ((req.method === 'GET' || req.method === 'HEAD') && !req.headers.get('sec-fetch-site') && !req.headers.get('origin')) headers.set('sec-fetch-site', 'same-origin');
  if (portal) headers.set('x-portal', '1');

  if (internalPath === '/panel/checkout' && !req.cookies.get('rg-token')) {
    const next = internalPath + req.nextUrl.search;
    const res = NextResponse.redirect(new URL(`${portal ? '' : '/panel'}/signup?next=${encodeURIComponent(next)}`, req.url));
    res.cookies.set('rg-intent', next, { path: '/', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax', httpOnly: true });
    return res;
  }
  return rewriteTo ? NextResponse.rewrite(rewriteTo, { request: { headers } }) : NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/((?!_next/static|_next/image).*)'] };
