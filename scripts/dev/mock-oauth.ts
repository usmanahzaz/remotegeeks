/**
 * A stand-in Google / GitHub / LinkedIn for trying one-click sign-in locally without real keys (development only).
 *
 *   npx tsx scripts/dev/mock-oauth.ts            # listens on 127.0.0.1:3099
 *   SOCIAL_SIGNIN_MOCK_URL=http://mock.localhost:3099 npm run dev
 *
 * next.config.mjs adds this origin to the CSP form-action list in development (the sign-in button is a form whose
 * response redirects to the provider). Use the mock.localhost name: in testing, the redirect to 127.0.0.1 was blocked.
 *
 * The "provider" shows a form where you type the account (id, email, verified or not), then sends the browser back
 * with a code. It checks PKCE (S256) like the real ones and returns the same shapes: Google an id_token with nonce,
 * LinkedIn /userinfo, GitHub /user and /user/emails. lib/auth/social.ts ignores the setting in production.
 */
import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.MOCK_OAUTH_PORT || 3099);
type Account = { sub: string; email: string; verified: boolean; name: string };
type Grant = { account: Account; challenge?: string; nonce?: string; clientId: string; redirectUri: string };
const codes = new Map<string, Grant>();
const tokens = new Map<string, Account>();
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const b64u = (v: string | Buffer) => Buffer.from(v).toString('base64url');

function page(provider: string, q: URLSearchParams) {
  const hidden = [...q].map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  return `<!doctype html><meta name="viewport" content="width=device-width"><title>Mock ${esc(provider)}</title>
<body style="font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px">
<h1 style="font-size:20px">Mock ${esc(provider)} sign-in</h1><p style="color:#666">Development stand-in. Pick the account to sign in as.</p>
<form method="get" action="/${esc(provider)}/approve" style="display:grid;gap:10px">${hidden}
<label>Account id <input name="sub" value="mock-${esc(provider)}-1" style="width:100%"></label>
<label>Email <input name="email" value="social-test@remotegeeks.test" style="width:100%"></label>
<label>Name <input name="name" value="Sam Social" style="width:100%"></label>
<label><input type="checkbox" name="verified" value="1" checked> Email verified</label>
<button name="decision" value="allow">Authorize</button><button name="decision" value="deny">Cancel</button></form>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const [, provider, ...rest] = url.pathname.split('/');
  const path = rest.join('/');
  const json = (body: unknown, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const bearer = () => tokens.get((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));

  if (path === 'authorize') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page(provider, url.searchParams)); }
  if (path === 'approve') {
    const q = url.searchParams;
    const back = new URL(q.get('redirect_uri') ?? '');
    back.searchParams.set('state', q.get('state') ?? '');
    if (q.get('decision') !== 'allow') back.searchParams.set('error', 'access_denied');
    else {
      const code = crypto.randomBytes(16).toString('hex');
      codes.set(code, { account: { sub: q.get('sub') ?? '', email: q.get('email') ?? '', verified: q.get('verified') === '1', name: q.get('name') ?? '' }, challenge: q.get('code_challenge') ?? undefined, nonce: q.get('nonce') ?? undefined, clientId: q.get('client_id') ?? '', redirectUri: q.get('redirect_uri') ?? '' });
      back.searchParams.set('code', code);
    }
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }
  if (path === 'token' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    const f = new URLSearchParams(body);
    const g = codes.get(f.get('code') ?? '');
    codes.delete(f.get('code') ?? '');
    if (!g || g.redirectUri !== f.get('redirect_uri') || g.clientId !== f.get('client_id') || !f.get('client_secret')) return json({ error: 'invalid_grant' }, 400);
    if (g.challenge && b64u(crypto.createHash('sha256').update(f.get('code_verifier') ?? '').digest()) !== g.challenge) return json({ error: 'invalid_grant', error_description: 'PKCE' }, 400);
    const access = crypto.randomBytes(16).toString('hex');
    tokens.set(access, g.account);
    const idToken = provider === 'google'
      ? [b64u('{"alg":"none"}'), b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: g.clientId, sub: g.account.sub, email: g.account.email, email_verified: g.account.verified, name: g.account.name, nonce: g.nonce, exp: Math.floor(Date.now() / 1000) + 3600 })), ''].join('.')
      : undefined;
    return json({ access_token: access, token_type: 'bearer', id_token: idToken });
  }
  const a = bearer();
  if (provider === 'linkedin' && path === 'userinfo') return a ? json({ sub: a.sub, name: a.name, email: a.email, email_verified: a.verified }) : json({}, 401);
  if (provider === 'github' && path === 'api/user') return a ? json({ id: Number(a.sub.replace(/\D/g, '')) || 4242, login: 'mock-user', name: a.name }) : json({}, 401);
  if (provider === 'github' && path === 'api/user/emails') return a ? json([{ email: a.email, primary: true, verified: a.verified }, { email: 'other@example.com', primary: false, verified: true }]) : json({}, 401);
  json({ error: 'not found' }, 404);
});
server.listen(PORT, '127.0.0.1', () => console.log(`mock OAuth providers on http://127.0.0.1:${PORT}`));
