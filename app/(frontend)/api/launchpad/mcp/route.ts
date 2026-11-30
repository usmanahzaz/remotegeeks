import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ipFrom } from '@/lib/rate-limit';
import { ApiError, authenticate } from '@/lib/launchpad/api/ops';
import { launchpadMcpServer } from '@/lib/launchpad/api/mcp';

export const dynamic = 'force-dynamic';

/**
 * Remote MCP endpoint: https://portal.remotegeeks.com/api/launchpad/mcp (Streamable HTTP, stateless).
 * Auth: `Authorization: Bearer rglp_…`. Each request gets its own server bound to the token.
 */
async function handle(req: Request) {
  const ip = ipFrom(req.headers);
  let auth;
  try {
    auth = await authenticate(req.headers.get('authorization'), ip);
  } catch (err) {
    const e = err instanceof ApiError ? err : new ApiError(500, 'internal', 'Something went wrong.');
    return Response.json({ jsonrpc: '2.0', error: { code: -32001, message: e.message }, id: null }, { status: e.status, headers: e.status === 401 ? { 'WWW-Authenticate': 'Bearer realm="launchpad"' } : undefined });
  }
  // One HTTP request = one MCP message, so the per-token rate limit counts tool calls, not batches
  if (req.method === 'POST') {
    const body = await req.clone().text().catch(() => '');
    if (body.trimStart().startsWith('[')) return Response.json({ jsonrpc: '2.0', error: { code: -32600, message: 'Batched requests aren’t supported. Send one message per request.' }, id: null }, { status: 400 });
  }
  const server = launchpadMcpServer(auth);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: 256_000 });
  await server.connect(transport);
  try {
    return await transport.handleRequest(req);
  } finally {
    // Stateless: nothing to keep between requests
    void transport.close().catch(() => undefined);
    void server.close().catch(() => undefined);
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
