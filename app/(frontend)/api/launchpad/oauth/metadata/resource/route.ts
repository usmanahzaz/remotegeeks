import { currentOrigin } from '@/lib/panel/url';
import { CORS, protectedResourceMetadata } from '@/lib/launchpad/oauth/core';

export const dynamic = 'force-dynamic';

/** Served at /.well-known/oauth-protected-resource[/api/launchpad/mcp] (rewrite in next.config.mjs). */
export async function GET() {
  return Response.json(protectedResourceMetadata(await currentOrigin()), { headers: { ...CORS, 'Cache-Control': 'public, max-age=300' } });
}
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
