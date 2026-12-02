import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CoolifyProvider, explainFailure } from '../../lib/launchpad/provider/coolify';
import { ProviderError } from '../../lib/launchpad/provider/types';

/*
 * Contract tests: every request the provider makes must be an endpoint in Coolify's official
 * OpenAPI spec (pinned v4.7.10, see fixtures/), with the right method, path and body.
 * A fake fetch plays Coolify's side.
 */

const spec = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'coolify-4.7.10-endpoints.json'), 'utf8')) as { endpoints: string[] };
const patterns = spec.endpoints.map((e) => {
  const [method, p] = e.split(' ');
  return { method, re: new RegExp(`^/api/v1${p.replace(/\{[^}]+\}/g, '[^/]+')}$`) };
});
const inSpec = (method: string, pathname: string) => patterns.some((x) => x.method === method && x.re.test(pathname));

type Call = { method: string; path: string; query: URLSearchParams; body: unknown; auth: string | null };

function fake(routes: Record<string, (c: Call) => unknown>) {
  const calls: Call[] = [];
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const call: Call = { method: init?.method ?? 'GET', path: url.pathname, query: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: new Headers(init?.headers).get('authorization') };
    calls.push(call);
    if (url.hostname !== 'coolify.test') return new Response('', { status: 200 }); // HTTPS probes for SSL status
    const key = `${call.method} ${call.path.replace('/api/v1', '')}`;
    const handler = Object.entries(routes).find(([k]) => new RegExp(`^${k.replace(/\{[^}]+\}/g, '[^/]+')}$`).test(key))?.[1];
    if (!handler) return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });
    const out = handler(call);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify(out ?? {}), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { f, calls };
}

const provider = (f: typeof fetch) => new CoolifyProvider({ url: 'https://coolify.test', token: 'secret-token', serverUuid: 'srv-1', githubAppUuid: 'gh-1', fetch: f, retries: 2 });

function assertAllInSpec(calls: Call[]) {
  for (const c of calls.filter((x) => x.path.startsWith('/api/v1'))) assert.ok(inSpec(c.method, c.path), `${c.method} ${c.path} is not in Coolify's v4.7.10 API`);
  for (const c of calls.filter((x) => x.path.startsWith('/api/v1'))) assert.equal(c.auth, 'Bearer secret-token');
}

test('create project + GitHub app with the right fields', async () => {
  const { f, calls } = fake({ 'POST /projects': () => ({ uuid: 'prj-1' }), 'POST /applications/private-github-app': () => ({ uuid: 'app-1' }), 'GET /applications/app-1/storages': () => ({ persistent_storages: [] }), 'POST /applications/app-1/storages': () => ({ uuid: 'st-1' }) });
  const p = provider(f);
  const { ref: prj } = await p.createProject('Shop');
  const { ref } = await p.createApplication(prj, {
    name: 'store-7k2', source: { kind: 'github', repo: 'kitefield/store', branch: 'main', installationId: '1' }, buildPack: 'nixpacks',
    installCommand: 'npm ci', buildCommand: 'npm run build', startCommand: 'npm start', rootDirectory: '/', port: 3000, healthCheckPath: '/health',
    autoDeploy: true, previews: false, limits: { cpus: 0.5, memoryMb: 512 }, domains: ['store-7k2.remotegeeks.online'],
  });
  assert.equal(ref, 'app-1');
  const body = calls[1].body as Record<string, unknown>;
  assert.equal(body.project_uuid, 'prj-1');
  assert.equal(body.server_uuid, 'srv-1');
  assert.equal(body.github_app_uuid, 'gh-1');
  assert.equal(body.git_repository, 'kitefield/store');
  assert.equal(body.build_pack, 'nixpacks');
  assert.equal(body.ports_exposes, '3000');
  assert.equal(body.limits_memory, '512m');
  assert.equal(body.limits_cpus, '0.5');
  assert.equal(body.domains, 'https://store-7k2.remotegeeks.online');
  assert.equal(body.health_check_path, '/health');
  assert.equal(body.environment_name, 'production');
  // Every app gets a persistent /data volume (counted in the account's disk quota)
  const vol = calls.find((c) => c.method === 'POST' && c.path.endsWith('/applications/app-1/storages'));
  assert.deepEqual(vol?.body, { type: 'persistent', name: 'data', mount_path: '/data' });
  assertAllInSpec(calls);
});

test('deploy, status mapping, build logs with offsets, plain-language failures', async () => {
  const logs = JSON.stringify([
    { output: 'Cloning repo', type: 'stdout', timestamp: '2026-12-01T10:00:00Z', hidden: false },
    { output: 'docker internals', type: 'stdout', timestamp: '2026-12-01T10:00:01Z', hidden: true },
    { output: "Module not found: Can't resolve 'stripe'", type: 'stderr', timestamp: '2026-12-01T10:00:02Z', hidden: false },
  ]);
  const { f, calls } = fake({
    'POST /deploy': () => ({ deployments: [{ message: 'queued', resource_uuid: 'app-1', deployment_uuid: 'dep-1' }] }),
    'GET /deployments/{uuid}': () => ({ deployment_uuid: 'dep-1', status: 'failed', commit: 'abc123', logs, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:01:00Z' }),
  });
  const p = provider(f);
  const { deploymentRef } = await p.deploy('app-1');
  assert.equal(deploymentRef, 'dep-1');
  assert.equal(calls[0].query.get('uuid'), 'app-1');
  const info = await p.getDeploymentStatus('dep-1');
  assert.equal(info.status, 'failed');
  assert.match(info.error!.summary, /stripe/);
  const chunk = await p.getBuildLogs('dep-1', 0);
  assert.equal(chunk.lines.length, 2, 'hidden entries are dropped');
  assert.equal(chunk.lines[1].level, 'error');
  assert.equal((await p.getBuildLogs('dep-1', chunk.next)).lines.length, 0);
  assertAllInSpec(calls);
});

test('every Coolify deployment status maps to ours', async () => {
  for (const [raw, ours] of [['queued', 'queued'], ['in_progress', 'building'], ['finished', 'live'], ['failed', 'failed'], ['cancelled-by-user', 'cancelled'], ['skipped', 'cancelled']]) {
    const { f } = fake({ 'GET /deployments/{uuid}': () => ({ deployment_uuid: 'd', status: raw, logs: '[]' }) });
    assert.equal((await provider(f).getDeploymentStatus('d')).status, ours, raw);
  }
});

test('rollback uses the commit of the chosen deployment', async () => {
  const { f, calls } = fake({
    'GET /deployments/{uuid}': () => ({ deployment_uuid: 'old', status: 'finished', commit: 'f00d1e5' }),
    'POST /applications/{uuid}/rollback': () => ({ deployment_uuid: 'dep-rb' }),
  });
  const r = await provider(f).rollback('app-1', 'old');
  assert.equal(r.deploymentRef, 'dep-rb');
  assert.deepEqual(calls[1].body, { commit: 'f00d1e5' });
  assertAllInSpec(calls);
});

test('variables: bulk upsert, delete by key, names only when reading', async () => {
  const { f, calls } = fake({
    'PATCH /applications/{uuid}/envs/bulk': () => ({}),
    'GET /applications/{uuid}/envs': () => [{ uuid: 'e1', key: 'API_KEY', value: 'shh', is_preview: false }, { uuid: 'e2', key: 'API_KEY', value: 'p', is_preview: true }, { uuid: 'e3', key: 'KEEP', value: 'v', is_preview: false }],
    'DELETE /applications/{uuid}/envs/{env_uuid}': () => ({}),
  });
  const p = provider(f);
  await p.setEnvironmentVariables('app-1', [{ key: 'A', value: 'line1\nline2', isBuildTime: false }]);
  assert.deepEqual((calls[0].body as { data: unknown[] }).data[0], { key: 'A', value: 'line1\nline2', is_preview: false, is_literal: true, is_multiline: true });
  await p.deleteEnvironmentVariables('app-1', ['API_KEY']);
  const deletes = calls.filter((c) => c.method === 'DELETE');
  assert.deepEqual(deletes.map((c) => c.path.split('/').pop()), ['e1'], 'only the production copy is deleted');
  const names = await p.getEnvironmentVariables('app-1');
  assert.deepEqual(names.map((n) => n.key), ['API_KEY', 'KEEP']);
  assert.ok(!JSON.stringify(names).includes('shh'), 'values never come back out');
  assertAllInSpec(calls);
});

test('adding a domain keeps the existing ones; settings saves never touch domains', async () => {
  let fqdn = 'https://store-7k2.remotegeeks.online';
  const { f, calls } = fake({
    'GET /applications/{uuid}': () => ({ uuid: 'app-1', fqdn }),
    'PATCH /applications/{uuid}': (c) => { const b = c.body as { domains?: string }; if (b.domains !== undefined) fqdn = b.domains; return {}; },
  });
  const p = provider(f);
  await p.addDomain('app-1', 'shop.example.com');
  assert.equal(fqdn, 'https://store-7k2.remotegeeks.online,https://shop.example.com');
  await p.addDomain('app-1', 'SHOP.example.com');
  assert.equal(fqdn.split(',').length, 2, 'no duplicates');
  await p.removeDomain('app-1', 'shop.example.com');
  assert.equal(fqdn, 'https://store-7k2.remotegeeks.online');
  await p.updateApplication('app-1', { port: 8080, domains: [] });
  assert.equal(fqdn, 'https://store-7k2.remotegeeks.online');
  assert.equal((calls.at(-1)!.body as Record<string, unknown>).ports_exposes, '8080');
  assertAllInSpec(calls);
});

test('databases: create, connection details from internal_db_url', async () => {
  const { f, calls } = fake({
    'POST /databases/postgresql': () => new Response(JSON.stringify({ uuid: 'db-1', internal_db_url: 'postgres://postgres:pw@db-1:5432/postgres' }), { status: 201 }),
    'GET /databases/{uuid}': () => ({ uuid: 'db-1', database_type: 'standalone-postgresql', internal_db_url: 'postgres://postgres:p%40ss@db-1:5432/postgres', postgres_password: 'p@ss' }),
  });
  const p = provider(f);
  const { ref } = await p.createDatabase('prj-1', { engine: 'postgresql', name: 'main' });
  assert.equal(ref, 'db-1');
  assert.equal((calls[0].body as Record<string, unknown>).is_public, false);
  const c = await p.getDatabaseConnectionInfo('db-1');
  assert.equal(c.engine, 'postgresql');
  assert.equal(c.host, 'db-1');
  assert.equal(c.password, 'p@ss');
  assertAllInSpec(calls);
});

test('servers: reachability and app counts; metrics honestly unavailable', async () => {
  const { f, calls } = fake({
    'GET /servers': () => [{ uuid: 'srv-1', name: 'apps-1', ip: '10.0.0.2', settings: { is_reachable: true, is_usable: true } }],
    'GET /servers/{uuid}/resources': () => [{ type: 'application' }, { type: 'application' }, { type: 'standalone-postgresql' }],
  });
  const p = provider(f);
  const s = await p.listServers();
  assert.deepEqual(s[0], { ref: 'srv-1', name: 'apps-1', ip: '10.0.0.2', reachable: true });
  assert.deepEqual(await p.getServerCapacity('srv-1'), { cpuPct: null, memoryPct: null, diskPct: null, apps: 2 });
  assert.equal(await p.getMetrics(), null);
  assertAllInSpec(calls);
});

test('errors: retries 5xx on reads, never on deploy; customers get plain messages; token never leaks', async () => {
  let n = 0;
  const { f, calls } = fake({
    'GET /servers': () => (++n < 2 ? new Response('boom', { status: 502 }) : []),
    'POST /deploy': () => new Response(JSON.stringify({ message: 'Server is down' }), { status: 500 }),
    'GET /applications/{uuid}/envs': () => new Response(JSON.stringify({ message: 'Unauthenticated.' }), { status: 401 }),
  });
  const p = provider(f);
  assert.deepEqual(await p.listServers(), []);
  assert.equal(calls.filter((c) => c.path.endsWith('/servers')).length, 2, 'read retried once');
  await assert.rejects(p.deploy('app-1'), (e: unknown) => e instanceof ProviderError && !/secret-token/.test(e.userMessage));
  assert.equal(calls.filter((c) => c.path.endsWith('/deploy')).length, 1, 'deploy not retried (could start twice)');
  await assert.rejects(p.getEnvironmentVariables('app-1'), (e: unknown) => e instanceof ProviderError && /can’t reach its servers/.test(e.userMessage));
});

test('failure explanations cover the common cases', () => {
  assert.match(explainFailure('npm ERR! code ERESOLVE').summary, /dependencies/);
  assert.match(explainFailure('Killed\nexit code 137').summary, /memory/);
  assert.match(explainFailure('Healthcheck failed: container unhealthy').summary, /health check/);
  assert.match(explainFailure('something odd').summary, /failed/);
});
