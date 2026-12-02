import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  authorizationServerMetadata, bearerChallenge, checkAuthorize, clientCredentials, parseScopes, pkceMatches, protectedResourceMetadata,
  readForm, redirectMatches, resourceFor, validRedirectUri, withParams,
} from '../../lib/launchpad/oauth/core';

const ORIGIN = 'https://portal.remotegeeks.com';
const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';
const verifier = 'v'.repeat(20) + crypto.randomBytes(24).toString('base64url');
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
const good = { response_type: 'code', client_id: 'lpc_x', redirect_uri: CLAUDE, state: 'st8', code_challenge: challenge, code_challenge_method: 'S256' };

test('discovery documents say what Claude looks for', () => {
  const pr = protectedResourceMetadata(ORIGIN);
  assert.equal(pr.resource, 'https://portal.remotegeeks.com/api/launchpad/mcp', 'resource must equal the MCP URL exactly');
  assert.deepEqual(pr.authorization_servers, [ORIGIN]);
  const as = authorizationServerMetadata(ORIGIN);
  assert.equal(as.issuer, ORIGIN);
  assert.ok(as.code_challenge_methods_supported.includes('S256'));
  assert.ok(as.token_endpoint_auth_methods_supported.includes('none'), 'Claude registers as a public client');
  assert.ok(as.registration_endpoint.endsWith('/api/launchpad/oauth/register'));
  assert.ok(as.scopes_supported.includes('offline_access'), 'so Claude asks for refresh tokens');
  assert.match(bearerChallenge(ORIGIN), /^Bearer resource_metadata="https:\/\/portal\.remotegeeks\.com\/\.well-known\/oauth-protected-resource\/api\/launchpad\/mcp", scope="read deploy configure domains"$/);
  assert.match(bearerChallenge(ORIGIN, 'invalid_token'), /error="invalid_token"$/);
});

test('redirect addresses: HTTPS or this computer only, exact match except loopback ports', () => {
  for (const u of [CLAUDE, 'http://localhost:3118/callback', 'http://127.0.0.1/callback', 'http://[::1]:9000/cb']) assert.equal(validRedirectUri(u), true, u);
  for (const u of ['http://evil.com/cb', 'https://x.com/cb#frag', 'javascript:alert(1)', 'https://user:pw@x.com/', 'ftp://x', '', 42]) assert.equal(validRedirectUri(u), false, String(u));
  assert.equal(redirectMatches([CLAUDE], CLAUDE), true);
  assert.equal(redirectMatches([CLAUDE], `${CLAUDE}/x`), false);
  assert.equal(redirectMatches([CLAUDE], 'https://claude.ai/api/mcp/auth_callback?x=1'), false);
  assert.equal(redirectMatches(['http://localhost/callback'], 'http://localhost:51234/callback'), true, 'Claude Code picks a free port');
  assert.equal(redirectMatches(['http://localhost/callback'], 'http://localhost:51234/other'), false);
  assert.equal(redirectMatches(['http://127.0.0.1/callback'], 'http://localhost:5000/callback'), false, 'host must match');
  assert.equal(redirectMatches(['https://a.com/cb'], 'https://a.com:444/cb'), false, 'ports only float on loopback');
});

test('PKCE S256', () => {
  assert.equal(pkceMatches(verifier, challenge), true);
  assert.equal(pkceMatches(`${verifier}x`, challenge), false);
  assert.equal(pkceMatches('short', challenge), false);
  assert.equal(pkceMatches(undefined, challenge), false);
});

test('permissions: unknown ignored, none asked = all, read always included', () => {
  assert.deepEqual(parseScopes('deploy'), ['read', 'deploy']);
  assert.deepEqual(parseScopes('read deploy configure domains offline_access'), ['read', 'deploy', 'configure', 'domains']);
  assert.deepEqual(parseScopes(''), ['read', 'deploy', 'configure', 'domains']);
  assert.deepEqual(parseScopes('offline_access admin'), ['read', 'deploy', 'configure', 'domains']);
});

test('sign-in request checks: bad app or address is shown, never redirected', () => {
  const client = { redirectUris: [CLAUDE] };
  const ok = checkAuthorize(good, client, ORIGIN);
  assert.ok(ok.ok && ok.redirectUri === CLAUDE && ok.resource === resourceFor(ORIGIN) && ok.state === 'st8');
  assert.ok(!checkAuthorize(good, null, ORIGIN).ok && 'show' in checkAuthorize(good, null, ORIGIN));
  const evil = checkAuthorize({ ...good, redirect_uri: 'https://evil.com/cb' }, client, ORIGIN);
  assert.ok(!evil.ok && 'show' in evil, 'unregistered address: show an error, do not redirect there');
  const noUri = checkAuthorize({ ...good, redirect_uri: undefined }, client, ORIGIN);
  assert.ok(noUri.ok && noUri.redirectUri === CLAUDE, 'one registered address may be implied');
});

test('sign-in request checks: other problems go back to the app as OAuth errors', () => {
  const client = { redirectUris: [CLAUDE] };
  const err = (p: object) => { const r = checkAuthorize({ ...good, ...p }, client, ORIGIN); assert.ok(!r.ok && 'redirect' in r); return new URL((r as { redirect: string }).redirect); };
  let u = err({ code_challenge: undefined });
  assert.equal(u.searchParams.get('error'), 'invalid_request');
  assert.equal(u.searchParams.get('state'), 'st8');
  assert.equal(u.searchParams.get('iss'), ORIGIN);
  assert.equal(err({ code_challenge_method: 'plain' }).searchParams.get('error'), 'invalid_request');
  assert.equal(err({ response_type: 'token' }).searchParams.get('error'), 'unsupported_response_type');
  u = err({ resource: 'https://other.example/mcp' });
  assert.equal(u.searchParams.get('error'), 'invalid_target');
  const withSlash = checkAuthorize({ ...good, resource: `${resourceFor(ORIGIN)}/` }, client, ORIGIN);
  assert.ok(withSlash.ok, 'trailing slash on resource is the same address');
});

test('code goes back with state and iss', () => {
  const u = new URL(withParams(CLAUDE, { code: 'c1', state: 'st8', iss: ORIGIN }));
  assert.equal(u.origin + u.pathname, CLAUDE);
  assert.deepEqual([u.searchParams.get('code'), u.searchParams.get('state'), u.searchParams.get('iss')], ['c1', 'st8', ORIGIN]);
});

test('token requests: form or JSON, client from Basic or the form', async () => {
  const form = await readForm(new Request('https://x/t', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=authorization_code&code=abc&client_id=lpc_1' }));
  assert.equal(form.get('code'), 'abc');
  const json = await readForm(new Request('https://x/t', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"grant_type":"refresh_token","refresh_token":"r","n":1}' }));
  assert.equal(json.get('refresh_token'), 'r');
  assert.equal(json.get('n'), null);
  assert.deepEqual(clientCredentials(form, null), { clientId: 'lpc_1', clientSecret: undefined, basic: false });
  const basic = `Basic ${Buffer.from('lpc_2:s%3Acret').toString('base64')}`;
  assert.deepEqual(clientCredentials(form, basic), { clientId: 'lpc_2', clientSecret: 's:cret', basic: true });
});
