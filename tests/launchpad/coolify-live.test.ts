import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CoolifyProvider } from '../../lib/launchpad/provider/coolify';

/*
 * Runs against a REAL Coolify instance. Skipped unless COOLIFY_API_URL and COOLIFY_API_TOKEN are set.
 * Read-only by default. Set COOLIFY_LIVE_WRITE=1 to also create and delete a throwaway project
 * (and, with COOLIFY_SERVER_UUID, a throwaway Redis database). Never run against production data.
 */

const url = process.env.COOLIFY_API_URL;
const token = process.env.COOLIFY_API_TOKEN;
const skip = !url || !token ? 'COOLIFY_API_URL / COOLIFY_API_TOKEN not set' : false;
const write = process.env.COOLIFY_LIVE_WRITE === '1';
const p = () => new CoolifyProvider({ url: url!, token: token!, serverUuid: process.env.COOLIFY_SERVER_UUID, githubAppUuid: process.env.COOLIFY_GITHUB_APP_UUID, environment: process.env.COOLIFY_ENVIRONMENT });

test('live: lists servers and their resources', { skip }, async () => {
  const servers = await p().listServers();
  assert.ok(Array.isArray(servers));
  for (const s of servers) assert.ok(typeof (await p().getServerCapacity(s.ref)).apps === 'number');
});

test('live: create and delete a throwaway project', { skip: skip || (!write && 'set COOLIFY_LIVE_WRITE=1') }, async () => {
  const { ref } = await p().createProject(`launchpad-test-${Date.now()}`);
  assert.ok(ref);
  await p().deleteProject(ref);
});

test('live: create, read and delete a throwaway Redis database', { skip: skip || (!write && 'set COOLIFY_LIVE_WRITE=1') || (!process.env.COOLIFY_SERVER_UUID && 'COOLIFY_SERVER_UUID not set') }, async () => {
  const prov = p();
  const { ref: prj } = await prov.createProject(`launchpad-test-${Date.now()}`);
  try {
    const { ref } = await prov.createDatabase(prj, { engine: 'redis', name: 'launchpad-test' });
    try {
      const c = await prov.getDatabaseConnectionInfo(ref).catch(() => null); // may still be starting
      if (c) assert.equal(c.engine, 'redis');
    } finally {
      await prov.deleteDatabase(ref);
    }
  } finally {
    await prov.deleteProject(prj).catch(() => undefined);
  }
});
