import crypto from 'crypto';
import { findMockRepo } from '../github/mock-repos';
import type {
  AppSpec, DatabaseConnection, DatabaseEngine, DeploymentInfo, DeploymentProvider, DeployStatus, DomainStatus, EnvVarInput, LogChunk, LogLine,
  Metrics, ResourceLimits, ServerCapacity, ServerInfo,
} from './types';

/**
 * Simulated deployment engine for building and demoing the portal with no servers.
 *
 * It keeps no state of its own: a deployment's ID encodes when it started and how it will end, and
 * status, logs and metrics are worked out from the clock. So simulated deploys survive restarts and
 * behave the same on every server. How an app behaves (which port it listens on, which variables it
 * needs) comes from the demo repositories; the app's current settings come from our database.
 */

export type MockAppView = {
  name: string;
  repo: string | null;
  framework: string;
  buildPack: string;
  installCommand?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  port: number;
  envKeys: string[];
  limits: ResourceLimits;
  running: boolean;
};

type Outcome = { kind: 'ok' } | { kind: 'build' } | { kind: 'port'; listensOn: number } | { kind: 'env'; key: string };

const T = { queued: 1500, buildEnd: 17000, buildFail: 12000, deployEnd: 25000, healthFail: 31000 };

const rand = (n = 10) => crypto.randomBytes(16).toString('base64url').replace(/[-_]/g, '').slice(0, n).toLowerCase();
const seeded = (seed: string) => {
  let h = crypto.createHash('sha256').update(seed).digest().readUInt32BE(0);
  return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 2 ** 32; };
};

function encode(appRef: string, start: number, outcome: Outcome, sha: string) {
  const o = outcome.kind === 'port' ? `port-${outcome.listensOn}` : outcome.kind === 'env' ? `env-${outcome.key}` : outcome.kind;
  return `mockdep.${appRef}.${start}.${o}.${sha || 'head'}`;
}
function decode(ref: string): { appRef: string; start: number; outcome: Outcome; sha: string } {
  const [, appRef, start, o, sha] = ref.split('.');
  if (!appRef || !start || !o) throw new Error(`Not a mock deployment: ${ref}`);
  const outcome: Outcome = o.startsWith('port-') ? { kind: 'port', listensOn: Number(o.slice(5)) } : o.startsWith('env-') ? { kind: 'env', key: o.slice(4) } : o === 'build' ? { kind: 'build' } : { kind: 'ok' };
  return { appRef, start: Number(start), outcome, sha };
}

export class MockProvider implements DeploymentProvider {
  readonly name = 'mock' as const;
  constructor(private readonly resolveApp: (ref: string) => Promise<MockAppView | null>) {}

  async createProject() { return { ref: `mockprj-${rand()}` }; }
  async deleteProject() {}
  async createApplication(_projectRef: string, _spec: AppSpec) { return { ref: `mockapp-${rand()}` }; }
  async updateApplication() {}
  async deleteApplication() {}

  private async outcomeFor(ref: string): Promise<Outcome> {
    const app = await this.resolveApp(ref);
    const b = app?.repo ? findMockRepo(app.repo)?.behaviour : null;
    if (!app || !b) return { kind: 'ok' };
    if (b.buildError) return { kind: 'build' };
    const missing = b.requiredEnv?.find((e) => !app.envKeys.includes(e.key));
    if (missing) return { kind: 'env', key: missing.key };
    if (app.buildPack !== 'static' && app.port !== b.listensOn) return { kind: 'port', listensOn: b.listensOn };
    return { kind: 'ok' };
  }

  async deploy(ref: string, opts?: { commitSha?: string }) {
    return { deploymentRef: encode(ref, Date.now(), await this.outcomeFor(ref), opts?.commitSha ?? '') };
  }
  async redeploy(ref: string) { return this.deploy(ref); }
  async rollback(ref: string, _toDeploymentRef: string) {
    // Rolling back reuses an image that already built and ran, so it always succeeds in the simulation.
    return { deploymentRef: encode(ref, Date.now(), { kind: 'ok' }, 'rollback') };
  }
  async cancelDeployment() {}
  async start() {}
  async stop() {}
  async restart() {}
  async getDeployments() { return []; }

  async getDeploymentStatus(deploymentRef: string): Promise<DeploymentInfo> {
    const { start, outcome } = decode(deploymentRef);
    const t = Date.now() - start;
    const iso = (ms: number) => new Date(start + ms).toISOString();
    let status: DeployStatus = t < T.queued ? 'queued' : t < T.buildEnd ? 'building' : t < T.deployEnd ? 'deploying' : 'live';
    let finishedAt: string | null = status === 'live' ? iso(T.deployEnd) : null;
    let error: DeploymentInfo['error'] = null;
    if (outcome.kind === 'build' && t >= T.buildFail) {
      status = 'failed'; finishedAt = iso(T.buildFail);
      const app = await this.resolveApp(decode(deploymentRef).appRef);
      const be = app?.repo ? findMockRepo(app.repo)?.behaviour.buildError : null;
      error = { summary: be?.summary ?? 'The build failed.', hint: be?.hint };
    } else if ((outcome.kind === 'port' || outcome.kind === 'env') && t >= T.deployEnd) {
      status = t >= T.healthFail ? 'failed' : 'deploying';
      finishedAt = status === 'failed' ? iso(T.healthFail) : null;
      if (status === 'failed') {
        error = outcome.kind === 'port'
          ? { summary: 'Your app started, but it didn’t answer on the expected port, so the health check failed.', hint: `The logs show it listening on port ${outcome.listensOn}. Set the port to ${outcome.listensOn} in the Networking tab and redeploy.` }
          : { summary: `Your app crashed on start because ${outcome.key} is not set.`, hint: `Add ${outcome.key} in Variables, then redeploy.` };
      }
    }
    return { ref: deploymentRef, status, startedAt: iso(0), finishedAt, error };
  }

  private async buildScript(deploymentRef: string): Promise<{ at: number; line: LogLine }[]> {
    const { appRef, start, outcome, sha } = decode(deploymentRef);
    const app = await this.resolveApp(appRef);
    const repo = app?.repo ? findMockRepo(app.repo) : null;
    const lines: { at: number; text: string; level?: LogLine['level'] }[] = [];
    const add = (at: number, text: string, level?: LogLine['level']) => lines.push({ at, text, level });
    const commit = repo?.commits.find((c) => c.sha === sha) ?? repo?.commits[0];
    add(200, 'Deployment queued');
    add(T.queued, `Cloning ${app?.repo ?? 'repository'}${commit ? ` @ ${commit.sha} “${commit.message}”` : ''}`);
    add(T.queued + 900, `Detected ${app?.framework ?? 'app'} · ${app?.buildPack === 'dockerfile' ? 'building from Dockerfile' : 'automatic build'}`);
    if (sha === 'rollback') {
      add(T.queued + 1500, 'Reusing the image from the earlier deployment (no rebuild needed)');
    } else {
      if (app?.installCommand) add(T.queued + 1800, `$ ${app.installCommand}`);
      add(T.queued + 5200, 'added 312 packages in 4s');
      if (app?.buildCommand) add(T.queued + 5600, `$ ${app.buildCommand}`);
      if (outcome.kind === 'build') {
        const be = repo?.behaviour.buildError;
        add(T.queued + 8000, 'Creating an optimized production build ...');
        add(T.buildFail - 600, be?.log ?? 'Build error', 'error');
        add(T.buildFail, 'Build failed. Nothing was changed on your live app.', 'error');
        return lines.map(({ at, text, level }) => ({ at, line: { at: new Date(start + at).toISOString(), text, level } }));
      }
      add(T.queued + 8000, 'Compiling ...');
      add(T.queued + 12500, 'Compiled successfully');
      add(T.buildEnd - 800, 'Image built (148 MB)');
    }
    add(T.buildEnd, 'Starting container with your environment variables');
    add(T.buildEnd + 1200, app?.startCommand ? `$ ${app.startCommand}` : 'Starting app');
    if (outcome.kind === 'env') {
      const msg = repo?.behaviour.requiredEnv?.find((e) => e.key === outcome.key)?.error ?? `${outcome.key} is not set`;
      add(T.buildEnd + 2600, msg, 'error');
      add(T.buildEnd + 2800, 'Process exited with code 1', 'error');
      add(T.deployEnd + 2000, 'Restarting (attempt 2 of 3) ...', 'warn');
      add(T.healthFail, 'App keeps crashing on start. Deployment failed; your previous version keeps running.', 'error');
    } else if (outcome.kind === 'port') {
      add(T.buildEnd + 2600, `Listening on http://0.0.0.0:${outcome.listensOn}`);
      add(T.deployEnd, `Health check: GET ${'/'} on port ${app?.port}`);
      add(T.deployEnd + 3000, `Health check failed: no response on port ${app?.port}`, 'warn');
      add(T.healthFail, `Health check failed 3 times. The app is listening on ${outcome.listensOn}, not ${app?.port}.`, 'error');
    } else {
      add(T.buildEnd + 2600, `Listening on http://0.0.0.0:${app?.port ?? 3000}`);
      add(T.deployEnd - 3000, 'Health check passed');
      add(T.deployEnd - 1500, 'HTTPS certificate ready');
      add(T.deployEnd, 'Live. Traffic switched to the new version.');
    }
    return lines.map(({ at, text, level }) => ({ at, line: { at: new Date(start + at).toISOString(), text, level } }));
  }

  async getBuildLogs(deploymentRef: string, since = 0): Promise<LogChunk> {
    const { start } = decode(deploymentRef);
    const t = Date.now() - start;
    const script = await this.buildScript(deploymentRef);
    const visible = script.filter((l) => l.at <= t);
    const status = (await this.getDeploymentStatus(deploymentRef)).status;
    return { lines: visible.slice(since).map((l) => l.line), next: visible.length, done: ['live', 'failed', 'cancelled'].includes(status) && visible.length === script.length };
  }

  async getRuntimeLogs(ref: string, opts?: { lines?: number }): Promise<LogLine[]> {
    const app = await this.resolveApp(ref);
    if (!app?.running) return [];
    const n = Math.min(opts?.lines ?? 100, 500);
    const out: LogLine[] = [];
    const paths = ['/', '/api/products', '/api/cart', '/health', '/checkout', '/favicon.ico', '/api/orders'];
    const now = Date.now();
    for (let i = n - 1; i >= 0; i--) {
      const at = now - i * 9000 - (now % 9000);
      const r = seeded(`${ref}:${Math.floor(at / 9000)}`);
      const p = paths[Math.floor(r() * paths.length)];
      const ok = r() > 0.04;
      const ms = Math.round(8 + r() * (p.startsWith('/api') ? 140 : 40));
      out.push({ at: new Date(at).toISOString(), text: `${ok ? 'GET' : 'POST'} ${p} ${ok ? 200 : 500} ${ms}ms`, level: ok ? 'info' : 'error' });
    }
    return out;
  }

  async getMetrics(ref: string, opts?: { minutes?: number }): Promise<Metrics> {
    const app = await this.resolveApp(ref);
    if (!app) return null;
    const minutes = Math.min(opts?.minutes ?? 60, 24 * 60);
    const step = minutes <= 60 ? 1 : 10;
    const points = [];
    const nowMin = Math.floor(Date.now() / 60000);
    for (let m = nowMin - minutes; m <= nowMin; m += step) {
      const r = seeded(`${ref}:m:${m}`);
      const wave = (Math.sin(m / 17) + 1) / 2;
      const on = app.running;
      points.push({
        at: new Date(m * 60000).toISOString(),
        cpuPct: on ? Math.round((6 + wave * 22 + r() * 9) * 10) / 10 : 0,
        memoryMb: on ? Math.round(app.limits.memoryMb * (0.32 + wave * 0.18 + r() * 0.05)) : 0,
        netInKb: on ? Math.round(40 + wave * 220 + r() * 60) : 0,
        netOutKb: on ? Math.round(120 + wave * 640 + r() * 150) : 0,
        diskMb: 210 + Math.round(r() * 4),
      });
    }
    return { points, limits: app.limits };
  }

  async setEnvironmentVariables(_ref: string, _vars: EnvVarInput[]) {}
  async deleteEnvironmentVariables(_ref: string, _keys: string[]) {}
  async getEnvironmentVariables(ref: string) {
    const app = await this.resolveApp(ref);
    return (app?.envKeys ?? []).map((key) => ({ key, isBuildTime: false }));
  }

  async addDomain() {}
  async removeDomain() {}
  async getDomainStatus(): Promise<DomainStatus> { return { ssl: 'active' }; }
  async setResourceLimits() {}

  async createDatabase(_projectRef: string, opts: { engine: DatabaseEngine; name: string; serverRef?: string | null }) { return { ref: `mockdb-${opts.engine}-${rand()}` }; }
  async deleteDatabase() {}
  async startDatabase() {}
  async stopDatabase() {}
  async getDatabaseConnectionInfo(ref: string): Promise<DatabaseConnection> {
    const secret = crypto.createHmac('sha256', process.env.PAYLOAD_SECRET || 'mock').update(ref).digest('base64url').slice(0, 24);
    const engine = ref.includes('redis') ? 'redis' : ref.includes('mysql') ? 'mysql' : 'postgresql';
    const port = engine === 'redis' ? 6379 : engine === 'mysql' ? 3306 : 5432;
    const host = `${ref}.internal`;
    const user = engine === 'redis' ? undefined : 'app';
    const database = engine === 'redis' ? undefined : 'app';
    const scheme = engine === 'postgresql' ? 'postgresql' : engine;
    const auth = user ? `${user}:${secret}@` : `:${secret}@`;
    return { engine, host, port, user, password: secret, database, internalUrl: `${scheme}://${auth}${host}:${port}${database ? `/${database}` : ''}`, url: `${scheme}://${auth}db.example.com:${port}${database ? `/${database}` : ''}` };
  }

  async listServers(): Promise<ServerInfo[]> {
    return [
      { ref: 'mocksrv-build', name: 'Build & control (demo)', ip: '10.0.0.10', reachable: true },
      { ref: 'mocksrv-apps-1', name: 'Apps 1 (demo)', ip: '10.0.0.20', reachable: true },
    ];
  }
  async getServerCapacity(serverRef: string): Promise<ServerCapacity> {
    const r = seeded(`${serverRef}:${Math.floor(Date.now() / 300000)}`);
    return { cpuPct: Math.round(15 + r() * 30), memoryPct: Math.round(40 + r() * 30), diskPct: Math.round(20 + r() * 15), apps: Math.round(r() * 12) };
  }
}
