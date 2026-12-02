import { hit, ipFrom } from '@/lib/rate-limit';
import { CORS, NO_STORE, OAuthError, clientCredentials, readForm } from '@/lib/launchpad/oauth/core';
import { revokeToken } from '@/lib/launchpad/oauth/store';

export const dynamic = 'force-dynamic';

/** RFC 7009: an app disconnecting itself. Always 200 for unknown tokens. */
export async function POST(req: Request) {
  const headers = { ...CORS, ...NO_STORE };
  if (!hit('lpoauth', ipFrom(req.headers))) return Response.json({ error: 'slow_down' }, { status: 429, headers });
  const form = await readForm(req);
  const { clientId, clientSecret } = clientCredentials(form, req.headers.get('authorization'));
  try {
    await revokeToken(form.get('token'), clientId, clientSecret);
    return new Response(null, { status: 200, headers });
  } catch (err) {
    if (err instanceof OAuthError) return Response.json(err.body(), { status: err.status, headers });
    return Response.json({ error: 'server_error' }, { status: 500, headers });
  }
}
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
