import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ipFrom } from '@/lib/rate-limit';
import { ApiError, authenticate } from '@/lib/launchpad/api/ops';
import { launchpadMcpServer } from '@/lib/launchpad/api/mcp';
import { currentOrigin } from '@/lib/panel/url';
import { CORS, bearerChallenge, resourceFor } from '@/lib/launchpad/oauth/core';

export const dynamic = 'force-dynamic';

/**
 * Remote MCP endpoint: https://portal.remotegeeks.com/api/launchpad/mcp (Streamable HTTP, stateless).
 * Auth: `Authorization: Bearer rglp_…` (API token), or an access token from "Sign in with RemoteGeeks" (OAuth; how
 * Claude's connectors connect). A request without a valid token gets 401 + WWW-Authenticate pointing at the OAuth
 * metadata, which is how an AI app discovers it should sign in. Each request gets its own server bound to the caller.
 */
async function handle(req: Request) {
  const ip = ipFrom(req.headers);
  const origin = await currentOrigin();
  let auth;
  try {
    auth = await authenticate(req.headers.get('authorization'), ip, resourceFor(origin));
  } catch (err) {
    const e = err instanceof ApiError ? err : new ApiError(500, 'internal', 'Something went wrong.');
    const challenge: Record<string, string> = e.status === 401 ? { 'WWW-Authenticate': bearerChallenge(origin, e.code === 'invalid_token' ? 'invalid_token' : undefined) } : {};
    return Response.json({ jsonrpc: '2.0', error: { code: -32001, message: e.message }, id: null }, { status: e.status, headers: { ...CORS, 'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id', ...challenge } });
  }
  // One HTTP request = one MCP message, so the per-token rate limit counts tool calls, not batches
  if (req.method === 'POST') {
    const body = await req.clone().text().catch(() => '');
    if (body.trimStart().startsWith('[')) return Response.json({ jsonrpc: '2.0', error: { code: -32600, message: 'Batched requests aren’t supported. Send one message per request.' }, id: null }, { status: 400 });
  }
  const server = launchpadMcpServer(auth);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 2_500_000 /* deploy_files carries a small project (1 MB of files, more as JSON/base64) */ });
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
    headers.set('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Session-Id');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  } finally {
    // Stateless: nothing to keep between requests
    void transport.close().catch(() => undefined);
    void server.close().catch(() => undefined);
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
export const OPTIONS = () => new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id' } });
