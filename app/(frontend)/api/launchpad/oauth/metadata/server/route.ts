import { currentOrigin } from '@/lib/panel/url';
import { CORS, authorizationServerMetadata } from '@/lib/launchpad/oauth/core';

export const dynamic = 'force-dynamic';

/** Served at /.well-known/oauth-authorization-server (rewrite in next.config.mjs). Not an OpenID provider. */
export async function GET() {
  return Response.json(authorizationServerMetadata(await currentOrigin()), { headers: { ...CORS, 'Cache-Control': 'public, max-age=300' } });
}
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
