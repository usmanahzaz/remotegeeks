import { NextResponse } from 'next/server';
import { allowed } from '@/lib/rate-limit';
import { isOwnOrigin, isSafeNext } from '@/lib/panel/next';
import { currentOrigin } from '@/lib/panel/url';
import { getCustomer } from '@/lib/panel/session';
import { authorizeUrl, callbackUrl, isProvider, newFlow, providerConfig, sealState, stateCookie, STATE_TTL_MS, type Mode, type OAuthState } from '@/lib/auth/social';

export const dynamic = 'force-dynamic';

/**
 * "Continue with Google / GitHub / LinkedIn" (lib/auth/social.ts): a form POST from our own sign-in, sign-up or Settings
 * page. Sets the signed flow cookie for this address and sends the browser to the provider.
 *   fields: next (a /panel path), from (login | signup | settings), mode (signin | link | reauth)
 */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const here = await currentOrigin();
  // Only our own pages may start a sign-in (a form on another site can't send someone off to connect an account)
  if (req.headers.get('origin') !== here || !isOwnOrigin(here)) return new Response('Please use this from the RemoteGeeks site.', { status: 403 });
  if (!isProvider(provider)) return new Response('Not found', { status: 404 });

  const fd = await req.formData().catch(() => null);
  const field = (k: string) => String(fd?.get(k) ?? '').slice(0, 2000);
  const mode: Mode = field('mode') === 'link' ? 'link' : field('mode') === 'reauth' ? 'reauth' : 'signin';
  const from = mode !== 'signin' ? 'settings' : field('from') === 'signup' ? 'signup' : 'login';
  const next = isSafeNext(field('next')) ? field('next') : mode === 'signin' ? '/panel' : '/panel/settings';
  const back = (code: string) => {
    const q = new URLSearchParams({ 'social-error': code, provider });
    if (from !== 'settings' && next !== '/panel') q.set('next', next);
    return NextResponse.redirect(`${here}/panel/${from}?${q}${from === 'settings' ? '#sign-in' : ''}`, 303);
  };

  const cfg = providerConfig(provider);
  if (!cfg) return back('unavailable');
  if (!(await allowed('social'))) return back('busy');

  let cid: number | undefined;
  if (mode !== 'signin') {
    const customer = await getCustomer();
    if (!customer) return NextResponse.redirect(`${here}/panel/login?next=${encodeURIComponent('/panel/settings')}`, 303);
    cid = customer.id;
  }

  const f = newFlow();
  const state: OAuthState = { p: provider, state: f.state, verifier: f.verifier, nonce: f.nonce, mode, next, from, cid, origin: here, exp: f.exp };
  const res = NextResponse.redirect(authorizeUrl(cfg, { redirectUri: callbackUrl(here, provider), state: f.state, challenge: f.challenge, nonce: f.nonce }), 303);
  // Lax: the provider sends the browser back with a normal top-level GET, which carries Lax cookies
  res.cookies.set(stateCookie(provider), sealState(process.env.PAYLOAD_SECRET ?? '', state), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/auth', maxAge: STATE_TTL_MS / 1000,
  });
  return res;
}
