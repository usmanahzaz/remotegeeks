import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caaAllowsLetsEncrypt, evaluateDns, isCloudflareIp, type DnsAnswers, type DnsTarget } from '../../lib/launchpad/dns-check';
import { nextCheckDelay, normaliseHostname, isApex } from '../../lib/launchpad/domains';

const SUB: DnsTarget = { host: 'shop.example.com', token: 'abc123', apex: false, cnameTarget: 'store-7k2.remotegeeks.online', serverIp: '203.0.113.10' };
const APEX: DnsTarget = { ...SUB, host: 'example.com', apex: true };
const none: DnsAnswers = { txt: [], cname: [], a: [], aaaa: [], caa: [] };
const codes = (v: ReturnType<typeof evaluateDns>) => v.problems.map((p) => p.code);

test('nothing set yet: pending, both records missing', () => {
  const v = evaluateDns(SUB, none);
  assert.equal(v.status, 'pending');
  assert.deepEqual(codes(v), ['txt_missing', 'route_missing']);
});

test('subdomain with TXT + CNAME: ok', () => {
  const v = evaluateDns(SUB, { ...none, txt: ['launchpad-verify=abc123'], cname: ['store-7k2.remotegeeks.online.'], a: ['203.0.113.10'] });
  assert.equal(v.status, 'ok');
  assert.deepEqual(v.problems, []);
});

test('apex needs the A record to the app server', () => {
  assert.equal(evaluateDns(APEX, { ...none, txt: ['launchpad-verify=abc123'], a: ['203.0.113.10'] }).status, 'ok');
  const wrong = evaluateDns(APEX, { ...none, txt: ['launchpad-verify=abc123'], a: ['198.51.100.7'] });
  assert.equal(wrong.status, 'wrong');
  assert.deepEqual(codes(wrong), ['route_wrong']);
  assert.match(wrong.problems[0].text, /198\.51\.100\.7/);
});

test('wrong TXT value is not accepted (ownership proof)', () => {
  const v = evaluateDns(SUB, { ...none, txt: ['launchpad-verify=someone-else'], cname: ['store-7k2.remotegeeks.online'] });
  assert.equal(v.txtOk, false);
  assert.notEqual(v.status, 'ok');
});

test('Cloudflare proxy (orange cloud) is detected and explained', () => {
  const v = evaluateDns(SUB, { ...none, txt: ['launchpad-verify=abc123'], a: ['104.21.3.4', '172.67.1.2'] });
  assert.equal(v.routeOk, false);
  assert.deepEqual(codes(v), ['cloudflare_proxy']);
  assert.equal(isCloudflareIp('104.21.3.4'), true);
  assert.equal(isCloudflareIp('203.0.113.10'), false);
});

test('stray AAAA record blocks (IPv6 visitors would reach the old site)', () => {
  const v = evaluateDns(APEX, { ...none, txt: ['launchpad-verify=abc123'], a: ['203.0.113.10'], aaaa: ['2001:db8::1'] });
  assert.deepEqual(codes(v), ['aaaa_wrong']);
  assert.notEqual(v.status, 'ok');
});

test('CAA must allow Let’s Encrypt when present', () => {
  assert.equal(caaAllowsLetsEncrypt([]), true);
  assert.equal(caaAllowsLetsEncrypt(['0 issue "letsencrypt.org"', '0 issue "digicert.com"']), true);
  assert.equal(caaAllowsLetsEncrypt(['0 issue "digicert.com"']), false);
  assert.equal(caaAllowsLetsEncrypt(['0 iodef "mailto:sec@example.com"']), true);
  const v = evaluateDns(SUB, { ...none, txt: ['launchpad-verify=abc123'], cname: ['store-7k2.remotegeeks.online'], caa: ['0 issue "sectigo.com"'] });
  assert.deepEqual(codes(v), ['caa_blocks']);
  assert.notEqual(v.status, 'ok');
});

test('hostnames are normalised and validated', () => {
  assert.equal(normaliseHostname('https://Shop.Example.com/path?x=1'), 'shop.example.com');
  assert.equal(normaliseHostname('example.com.'), 'example.com');
  assert.equal(normaliseHostname('1.2.3.4'), null);
  assert.equal(normaliseHostname('not a domain'), null);
  assert.equal(isApex('example.co.uk'), true);
  assert.equal(isApex('shop.example.co.uk'), false);
  assert.equal(isApex('example.com'), true);
});

test('checks back off over time', () => {
  const t0 = Date.UTC(2026, 11, 1);
  const added = new Date(t0).toISOString();
  assert.equal(nextCheckDelay(added, t0 + 5 * 60_000), 60_000);
  assert.equal(nextCheckDelay(added, t0 + 60 * 60_000), 5 * 60_000);
  assert.equal(nextCheckDelay(added, t0 + 24 * 3_600_000), 30 * 60_000);
  assert.equal(nextCheckDelay(added, t0 + 3 * 86_400_000), 6 * 3_600_000);
});
