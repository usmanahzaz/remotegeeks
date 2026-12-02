import { hit, ipFrom } from '@/lib/rate-limit';
import { CORS, NO_STORE, OAuthError, clientCredentials, readForm } from '@/lib/launchpad/oauth/core';
import { exchangeCode, refreshTokens } from '@/lib/launchpad/oauth/store';

export const dynamic = 'force-dynamic';

/** Token endpoint: sign-in code → tokens (with PKCE), and refresh (rotating). */
export async function POST(req: Request) {
  const headers = { ...CORS, ...NO_STORE };
  if (!hit('lpoauth', ipFrom(req.headers))) return Response.json({ error: 'slow_down', error_description: 'Too many requests. Try again in a few minutes.' }, { status: 429, headers });
  const form = await readForm(req);
  const { clientId, clientSecret, basic } = clientCredentials(form, req.headers.get('authorization'));
  try {
    const grant = form.get('grant_type');
    const body = grant === 'authorization_code'
      ? await exchangeCode({ clientId, clientSecret, code: form.get('code'), redirectUri: form.get('redirect_uri'), codeVerifier: form.get('code_verifier'), resource: form.get('resource') })
      : grant === 'refresh_token'
        ? await refreshTokens({ clientId, clientSecret, refreshToken: form.get('refresh_token'), resource: form.get('resource') })
        : (() => { throw new OAuthError(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.'); })();
    return Response.json(body, { headers });
  } catch (err) {
    if (err instanceof OAuthError) {
      return Response.json(err.body(), { status: err.status, headers: err.status === 401 && basic ? { ...headers, 'WWW-Authenticate': 'Basic realm="launchpad"' } : headers });
    }
    console.error('[launchpad] oauth token failed', err);
    return Response.json({ error: 'server_error', error_description: 'Something went wrong. Try again.' }, { status: 500, headers });
  }
}
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
