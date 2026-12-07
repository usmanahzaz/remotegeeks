import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateAddress } from '../../lib/launchpad/provider/coolify';
import { toProposal } from '../../lib/launchpad/ai/tools';

test('HTTPS probe refuses private and reserved addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1'])
    assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '104.16.1.1', '172.32.0.1', '2606:4700::1'])
    assert.equal(isPrivateAddress(ip), false, ip);
});

test('assistant proposals that change commands or set model-written values need a second confirmation', () => {
  assert.equal(toProposal('set_build_commands', { install_command: null, build_command: null, start_command: 'npm start', reason: 'x' })?.destructive, true);
  assert.equal(toProposal('set_env_var', { key: 'NODE_ENV', value: 'production', reason: 'x' })?.destructive, true);
  assert.equal(toProposal('set_env_var', { key: 'API_KEY', value: null, reason: 'x' })?.destructive, false);
  assert.equal(toProposal('set_port', { port: 3000, reason: 'x' })?.destructive, false);
});

test('storage agent: Google-signed server identity, right site, project and server only', async () => {
  const crypto = await import('node:crypto');
  const { verifyServerIdentity, agentAuthorised } = await import('../../lib/launchpad/storage');
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...(publicKey.export({ format: 'jwk' }) as { n: string; e: string; kty: string }), kid: 'k1' };
  const keys = async () => [jwk];
  const now = 1_800_000_000_000;
  const sign = (claims: object, kid = 'k1') => {
    const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })).toString('base64url');
    const b = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${h}.${b}.${crypto.createSign('RSA-SHA256').update(`${h}.${b}`).sign(privateKey).toString('base64url')}`;
  };
  const good = { iss: 'https://accounts.google.com', aud: 'https://portal.remotegeeks.com', iat: now / 1000 - 10, exp: now / 1000 + 3000, google: { compute_engine: { project_id: 'remotegeeks-launchpad', instance_name: 'lp-app-1', zone: 'us-central1-a' } } };
  const v = (t: string, aud = 'https://portal.remotegeeks.com') => verifyServerIdentity(t, aud, { now, keys });
  assert.equal(await v(sign(good)), 'lp-app-1');
  assert.equal(await v(sign(good), 'https://remotegeeks-staging.up.railway.app'), null, 'token for another site');
  assert.equal(await v(sign({ ...good, google: { compute_engine: { ...good.google.compute_engine, project_id: 'someone-else' } } })), null, 'another project');
  assert.equal(await v(sign({ ...good, google: { compute_engine: { ...good.google.compute_engine, instance_name: 'lp-control' } } })), null, 'not an app server');
  assert.equal(await v(sign({ ...good, exp: now / 1000 - 600 })), null, 'expired');
  assert.equal(await v(sign({ ...good, iss: 'https://evil.example' })), null, 'not issued by Google');
  assert.equal(await v(sign(good, 'other-kid')), null, 'unknown signing key');
  const t = sign(good); assert.equal(await v(`${t.slice(0, -4)}AAAA`), null, 'tampered signature');
  const forged = sign(good).split('.'); forged[1] = Buffer.from(JSON.stringify({ ...good, google: { compute_engine: { ...good.google.compute_engine, instance_name: 'lp-app-9' } } })).toString('base64url');
  assert.equal(await v(forged.join('.')), null, 'edited claims');
  // Optional shared secret for servers outside Google Cloud
  const before = process.env.LAUNCHPAD_STORAGE_AGENT_SECRET;
  try {
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = 'k'.repeat(40);
    assert.equal(await agentAuthorised(`Bearer ${'k'.repeat(40)}`, 'x'), true);
    assert.equal(await agentAuthorised(`Bearer ${'k'.repeat(39)}x`, 'x'), false);
    assert.equal(await agentAuthorised(null, 'x'), false);
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = 'short';
    assert.equal(await agentAuthorised('Bearer short', 'x'), false, 'weak secrets are refused');
  } finally {
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = before;
  }
});

test('agent auth: token audience comes from our own settings (never the Host header); secret compare never throws', async () => {
  const { agentAudiences, sameSecret, agentAuthorised } = await import('../../lib/launchpad/storage');
  const before = { site: process.env.NEXT_PUBLIC_SERVER_URL, secret: process.env.LAUNCHPAD_STORAGE_AGENT_SECRET, req: process.env.LAUNCHPAD_AGENT_REQUIRE_SECRET };
  try {
    process.env.NEXT_PUBLIC_SERVER_URL = 'https://remotegeeks.com';
    const aud = agentAudiences();
    for (const a of ['https://remotegeeks.com', 'https://www.remotegeeks.com', 'https://portal.remotegeeks.com']) assert.ok(aud.includes(a), a);
    assert.ok(!aud.some((a) => a.includes('evil')), 'nothing from outside the configuration');
    // Same length in characters, different in bytes: refused, not a crash
    assert.equal(sameSecret('é'.repeat(40), 'k'.repeat(40)), false);
    assert.equal(sameSecret('k'.repeat(40), 'k'.repeat(40)), true);
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = 'k'.repeat(40);
    assert.equal(await agentAuthorised(`Bearer ${'é'.repeat(40)}`), false);
    // Secret-only mode refuses identity tokens before checking them
    process.env.LAUNCHPAD_AGENT_REQUIRE_SECRET = 'true';
    assert.equal(await agentAuthorised('Bearer a.b.c'), false);
    assert.equal(await agentAuthorised(`Bearer ${'k'.repeat(40)}`), true);
  } finally {
    process.env.NEXT_PUBLIC_SERVER_URL = before.site;
    process.env.LAUNCHPAD_STORAGE_AGENT_SECRET = before.secret;
    process.env.LAUNCHPAD_AGENT_REQUIRE_SECRET = before.req;
  }
});

test('visitor IP: CF-Connecting-IP is trusted only when the connection really came from Cloudflare', async () => {
  const { ipFrom, isCloudflare } = await import('../../lib/client-ip');
  const h = (o: Record<string, string>) => new Headers(o);
  assert.equal(isCloudflare('172.70.1.2'), true);
  assert.equal(isCloudflare('2606:4700:10::1'), true);
  assert.equal(isCloudflare('8.8.8.8'), false);
  assert.equal(ipFrom(h({ 'x-real-ip': '172.70.1.2', 'cf-connecting-ip': '203.0.113.9' })), '203.0.113.9', 'through Cloudflare: the visitor');
  assert.equal(ipFrom(h({ 'x-real-ip': '198.51.100.7', 'cf-connecting-ip': '203.0.113.9' })), '198.51.100.7', 'direct: a forged header is ignored');
  assert.equal(ipFrom(h({ 'x-forwarded-for': '1.1.1.1, 198.51.100.7' })), '198.51.100.7');
});
