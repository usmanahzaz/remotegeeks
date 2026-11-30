import * as ops from '@/lib/launchpad/api/ops';
import { ApiError, authenticate, run, type ApiAuth } from '@/lib/launchpad/api/ops';

export const dynamic = 'force-dynamic';

/**
 * Launchpad REST API v1 (docs/launchpad/API.md). Auth: `Authorization: Bearer rglp_…` (Launchpad → AI tools).
 * JSON in, JSON out. Errors: { error: { code, message } } with a matching HTTP status.
 */

type Ctx = { params: Promise<{ path?: string[] }> };
type Handler = (auth: ApiAuth, m: string[], body: Record<string, unknown>, url: URL) => Promise<unknown>;

const ROUTES: { method: string; pattern: RegExp; handler: Handler; doc: string }[] = [
  { method: 'GET', pattern: /^apps$/, doc: 'GET /apps: your apps, grouped by project', handler: (a) => ops.listApps(a) },
  { method: 'GET', pattern: /^apps\/([\w-]+)$/, doc: 'GET /apps/{app}', handler: (a, m) => ops.getApp(a, m[1]) },
  { method: 'POST', pattern: /^apps\/([\w-]+)\/deploy$/, doc: 'POST /apps/{app}/deploy: deploy the branch’s latest commit', handler: (a, m) => ops.deploy(a, m[1]) },
  { method: 'GET', pattern: /^apps\/([\w-]+)\/deployments$/, doc: 'GET /apps/{app}/deployments', handler: (a, m) => ops.listDeployments(a, m[1]) },
  { method: 'POST', pattern: /^apps\/([\w-]+)\/rollback$/, doc: 'POST /apps/{app}/rollback {"confirm":true,"deploymentId"?:n}', handler: (a, m, b) => { confirm(b, 'Rolling back replaces what’s live'); return ops.rollback(a, m[1], typeof b.deploymentId === 'number' ? b.deploymentId : undefined); } },
  { method: 'POST', pattern: /^apps\/([\w-]+)\/(start|restart)$/, doc: 'POST /apps/{app}/start | restart', handler: (a, m) => ops.setRunning(a, m[1], m[2] as 'start' | 'restart') },
  { method: 'POST', pattern: /^apps\/([\w-]+)\/stop$/, doc: 'POST /apps/{app}/stop {"confirm":true}', handler: (a, m, b) => { confirm(b, 'Stopping takes the app offline'); return ops.setRunning(a, m[1], 'stop'); } },
  { method: 'GET', pattern: /^apps\/([\w-]+)\/logs$/, doc: 'GET /apps/{app}/logs?lines=100: runtime logs', handler: (a, m, _b, u) => ops.runtimeLogs(a, m[1], Number(u.searchParams.get('lines')) || 100) },
  { method: 'GET', pattern: /^deployments\/(\d+)$/, doc: 'GET /deployments/{id}', handler: (a, m) => ops.getDeployment(a, Number(m[1])) },
  { method: 'GET', pattern: /^deployments\/(\d+)\/logs$/, doc: 'GET /deployments/{id}/logs?since=0: build logs (poll with `next`)', handler: (a, m, _b, u) => ops.deploymentLogs(a, Number(m[1]), Number(u.searchParams.get('since')) || 0) },
  { method: 'GET', pattern: /^apps\/([\w-]+)\/env$/, doc: 'GET /apps/{app}/env: variable names (values are never returned)', handler: (a, m) => ops.listVariables(a, m[1]) },
  { method: 'PUT', pattern: /^apps\/([\w-]+)\/env\/([A-Za-z_][A-Za-z0-9_]*)$/, doc: 'PUT /apps/{app}/env/{KEY} {"value":"…"}', handler: (a, m, b) => ops.setVariable(a, m[1], m[2], b.value as string) },
  { method: 'DELETE', pattern: /^apps\/([\w-]+)\/env\/([A-Za-z_][A-Za-z0-9_]*)$/, doc: 'DELETE /apps/{app}/env/{KEY}', handler: (a, m) => ops.deleteVariable(a, m[1], m[2]) },
  { method: 'GET', pattern: /^apps\/([\w-]+)\/domains$/, doc: 'GET /apps/{app}/domains', handler: (a, m) => ops.listDomains(a, m[1]) },
  { method: 'POST', pattern: /^apps\/([\w-]+)\/domains$/, doc: 'POST /apps/{app}/domains {"hostname":"shop.example.com"}', handler: (a, m, b) => ops.addDomain(a, m[1], String(b.hostname ?? '')) },
  { method: 'DELETE', pattern: /^apps\/([\w-]+)\/domains\/([\w.-]+)$/, doc: 'DELETE /apps/{app}/domains/{hostname}', handler: (a, m) => ops.removeDomain(a, m[1], m[2]) },
];

function confirm(body: Record<string, unknown>, what: string) {
  if (body.confirm !== true) throw new ApiError(409, 'confirmation_required', `${what}. Send {"confirm": true} to go ahead.`);
}

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function handle(req: Request, ctx: Ctx) {
  const path = ((await ctx.params).path ?? []).join('/');
  const url = new URL(req.url);
  if (!path && req.method === 'GET') return json({ api: 'Launchpad', version: 'v1', docs: 'https://portal.remotegeeks.com/launchpad/ai-tools', endpoints: ROUTES.map((r) => r.doc) });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  try {
    const auth = await authenticate(req.headers.get('authorization'), ip);
    const route = ROUTES.find((r) => r.method === req.method && r.pattern.test(path));
    if (!route) {
      const exists = ROUTES.some((r) => r.pattern.test(path));
      throw new ApiError(exists ? 405 : 404, exists ? 'method_not_allowed' : 'not_found', exists ? `${req.method} isn’t supported here.` : 'Unknown endpoint. GET /api/launchpad/v1 lists them.');
    }
    let body: Record<string, unknown> = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      const text = await req.text();
      if (text.length > 64_000) throw new ApiError(413, 'too_large', 'Request body too large (64 KB maximum).');
      if (text) { try { body = JSON.parse(text) as Record<string, unknown>; } catch { throw new ApiError(400, 'invalid_json', 'The body must be JSON.'); } }
    }
    const data = await run(() => route.handler(auth, route.pattern.exec(path)!, body, url));
    return json({ data });
  } catch (err) {
    const e = err instanceof ApiError ? err : new ApiError(500, 'internal', 'Something went wrong on our side.');
    return json({ error: { code: e.code, message: e.message } }, e.status);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
