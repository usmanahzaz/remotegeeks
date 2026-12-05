import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { KUMA_HOOK, KUMA_IMAGE, N8N_HOOKS, N8N_IMAGE, findTemplate, ownerPassword, type AppTemplate } from '../../lib/launchpad/templates';
import { loginToken } from '../../lib/launchpad/login-token';

const ctx = {
  db: null, setupToken: 't', siteUrl: 'https://flow-ab1.example.app', title: 'x', loginKey: 'key',
  owner: { user: 'sam', password: 'Pw1-secret', email: 'Sam@Example.com', firstName: 'Sam', lastName: 'Lee' },
};

/** The sign-in check each hook carries, run on its own: valid once, then refused; forged, expired and far-future links refused. */
function checker(hook: string) {
  const src = /function valid\(token, key\) \{[\s\S]*?\n\}/.exec(hook)?.[0];
  assert.ok(src, 'hook has the sign-in check');
  return new Function('crypto', 'used', `${src}; return valid;`)(crypto, new Map()) as (t: string, k: string) => boolean;
}

for (const [name, hook] of [['n8n', N8N_HOOKS], ['Uptime Kuma', KUMA_HOOK]] as const) {
  test(`${name} sign-in check: signed, short-lived, single use`, () => {
    const valid = checker(hook);
    const tok = loginToken('k');
    assert.equal(valid(tok, 'other'), false, 'other key');
    assert.equal(valid(tok, 'k'), true, 'first use');
    assert.equal(valid(tok, 'k'), false, 'second use');
    assert.equal(valid(loginToken('k', Date.now() - 300_000), 'k'), false, 'expired');
    assert.equal(valid(loginToken('k', Date.now(), 3600), 'k'), false, 'too far ahead');
    assert.equal(valid('nonsense', 'k'), false);
    assert.ok(hook.includes('timingSafeEqual') && !/coolify/i.test(hook));
  });
}

test('n8n recipe: pinned image, data in /data as n8n’s user, owner from variables, readable password removed', () => {
  const t = findTemplate('n8n') as AppTemplate;
  const df = t.recipe();
  assert.ok(df.startsWith(`FROM ${N8N_IMAGE}\n`) && /:\d+\.\d+\.\d+$/.test(N8N_IMAGE));
  assert.match(df, /chown node:node \/data/);
  assert.match(df, /\nUSER node\n/);
  assert.match(df, /N8N_USER_FOLDER=\/data /);
  assert.match(df, /EXTERNAL_HOOK_FILES=\/usr\/local\/lib\/launchpad\/n8n-hooks\.js/);
  assert.match(df, /ENTRYPOINT \["tini", "--"\]/);
  const start = Buffer.from(/echo (\S+) \| base64 -d > \/usr\/local\/lib\/launchpad\/start\.sh/.exec(df)![1], 'base64').toString();
  assert.match(start, /N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true/);
  assert.match(start, /unset N8N_OWNER_PASSWORD\nexec \/docker-entrypoint\.sh/);
  assert.ok(df.split('\n').filter((l) => !l.startsWith('CMD ')).every((l) => !/coolify/i.test(l)), 'only the start line names the engine, to hide its variables');
  const env = Object.fromEntries(t.env(ctx).map((v) => [v.key, v.value]));
  assert.equal(env.N8N_INSTANCE_OWNER_EMAIL, 'sam@example.com');
  assert.equal(env.WEBHOOK_URL, 'https://flow-ab1.example.app/');
  assert.equal(env.N8N_HOST, 'flow-ab1.example.app');
  assert.equal(env.N8N_OWNER_PASSWORD, 'Pw1-secret');
  assert.equal(t.port, 5678);
  assert.equal(t.healthCheckPath, '/healthz/readiness');
  assert.ok(t.account && !t.database);
});

test('Uptime Kuma recipe: pinned image, SQLite in /data, owner made before setup, sign-in page', () => {
  const t = findTemplate('uptime-kuma') as AppTemplate;
  const df = t.recipe();
  assert.ok(df.startsWith(`FROM ${KUMA_IMAGE}\n`) && /:\d+\.\d+\.\d+$/.test(KUMA_IMAGE));
  assert.match(df, /DATA_DIR=\/data\/ UPTIME_KUMA_DB_TYPE=sqlite/);
  assert.match(df, /node --require \/usr\/local\/lib\/launchpad\/kuma-hook\.js server\/server\.js/);
  assert.match(KUMA_HOOK, /out\.patch = async function/);
  assert.match(KUMA_HOOK, /count === 0\) \{/);
  assert.match(KUMA_HOOK, /delete process\.env\.KUMA_ADMIN_PASSWORD/);
  assert.match(KUMA_HOOK, /\.replace\(\/<\/g, '\\\\u003c'\)/, 'session is safe inside the page');
  const env = Object.fromEntries(t.env(ctx).map((v) => [v.key, v.value]));
  assert.deepEqual(Object.keys(env).sort(), ['KUMA_ADMIN_PASSWORD', 'KUMA_ADMIN_USER', 'LAUNCHPAD_LOGIN_KEY']);
  assert.equal(t.account?.emailKey, undefined);
});

test('owner passwords have capitals, small letters and digits', () => {
  for (let i = 0; i < 200; i++) {
    const p = ownerPassword();
    assert.ok(p.length >= 20 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p));
  }
});
