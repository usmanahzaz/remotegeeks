import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { MockProvider, type MockAppView } from '../../lib/launchpad/provider/mock';

const view = (over: Partial<MockAppView>): MockAppView => ({
  name: 'x', repo: 'kitefield/store', framework: 'Next.js', buildPack: 'nixpacks', port: 3000, envKeys: [], limits: { cpus: 0.5, memoryMb: 512 }, running: true, ...over,
});

async function runTo(p: MockProvider, appRef: string, ms: number) {
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  try {
    const { deploymentRef } = await p.deploy(appRef);
    mock.timers.tick(ms);
    return { deploymentRef, info: await p.getDeploymentStatus(deploymentRef), logs: await p.getBuildLogs(deploymentRef, 0) };
  } finally {
    mock.timers.reset();
  }
}

test('a correct app goes queued → building → live, with a full build log', async () => {
  const p = new MockProvider(async () => view({}));
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  try {
    const { deploymentRef } = await p.deploy('app1');
    assert.equal((await p.getDeploymentStatus(deploymentRef)).status, 'queued');
    mock.timers.tick(5_000);
    assert.equal((await p.getDeploymentStatus(deploymentRef)).status, 'building');
    mock.timers.tick(30_000);
    const info = await p.getDeploymentStatus(deploymentRef);
    assert.equal(info.status, 'live');
    const logs = await p.getBuildLogs(deploymentRef, 0);
    assert.equal(logs.done, true);
    assert.ok(logs.lines.some((l) => l.text.startsWith('Live.')));
    // Offsets let the browser resume a stream
    const tail = await p.getBuildLogs(deploymentRef, logs.next - 1);
    assert.equal(tail.lines.length, 1);
  } finally { mock.timers.reset(); }
});

test('wrong port fails the health check with a plain-language fix', async () => {
  const p = new MockProvider(async () => view({ repo: 'kitefield/flask-dashboard', port: 8000 }));
  const { info } = await runTo(p, 'app2', 40_000);
  assert.equal(info.status, 'failed');
  assert.match(info.error!.hint!, /5001/);
});

test('missing required variable crashes on start', async () => {
  const p = new MockProvider(async () => view({ repo: 'kitefield/express-api', port: 8080 }));
  const { info } = await runTo(p, 'app3', 40_000);
  assert.equal(info.status, 'failed');
  assert.match(info.error!.summary, /DATABASE_URL/);
});

test('setting the variable fixes it on the next deploy', async () => {
  const p = new MockProvider(async () => view({ repo: 'kitefield/express-api', port: 8080, envKeys: ['DATABASE_URL'] }));
  const { info } = await runTo(p, 'app4', 40_000);
  assert.equal(info.status, 'live');
});

test('a build error fails early and never says the app went live', async () => {
  const p = new MockProvider(async () => view({ repo: 'kitefield/payments' }));
  const { info, logs } = await runTo(p, 'app5', 15_000);
  assert.equal(info.status, 'failed');
  assert.match(info.error!.summary, /stripe/);
  assert.ok(!logs.lines.some((l) => l.text.startsWith('Live.')));
});

test('rollbacks always succeed in the simulation', async () => {
  const p = new MockProvider(async () => view({ repo: 'kitefield/payments' }));
  mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  try {
    const { deploymentRef } = await p.rollback('app6', 'whatever');
    mock.timers.tick(40_000);
    assert.equal((await p.getDeploymentStatus(deploymentRef)).status, 'live');
  } finally { mock.timers.reset(); }
});

test('metrics respect limits and stop when the app is stopped', async () => {
  const on = await new MockProvider(async () => view({})).getMetrics('a', { minutes: 60 });
  assert.ok(on && on.points.length > 50 && on.points.every((pt) => pt.memoryMb <= 512));
  const off = await new MockProvider(async () => view({ running: false })).getMetrics('a', { minutes: 60 });
  assert.ok(off && off.points.every((pt) => pt.cpuPct === 0));
});

test('database connection details are stable and engine-specific', async () => {
  const p = new MockProvider(async () => null);
  const { ref } = await p.createDatabase('prj', { engine: 'redis', name: 'cache' });
  const a = await p.getDatabaseConnectionInfo(ref);
  const b = await p.getDatabaseConnectionInfo(ref);
  assert.equal(a.engine, 'redis');
  assert.equal(a.port, 6379);
  assert.equal(a.password, b.password);
});
