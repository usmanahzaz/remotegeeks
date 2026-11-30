import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ApiError, authenticate } from '@/lib/launchpad/api/ops';
import { launchpadMcpServer } from '@/lib/launchpad/api/mcp';

export const dynamic = 'force-dynamic';

/**
 * Remote MCP endpoint: https://portal.remotegeeks.com/api/launchpad/mcp (Streamable HTTP, stateless).
 * Auth: `Authorization: Bearer rglp_…`. Each request gets its own server bound to the token.
 */
async function handle(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  let auth;
  try {
    auth = await authenticate(req.headers.get('authorization'), ip);
  } catch (err) {
    const e = err instanceof ApiError ? err : new ApiError(500, 'internal', 'Something went wrong.');
    return Response.json({ jsonrpc: '2.0', error: { code: -32001, message: e.message }, id: null }, { status: e.status, headers: e.status === 401 ? { 'WWW-Authenticate': 'Bearer realm="launchpad"' } : undefined });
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
