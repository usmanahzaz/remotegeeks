import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_TOOLS, LOOKUP_TOOLS, SUGGEST_TOOLS, forModel, isLookup, sanitize } from '../../lib/launchpad/ai/account-tools';

test('no tool lets the model pick an account: the account always comes from the signed-in session', () => {
  for (const t of ACCOUNT_TOOLS) {
    const props = Object.keys(t.input_schema.properties as Record<string, unknown>);
    for (const p of props) assert.ok(!/org|organisation|account|customer|user|tenant/i.test(p), `${t.name} takes ${p}`);
    assert.equal((t.input_schema as { additionalProperties?: boolean }).additionalProperties, false, `${t.name} accepts extra fields`);
  }
  assert.equal(new Set(ACCOUNT_TOOLS.map((t) => t.name)).size, ACCOUNT_TOOLS.length);
});

test('lookups only read; every suggestion names the app it is for', () => {
  for (const t of LOOKUP_TOOLS) assert.ok(isLookup(t.name));
  for (const t of SUGGEST_TOOLS) {
    assert.ok(!isLookup(t.name), `${t.name} would run without the customer`);
    assert.ok((t.input_schema.required as readonly string[]).includes('app'), `${t.name} has no app`);
  }
  // Nothing that deletes apps, databases or changes billing exists at all
  for (const t of ACCOUNT_TOOLS) assert.ok(!/delete_app|delete_database|billing|plan_change|cancel|payment/i.test(t.name), t.name);
});

test('system details never reach the model', () => {
  const raw = 'Pulling coollabs image on 10.0.1.12 via coolify; proxy traefik at 172.18.0.4:8080; server 34.89.12.7:22; db host app-db.internal; resource k8s0g4wc0swc0c4kgww8kgo0 started; Listening on 0.0.0.0:3000';
  const out = sanitize(raw);
  for (const bad of ['coolify', 'traefik', '10.0.1.12', '172.18.0.4', '34.89.12.7', 'app-db.internal', 'k8s0g4wc0swc0c4kgww8kgo0']) assert.ok(!out.toLowerCase().includes(bad), `${bad} leaked: ${out}`);
  assert.match(out, /0\.0\.0\.0:3000/); // the app's own port binding stays: it explains health check problems
});

test('logs lose secret values and credentials; structured data keeps commit ids', () => {
  const log = sanitize('connecting postgres://app:hunter2pass@db:5432/app with API_KEY=sk_live_abcdefghijklmnop and value s3cr3t-value', ['s3cr3t-value']);
  assert.ok(!log.includes('hunter2pass') && !log.includes('sk_live_abcdefghijklmnop') && !log.includes('s3cr3t-value'), log);
  const sha = 'a'.repeat(40);
  assert.ok(forModel({ commit: sha }).includes(sha));
  assert.ok(forModel('x'.repeat(20_000)).length < 12_100);
});
