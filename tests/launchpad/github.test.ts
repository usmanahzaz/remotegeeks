import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { GithubAppClient, appJwt, authorizeUrl, installUrl, isOwnOrigin, normalisePem, repoPath, signState, userCanAccessInstallation, userInstallationIds, verifyState, verifyWebhookSignature } from '../../lib/launchpad/github/app';
import { isSafeNext } from '../../lib/panel/next';
import { appMatchesPush, parsePush } from '../../lib/launchpad/github/push';
import { CoolifyProvider, brandLogLine } from '../../lib/launchpad/provider/coolify';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PEM = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();

test('app JWT is RS256, signed by the app key, valid for under 10 minutes', () => {
  const now = 1_800_000_000;
  const [h, b, sig] = appJwt('12345', PEM, now).split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'RS256', typ: 'JWT' });
  const body = JSON.parse(Buffer.from(b, 'base64url').toString());
  assert.equal(body.iss, '12345');
  assert.ok(body.exp - body.iat <= 600);
  assert.ok(crypto.createVerify('RSA-SHA256').update(`${h}.${b}`).verify(publicKey, Buffer.from(sig, 'base64url')));
});

test('private key from a Railway variable with literal \\n is accepted; junk is not', () => {
  assert.ok(normalisePem(PEM.replace(/\n/g, '\\n')).includes('\n-----END'));
  assert.equal(normalisePem('not a key'), '');
});

test('install state: bound to account + customer, tamper-proof, expires', () => {
  const secret = 'x'.repeat(64);
  const st = signState(secret, 7, 42, 1_000);
  assert.deepEqual(verifyState(secret, st, 2_000), { organisationId: 7, customerId: 42 });
  assert.equal(verifyState(secret, st.replace(/^7\./, '8.'), 2_000), null, 'another account');
  assert.equal(verifyState('y'.repeat(64), st, 2_000), null, 'another key');
  assert.equal(verifyState(secret, st, 1_000 + 31 * 60_000), null, 'expired');
  assert.equal(verifyState(secret, 'garbage', 2_000), null);
});

test('install state remembers the address the customer started on, signed (can\'t be swapped)', () => {
  const secret = 'x'.repeat(64);
  const st = signState(secret, 7, 42, 1_000, 'https://remotegeeks.com');
  assert.deepEqual(verifyState(secret, st, 2_000), { organisationId: 7, customerId: 42, origin: 'https://remotegeeks.com' });
  const parts = st.split('.');
  parts[3] = Buffer.from('https://evil.example').toString('base64url');
  assert.equal(verifyState(secret, parts.join('.'), 2_000), null, 'another address');
  assert.equal(verifyState(secret, st, 1_000 + 31 * 60_000), null, 'expired');
});

test('own addresses: the site, www, portal and staging only', () => {
  const site = 'https://remotegeeks.com';
  for (const o of ['https://remotegeeks.com', 'https://www.remotegeeks.com', 'https://portal.remotegeeks.com']) assert.equal(isOwnOrigin(o, site), true, o);
  for (const o of ['https://evil.com', 'https://remotegeeks.com.evil.com', 'https://evilremotegeeks.com', 'http://portal.remotegeeks.com', 'https://portal.remotegeeks.com/x', 'javascript:alert(1)', '']) assert.equal(isOwnOrigin(o, site), false, o);
  assert.equal(isOwnOrigin('https://www.remotegeeks.com', 'https://www.remotegeeks.com'), true);
  assert.equal(isOwnOrigin('https://remotegeeks-staging.up.railway.app', 'https://remotegeeks-staging.up.railway.app'), true);
  assert.equal(isOwnOrigin('https://other.up.railway.app', 'https://remotegeeks-staging.up.railway.app'), false);
  assert.equal(isOwnOrigin('http://localhost:3000', 'http://localhost:3000'), true);
});

test('GitHub links: sign-in first, install page for adding accounts', () => {
  assert.equal(authorizeUrl('Iv1.abc', 'a.b'), 'https://github.com/login/oauth/authorize?client_id=Iv1.abc&state=a.b');
  assert.equal(installUrl('remotegeeks-launchpad', 'a.b'), 'https://github.com/apps/remotegeeks-launchpad/installations/new?state=a.b');
});

test('after sign-in: portal pages and the GitHub return only', () => {
  for (const v of ['/panel', '/panel/launchpad', '/panel?x=1', '/api/launchpad/github/callback?code=1&state=2']) assert.equal(isSafeNext(v), true, v);
  for (const v of ['//evil.com', '/\\evil.com', 'https://evil.com', '/api/launchpad/github/webhook', '/api/users', '/panelx', '', undefined]) assert.equal(isSafeNext(v), false, String(v));
});

test('webhook signature: only the exact HMAC of the raw body passes', () => {
  const body = '{"zen":"hi"}';
  const good = `sha256=${crypto.createHmac('sha256', 'shh').update(body).digest('hex')}`;
  assert.equal(verifyWebhookSignature('shh', body, good), true);
  assert.equal(verifyWebhookSignature('shh', `${body} `, good), false);
  assert.equal(verifyWebhookSignature('other', body, good), false);
  assert.equal(verifyWebhookSignature('shh', body, null), false);
  assert.equal(verifyWebhookSignature('', body, good), false);
});

test('push events: branch pushes deploy; tags, deletions and [skip deploy] do not', () => {
  const base = { ref: 'refs/heads/main', repository: { full_name: 'kitefield/store' }, installation: { id: 99 }, head_commit: { id: 'a41f9c2deadbeef', message: 'Add checkout\n\nlong body', author: { username: 'sam' } } };
  assert.deepEqual(parsePush(base), { repo: 'kitefield/store', branch: 'main', installationId: '99', commit: { sha: 'a41f9c2', message: 'Add checkout', author: 'sam' } });
  assert.equal(parsePush({ ...base, ref: 'refs/tags/v1' }), null);
  assert.equal(parsePush({ ...base, deleted: true }), null);
  assert.equal(parsePush({ ...base, head_commit: { ...base.head_commit, message: 'docs [skip deploy]' } }), null);
  const t = parsePush(base)!;
  const app = { status: 'live', autoDeploy: true, source: { kind: 'github', repo: 'Kitefield/Store', branch: 'main' } };
  assert.equal(appMatchesPush(app, t), true);
  assert.equal(appMatchesPush({ ...app, autoDeploy: false }, t), false);
  assert.equal(appMatchesPush({ ...app, status: 'suspended' }, t), false);
  assert.equal(appMatchesPush({ ...app, source: { ...app.source, branch: 'develop' } }, t), false);
});

test('repository names are validated before they reach a URL', () => {
  assert.equal(repoPath('kitefield/store'), 'kitefield/store');
  assert.throws(() => repoPath('../../app/installations'));
  assert.throws(() => repoPath('a/b/c'));
});

/** Fake GitHub: records calls, answers from a route table. */
function fakeGithub(routes: Record<string, (url: URL, init: RequestInit) => { status?: number; body: unknown }>) {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const key = `${init.method ?? 'GET'} ${url.pathname}`;
    calls.push(`${key}${url.search}`);
    const handler = routes[key];
    const r = handler ? handler(url, init) : { status: 404, body: { message: 'Not Found' } };
    return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { fetchFn, calls };
}

test('GitHub client: one installation token reused, repos paginated, missing files are null', async () => {
  const repos = Array.from({ length: 130 }, (_, i) => ({ full_name: `kitefield/r${i}`, description: null, private: true, default_branch: 'main', pushed_at: `2026-11-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`, archived: i === 5 }));
  const { fetchFn, calls } = fakeGithub({
    'POST /app/installations/99/access_tokens': () => ({ status: 201, body: { token: 'ghs_test', expires_at: new Date(Date.now() + 3_600_000).toISOString() } }),
    'GET /installation/repositories': (u) => ({ body: { repositories: u.searchParams.get('page') === '1' ? repos.slice(0, 100) : repos.slice(100) } }),
    'GET /repos/kitefield/r1/contents/package.json': () => ({ body: '{"name":"r1"}' }),
  });
  const gh = new GithubAppClient({ appId: '1', privateKey: PEM }, fetchFn);
  const list = await gh.listRepos('99');
  assert.equal(list.length, 129, 'archived repositories are left out');
  assert.equal(await gh.readFile('99', 'kitefield/r1', 'main', 'package.json'), '{"name":"r1"}');
  assert.equal(await gh.readFile('99', 'kitefield/r1', 'main', 'missing.txt'), null);
  assert.equal(calls.filter((c) => c.startsWith('POST /app/installations/99/access_tokens')).length, 1);
});

test('install check: only installations the GitHub user can access are accepted', async () => {
  const { fetchFn } = fakeGithub({ 'GET /user/installations': () => ({ body: { installations: [{ id: 11 }, { id: 22 }] } }) });
  assert.equal(await userCanAccessInstallation('gho_x', '22', fetchFn), true);
  assert.equal(await userCanAccessInstallation('gho_x', '33', fetchFn), false);
  assert.deepEqual(await userInstallationIds('gho_x', fetchFn), ['11', '22']);
  const none = fakeGithub({ 'GET /user/installations': () => ({ body: { installations: [] } }) });
  assert.deepEqual(await userInstallationIds('gho_x', none.fetchFn), [], 'signed in, nothing installed yet');
  const down = fakeGithub({ 'GET /user/installations': () => ({ status: 500, body: {} }) });
  assert.equal(await userInstallationIds('gho_x', down.fetchFn), null, 'GitHub unreachable is not "nothing installed"');
});

test('Coolify: a GitHub source per installation, reused when it already exists', async () => {
  const created: unknown[] = [];
  let existing = [{ uuid: 'src-11', app_id: 1, installation_id: 11 }];
  const fetchFn = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/github-apps') && (init.method ?? 'GET') === 'GET') return new Response(JSON.stringify(existing));
    if (url.pathname.endsWith('/github-apps') && init.method === 'POST') {
      const body = JSON.parse(String(init.body));
      created.push(body);
      existing = [...existing, { uuid: 'src-22', app_id: 1, installation_id: 22 }];
      return new Response(JSON.stringify({ uuid: 'src-22' }), { status: 201 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  const c = new CoolifyProvider({ url: 'https://coolify.test', token: 't', fetch: fetchFn, retries: 1, github: { appId: '1', clientId: 'Iv1.x', clientSecret: 's', keyUuid: 'key-1' } });
  assert.equal(await c.githubSourceFor('11'), 'src-11');
  assert.equal(await c.githubSourceFor('22'), 'src-22');
  assert.equal(await c.githubSourceFor('22'), 'src-22');
  assert.equal(created.length, 1);
  assert.equal((created[0] as { installation_id: number; private_key_uuid: string }).installation_id, 22);
  assert.equal((created[0] as { private_key_uuid: string }).private_key_uuid, 'key-1');
  await assert.rejects(() => c.githubSourceFor('../x'));
});

test('Coolify: a non-production environment is created in the project once, then reused', async () => {
  const calls: string[] = [];
  let envs = [{ name: 'production' }];
  const fetchFn = (async (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const key = `${init.method ?? 'GET'} ${url.pathname.replace(/^\/api\/v1/, '')}`;
    calls.push(key);
    if (key === 'GET /projects/prj-1/environments') return new Response(JSON.stringify(envs));
    if (key === 'POST /projects/prj-1/environments') { envs = [...envs, { name: JSON.parse(String(init.body)).name }]; return new Response('{"uuid":"env-1"}', { status: 201 }); }
    if (key === 'POST /databases/redis') { assert.equal(JSON.parse(String(init.body)).environment_name, 'staging'); return new Response('{"uuid":"db-1"}', { status: 201 }); }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  const c = new CoolifyProvider({ url: 'https://coolify.test', token: 't', fetch: fetchFn, retries: 1, serverUuid: 'srv-1', environment: 'staging' });
  await c.createDatabase('prj-1', { engine: 'redis', name: 'a' });
  await c.createDatabase('prj-1', { engine: 'redis', name: 'b' });
  assert.equal(calls.filter((k) => k === 'POST /projects/prj-1/environments').length, 1);
  assert.equal(calls.filter((k) => k === 'GET /projects/prj-1/environments').length, 1);
});

test('build and runtime logs never show the engine name to customers', () => {
  assert.equal(brandLogLine('Preparing container with helper image: docker.io/coollabsio/coolify-helper:1.0.19'), 'Preparing the Launchpad build environment.');
  assert.equal(brandLogLine("Generating nixpacks configuration with: nixpacks plan -f json --env 'COOLIFY_URL=https://a.remotegeeks.online' --env 'SECRET=x'"), 'Generating the build plan.');
  assert.equal(brandLogLine('Coolify started the coolify proxy (COOLIFY_FQDN set)'), 'Launchpad started the launchpad proxy (LAUNCHPAD_FQDN set)');
  assert.equal(brandLogLine('npm run build'), 'npm run build');
  for (const l of ['Preparing container with helper image: docker.io/coollabsio/coolify-helper:1.0.19', 'Rolling update completed.']) assert.doesNotMatch(brandLogLine(l), /coolify|coollabs/i);
});

test('start commands: LAUNCHPAD_ variables, engine variables cleared, accepted by the engine, logs show the original', async () => {
  const { wrapStartCommand } = await import('../../lib/launchpad/provider/coolify');
  // Coolify 4.7.10 ValidationPatterns::SHELL_SAFE_COMMAND_PATTERN
  const SAFE = /^(?:[ \t]+|&&|\|\||"[^"$`\\\n\r]*"|'[^'\n\r]*'|[a-zA-Z0-9._\-/=:@,+[\]{}#%^~*?!]+)+$/;
  for (const cmd of ['npm run start', 'npm run migrate && npm start', 'node dist/server.js --port=3000', 'python -m gunicorn app:app']) {
    const w = wrapStartCommand(cmd);
    assert.match(w, SAFE, cmd);
    assert.match(w, /LAUNCHPAD_URL=/);
    assert.doesNotMatch(w, /\\/, 'no backslashes (Nixpacks JSON CMD)');
    // Nixpacks writes CMD ["<cmd with \" escaped>"]: it must parse back to the same command
    assert.deepEqual(JSON.parse(`["${w.replace(/"/g, '\\"')}"]`), [w]);
    assert.equal(brandLogLine(`Start command: ${w}`), `Start command: ${cmd}`);
  }
  assert.match(wrapStartCommand('npm start'), /exec npm start'$/);
  assert.doesNotMatch(wrapStartCommand('a && b'), /exec a/);
  assert.equal(wrapStartCommand("node -e 'x'"), "node -e 'x'", 'single quotes: left as is');
  assert.equal(wrapStartCommand(''), '');
  assert.equal(wrapStartCommand(wrapStartCommand('npm start')), wrapStartCommand('npm start'), 'never wrapped twice');
});

test('linking a GitHub installation: personal account only by its owner; organisation only by someone who can read all its repositories', async () => {
  const { userMayLinkInstallation } = await import('../../lib/launchpad/github/app');
  const fake = (userLogin: string, visible: string[]) => (async (url: string) => {
    const u = String(url);
    if (u.endsWith('/user')) return new Response(JSON.stringify({ login: userLogin }), { status: 200 });
    if (u.includes('/user/installations/')) return new Response(JSON.stringify({ repositories: visible.map((full_name) => ({ full_name })) }), { status: 200 });
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  const all = async () => [{ fullName: 'acme/site' }, { fullName: 'acme/secret' }];
  assert.equal(await userMayLinkInstallation('t', { id: 1, account: { login: 'sam', type: 'User' } }, all, fake('sam', [])), true);
  assert.equal(await userMayLinkInstallation('t', { id: 1, account: { login: 'sam', type: 'User' } }, all, fake('eve', [])), false);
  assert.equal(await userMayLinkInstallation('t', { id: 2, account: { login: 'acme', type: 'Organization' } }, all, fake('eve', ['acme/site'])), false, 'member who sees one repository');
  assert.equal(await userMayLinkInstallation('t', { id: 2, account: { login: 'acme', type: 'Organization' } }, all, fake('boss', ['acme/site', 'acme/secret'])), true);
});
