import { NextResponse, type NextRequest } from 'next/server';

/**
 * Panel routing helpers (cheap cookie checks only — real auth happens server-side):
 *  - passes the current URL to server components (x-url) so sign-in can return you there
 *  - remembers a plan picked while signed out (rg-intent) so the dashboard can offer to finish the order
 */
export function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.set('x-url', url.pathname + url.search);

  if (url.pathname === '/panel/checkout' && !req.cookies.get('rg-token')) {
    const next = url.pathname + url.search;
    const res = NextResponse.redirect(new URL(`/panel/signup?next=${encodeURIComponent(next)}`, req.url));
    res.cookies.set('rg-intent', next, { path: '/panel', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax', httpOnly: true });
    return res;
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/panel/:path*'] };
