import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { PREVIEW_COOKIE, previewToken } from '@/lib/coming-soon';

/**
 * Private preview of the full site while coming soon mode is on.
 *   /api/preview?key=<PREVIEW_KEY>  → this browser sees the site for 7 days
 *   /api/preview?off=1              → back to the coming soon page
 * The key lives in the PREVIEW_KEY environment variable; change it to revoke every preview link.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  // Behind Railway's proxy req.url is the internal address; use the host the visitor used
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host;
  const proto = req.headers.get('x-forwarded-proto') ?? (host.includes('localhost') ? 'http' : 'https');
  const origin = `${proto}://${host}`;
  const home = new URL('/', origin);
  if (url.searchParams.get('off')) {
    const res = NextResponse.redirect(new URL('/coming-soon', origin));
    res.cookies.delete(PREVIEW_COOKIE);
    return res;
  }
  const key = process.env.PREVIEW_KEY;
  const given = url.searchParams.get('key') ?? '';
  const token = previewToken();
  const ok = !!key && !!token && given.length === key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key));
  if (!ok) return NextResponse.redirect(new URL('/coming-soon', origin));
  const res = NextResponse.redirect(home);
  res.cookies.set(PREVIEW_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: proto === 'https', path: '/', maxAge: 7 * 24 * 3600 });
  return res;
}
