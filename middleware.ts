import { NextResponse, type NextRequest } from 'next/server';

/**
 * Routing helpers (cheap checks only — real auth happens server-side):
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

export function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const portal = isPortalHost(req.headers.get('host'));

  // mail.remotegeeks.com → the branded webmail sign-in page
  if (isMailHost(req.headers.get('host')) && !PASS_THROUGH.test(url.pathname) && url.pathname !== '/webmail') {
    const to = url.clone();
    to.pathname = '/webmail';
    return NextResponse.rewrite(to);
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
