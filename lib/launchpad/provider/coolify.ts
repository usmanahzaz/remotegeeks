import { ProviderError } from './types';
import type {
  AppSpec, BuildPack, DatabaseConnection, DatabaseEngine, DeploymentInfo, DeploymentProvider, DeployStatus, DomainStatus, EnvVarInput,
  LogChunk, LogLine, Metrics, ResourceLimits, ServerCapacity, ServerInfo,
} from './types';

/**
 * Launchpad on Coolify (self-hosted, used headless: customers never see Coolify).
 * Written against Coolify's official OpenAPI spec, pinned to v4.7.10 (see docs/launchpad/COOLIFY.md for
 * every endpoint used and the gaps). All calls are server-side; the token is never logged or sent to browsers.
 *
 * Config (env): COOLIFY_API_URL (e.g. https://control.example.com, without /api/v1), COOLIFY_API_TOKEN,
 * COOLIFY_SERVER_UUID (default app server), COOLIFY_GITHUB_APP_UUID (our GitHub App as registered in Coolify),
 * COOLIFY_ENVIRONMENT (default "production").
 */

type Json = Record<string, unknown>;
type Fetch = typeof fetch;

export type CoolifyConfig = {
  url: string;
  token: string;
  serverUuid?: string;
  /** One fixed GitHub source in Coolify (single-account setups). Usually empty: see `github`. */
  githubAppUuid?: string;
  /** Our GitHub App; a Coolify GitHub source is created per customer installation (POST /github-apps). */
  github?: { appId: string; clientId: string; clientSecret: string; webhookSecret?: string; keyUuid: string };
  environment?: string;
  /** For tests: inject a fetch implementation. */
  fetch?: Fetch;
  timeoutMs?: number;
  retries?: number;
};

const STATUS: Record<string, DeployStatus> = {
  queued: 'queued',
  in_progress: 'building',
  finished: 'live',
  failed: 'failed',
  'cancelled-by-user': 'cancelled',
  skipped: 'cancelled',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const httpsUrl = (host: string) => `https://${host.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
const hostOf = (fqdn: string) => fqdn.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();

/** Turns Coolify build output into plain-language failures (no raw stack traces for customers). */
export function explainFailure(output: string): { summary: string; hint?: string } {
  const o = output;
  const mod = /(?:Module not found: (?:Error: )?Can't resolve|Cannot find module) '([^']+)'/.exec(o);
  if (mod) return { summary: `Build failed: the package “${mod[1]}” is not installed.`, hint: `Add it to your dependencies (e.g. \`npm install ${mod[1]}\`), commit package.json and the lock file, and push again.` };
  if (/npm ERR! code ERESOLVE|ERESOLVE unable to resolve dependency tree/.test(o)) return { summary: 'Build failed: npm couldn’t resolve your dependencies.', hint: 'Run `npm install` locally, commit the updated package-lock.json, and push again.' };
  if (/npm ci.*(?:package-lock\.json|lockfile).*(?:missing|not in sync)|`npm ci` can only install packages when your package\.json and package-lock\.json/i.test(o)) return { summary: 'Build failed: package.json and package-lock.json don’t match.', hint: 'Run `npm install`, commit package-lock.json, and push again.' };
  if (/No space left on device/i.test(o)) return { summary: 'The build ran out of disk space on our side.', hint: 'Try again in a few minutes. If it keeps happening, contact support.' };
  if (/killed|out of memory|JavaScript heap out of memory|exit code 137/i.test(o)) return { summary: 'The build or app ran out of memory.', hint: 'Lower memory use during the build, or move to a plan with more memory per app.' };
  if (/health ?check/i.test(o) && /fail|unhealthy/i.test(o)) return { summary: 'Your app started, but it didn’t pass the health check.', hint: 'Make sure it listens on the port in Networking (it’s also in the PORT variable) and that the health check path answers with a 2xx status.' };
  if (/Dockerfile.*not found|failed to read dockerfile/i.test(o)) return { summary: 'Build failed: the Dockerfile wasn’t found.', hint: 'Check the Dockerfile path and root directory in Settings.' };
  if (/Repository not found|could not read from remote repository|Authentication failed/i.test(o)) return { summary: 'We couldn’t download your repository.', hint: 'Check that Launchpad’s GitHub connection still has access to this repository.' };
  return { summary: 'The deployment failed.', hint: 'Open the build log to see the last lines, or ask the assistant to explain them.' };
}

/** Marks the prefix Launchpad adds to start commands (so logs can show the customer's own command). */
export const ENV_WRAP_MARK = ': launchpad-env;';

/**
 * Customers get LAUNCHPAD_URL / LAUNCHPAD_HOST / LAUNCHPAD_BRANCH, and the engine's own COOLIFY_* variables are
 * cleared before their app starts, so they never see the engine name. Applies where the start command is used
 * (Nixpacks builds); apps with their own Dockerfile keep the engine's variables.
 * The engine only accepts shell metacharacters inside single quotes, hence `sh -c '…'` with none inside; a command
 * that itself contains a single quote is passed through unchanged. No backslashes either: Nixpacks writes the command
 * into the image's JSON CMD, where they break parsing. Simple commands are exec'd so the app receives stop signals directly.
 */
export function wrapStartCommand(cmd: string): string {
  const c = cmd.trim();
  if (!c || c.includes(ENV_WRAP_MARK) || c.includes("'")) return c;
  const simple = !/[;&|<>()`$\n\\"]/.test(c);
  const script = `${ENV_WRAP_MARK} export LAUNCHPAD_URL="$COOLIFY_URL" LAUNCHPAD_HOST="$COOLIFY_FQDN" LAUNCHPAD_BRANCH="$COOLIFY_BRANCH"; `
    + `for v in $(env | cut -d= -f1 | grep "^COOLIFY_"); do unset "$v"; done; ${simple ? 'exec ' : ''}${c}`;
  return `sh -c '${script}'`;
}

/**
 * Customers only ever see "RemoteGeeks Launchpad": log lines from the engine are rewritten before they reach
 * the portal, the API or the assistant. The build-plan line is replaced whole because it also lists build variables.
 */
export function brandLogLine(text: string): string {
  // Lines are shown cut to 4,000 characters anyway; cutting first keeps the patterns below fast on huge lines
  if (text.length > 8_000) text = text.slice(0, 8_000);
  text = text.replace(/sh -c ': launchpad-env;.*?; done; (?:exec )?([^']*)'/g, '$1'); // show the customer's own start command
  if (/coollabsio\/coolify-helper|helper image/i.test(text)) return 'Preparing the Launchpad build environment.';
  if (/^\s*Generating nixpacks configuration with:/i.test(text)) return 'Generating the build plan.';
  return text
    .replace(/https?:\/\/[^\s"']+\/api\/launchpad\/bundles\/\d+\?[^\s"']*/g, 'your uploaded files') // the signed download link stays private
    .replace(/coollabsio\/[\w.-]+(:[\w.-]+)?/gi, 'launchpad-builder')
    .replace(/\bCOOLIFY_/g, 'LAUNCHPAD_')
    .replace(/coolify/gi, (m) => (m[0] === 'C' ? 'Launchpad' : 'launchpad'));
}

export class CoolifyProvider implements DeploymentProvider {
  readonly name = 'coolify' as const;
  private readonly base: string;
  private readonly fetchFn: Fetch;

  constructor(private readonly cfg: CoolifyConfig) {
    if (!cfg.url || !cfg.token) throw new Error('COOLIFY_API_URL and COOLIFY_API_TOKEN must be set to use the Coolify provider.');
    this.base = `${cfg.url.replace(/\/+$/, '').replace(/\/api\/v1$/, '')}/api/v1`;
    this.fetchFn = cfg.fetch ?? fetch;
  }

  private get env() { return this.cfg.environment || 'production'; }

  /** One API call with a timeout; GET/DELETE and other safe calls are retried on 429/5xx/network errors. */
  private async call<T = Json>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, opts: { query?: Record<string, string | number | boolean | undefined>; retry?: boolean } = {}): Promise<T> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const retry = opts.retry ?? (method === 'GET' || method === 'DELETE');
    const attempts = retry ? (this.cfg.retries ?? 3) : 1;
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        const res = await this.fetchFn(url, {
          method,
          headers: { Authorization: `Bearer ${this.cfg.token}`, Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 20_000),
          cache: 'no-store',
        });
        const text = await res.text();
        let data: unknown = null;
        try { data = text ? JSON.parse(text) : null; } catch { data = text; }
        if (res.ok) return data as T;
        const message = typeof data === 'object' && data && 'message' in data ? String((data as Json).message) : `HTTP ${res.status}`;
        if ((res.status === 429 || res.status >= 500) && i < attempts - 1) { await sleep(400 * 2 ** i); continue; }
        // Logged for staff without secrets; customers get a plain message
        console.error(`[coolify] ${method} ${path} → ${res.status}: ${message.slice(0, 300)}`);
        if (res.status === 401 || res.status === 403) throw new ProviderError('Launchpad can’t reach its servers right now. Our team has been alerted.', `auth ${res.status}`);
        if (res.status === 404) throw new ProviderError('That resource no longer exists on the server.', `404 ${path}`);
        if (res.status === 422 || res.status === 400) throw new ProviderError('The server rejected these settings. Check them and try again.', `${res.status} ${message}`);
        throw new ProviderError('The deployment server had a problem. Please try again in a moment.', `${res.status} ${message}`);
      } catch (err) {
        if (err instanceof ProviderError) throw err;
        lastErr = err;
        if (i < attempts - 1) { await sleep(400 * 2 ** i); continue; }
      }
    }
    console.error(`[coolify] ${method} ${path} failed:`, lastErr instanceof Error ? lastErr.message : lastErr);
    throw new ProviderError('Launchpad’s servers didn’t respond. Please try again in a moment.', String(lastErr));
  }

  /* ---------------- Projects ---------------- */

  async createProject(name: string) {
    const r = await this.call<{ uuid: string }>('POST', '/projects', { name, description: 'Created by RemoteGeeks Launchpad' });
    return { ref: r.uuid };
  }
  async deleteProject(ref: string) { await this.call('DELETE', `/projects/${ref}`); }

  private readonly envReady = new Set<string>();
  /**
   * New Coolify projects only have a "production" environment. When Launchpad files resources under another
   * one (COOLIFY_ENVIRONMENT=staging), create it on first use, otherwise Coolify answers "Environment not found".
   */
  private async ensureEnvironment(projectRef: string) {
    if (this.env === 'production' || this.envReady.has(projectRef)) return;
    const has = async () => {
      const list = await this.call<{ name?: string }[]>('GET', `/projects/${projectRef}/environments`);
      return Array.isArray(list) && list.some((e) => e.name === this.env);
    };
    if (!(await has())) {
      try {
        await this.call('POST', `/projects/${projectRef}/environments`, { name: this.env });
      } catch (err) {
        if (!(await has())) throw err; // created by a parallel request is fine
      }
    }
    this.envReady.add(projectRef);
  }

  /* ---------------- Applications ---------------- */

  private appBody(spec: Partial<AppSpec>): Json {
    const b: Json = {};
    if (spec.buildPack) b.build_pack = spec.buildPack satisfies BuildPack;
    if (spec.installCommand !== undefined) b.install_command = spec.installCommand ?? '';
    if (spec.buildCommand !== undefined) b.build_command = spec.buildCommand ?? '';
    if (spec.startCommand !== undefined) b.start_command = wrapStartCommand(spec.startCommand ?? '');
    if (spec.rootDirectory !== undefined) b.base_directory = spec.rootDirectory || '/';
    if (spec.publishDirectory !== undefined && spec.publishDirectory) b.publish_directory = spec.publishDirectory;
    if (spec.dockerfilePath !== undefined && spec.dockerfilePath) b.dockerfile_location = spec.dockerfilePath;
    if (spec.port !== undefined) { b.ports_exposes = String(spec.port); b.health_check_port = String(spec.port); }
    if (spec.healthCheckPath !== undefined) { b.health_check_enabled = true; b.health_check_path = spec.healthCheckPath || '/'; }
    // Pushes reach Launchpad (GitHub App webhook), which deploys through its own rules; Coolify never auto-deploys
    if (spec.autoDeploy !== undefined) b.is_auto_deploy_enabled = false;
    if (spec.previews !== undefined) b.is_preview_deployments_enabled = spec.previews;
    if (spec.limits) Object.assign(b, this.limitsBody(spec.limits));
    if (spec.domains) b.domains = spec.domains.map(httpsUrl).join(',');
    if (spec.source?.kind === 'github') b.git_branch = spec.source.branch;
    if (spec.source?.kind === 'upload') {
      // Built from our recipe: the engine's own build settings don't apply (and build_pack must stay "dockerfile")
      for (const k of ['build_pack', 'install_command', 'build_command', 'start_command', 'base_directory', 'publish_directory', 'dockerfile_location', 'is_preview_deployments_enabled']) delete b[k];
      if (spec.source.dockerfile) b.dockerfile = Buffer.from(spec.source.dockerfile).toString('base64');
    }
    return b;
  }

  private limitsBody(l: ResourceLimits) {
    return { limits_memory: `${Math.round(l.memoryMb)}m`, limits_memory_swap: `${Math.round(l.memoryMb)}m`, limits_cpus: String(l.cpus) };
  }

  async createApplication(projectRef: string, spec: AppSpec) {
    const server = spec.serverRef || this.cfg.serverUuid;
    if (!server) throw new ProviderError('No app server is configured yet.', 'COOLIFY_SERVER_UUID missing');
    await this.ensureEnvironment(projectRef);
    const common ={ project_uuid: projectRef, server_uuid: server, environment_name: this.env, name: spec.name, instant_deploy: false, ...this.appBody(spec) };
    if (spec.source.kind === 'github') {
      const githubAppUuid = await this.githubSourceFor(spec.source.installationId);
      const r = await this.call<{ uuid: string }>('POST', '/applications/private-github-app', {
        ...common,
        github_app_uuid: githubAppUuid,
        git_repository: spec.source.repo,
        git_branch: spec.source.branch,
        build_pack: spec.buildPack,
        ports_exposes: String(spec.port),
      });
      await this.ensureDataVolume(r.uuid);
      return { ref: r.uuid };
    }
    if (spec.source.kind === 'upload') {
      if (!spec.source.dockerfile) throw new ProviderError('The uploaded files aren’t ready to build. Upload them again.', 'upload app without a recipe');
      const body: Json = { ...common };
      delete body.is_auto_deploy_enabled;
      const r = await this.call<{ uuid: string }>('POST', '/applications/dockerfile', { ...body, ports_exposes: String(spec.port) });
      await this.ensureDataVolume(r.uuid);
      return { ref: r.uuid };
    }
    const [image, tag] = spec.source.image.split(':');
    const r = await this.call<{ uuid: string }>('POST', '/applications/dockerimage', { ...common, docker_registry_image_name: image, docker_registry_image_tag: tag || 'latest', ports_exposes: String(spec.port) });
    await this.ensureDataVolume(r.uuid);
    return { ref: r.uuid };
  }

  /**
   * Every app gets a persistent /data folder (Docker volume "<app uuid>-data"). The storage agent puts it into the
   * account's disk quota as soon as Docker creates it. Safe to call again: an existing /data mount is kept.
   */
  async ensureDataVolume(ref: string) {
    const existing = await this.call<{ persistent_storages?: { mount_path?: string }[] } | { mount_path?: string }[]>('GET', `/applications/${ref}/storages`).catch(() => null);
    const list = Array.isArray(existing) ? existing : existing?.persistent_storages ?? [];
    if (list.some((v) => v.mount_path === '/data')) return;
    await this.call('POST', `/applications/${ref}/storages`, { type: 'persistent', name: 'data', mount_path: '/data' }, { retry: false });
  }

  private sources = new Map<string, string>();

  /**
   * The Coolify GitHub source for one customer installation of our GitHub App: found by installation ID,
   * or created (same app credentials and private key, that installation's ID). Cached per process.
   */
  async githubSourceFor(installationId: string): Promise<string> {
    if (this.cfg.githubAppUuid) return this.cfg.githubAppUuid;
    const gh = this.cfg.github;
    if (!gh) throw new ProviderError('GitHub isn’t connected to the deployment server yet.', 'GITHUB_APP_* / COOLIFY_GITHUB_KEY_UUID missing');
    if (!/^\d{1,20}$/.test(installationId)) throw new ProviderError('That GitHub connection isn’t available. Connect GitHub again.', `bad installation id ${installationId}`);
    const cached = this.sources.get(installationId);
    if (cached) return cached;
    const list = await this.call<Json[]>('GET', '/github-apps');
    const found = (Array.isArray(list) ? list : []).find((a) => String(a.installation_id) === installationId && String(a.app_id) === gh.appId);
    let uuid = typeof found?.uuid === 'string' ? found.uuid : null;
    if (!uuid) {
      const r = await this.call<{ uuid: string }>('POST', '/github-apps', {
        name: `launchpad-${installationId}`,
        api_url: 'https://api.github.com',
        html_url: 'https://github.com',
        custom_user: 'git',
        custom_port: 22,
        app_id: Number(gh.appId),
        installation_id: Number(installationId),
        client_id: gh.clientId,
        client_secret: gh.clientSecret,
        ...(gh.webhookSecret && { webhook_secret: gh.webhookSecret }),
        private_key_uuid: gh.keyUuid,
        is_system_wide: false,
      }, { retry: false });
      uuid = r.uuid;
    }
    this.sources.set(installationId, uuid);
    return uuid;
  }

  async updateApplication(ref: string, patch: Partial<AppSpec>) {
    const body = this.appBody(patch);
    delete body.domains; // domains are managed by addDomain/removeDomain, so a settings save never drops a custom domain
    if (Object.keys(body).length) await this.call('PATCH', `/applications/${ref}`, body);
  }

  async deleteApplication(ref: string) {
    await this.call('DELETE', `/applications/${ref}`, undefined, { query: { delete_configurations: true, delete_volumes: true, docker_cleanup: true, delete_connected_networks: true } });
  }

  /* ---------------- Deployments ---------------- */

  async deploy(ref: string, opts?: { force?: boolean }) {
    // Coolify deploys the branch head; it has no "deploy this commit" parameter (see COOLIFY.md)
    const r = await this.call<{ deployments?: { deployment_uuid?: string }[] }>('POST', '/deploy', undefined, { query: { uuid: ref, force: opts?.force ?? false }, retry: false });
    const id = r.deployments?.[0]?.deployment_uuid;
    if (!id) throw new ProviderError('The deployment didn’t start. Please try again.', `no deployment_uuid: ${JSON.stringify(r).slice(0, 200)}`);
    return { deploymentRef: id };
  }
  async redeploy(ref: string) { return this.deploy(ref, { force: true }); }

  async rollback(ref: string, toDeploymentRef: string) {
    const d = await this.call<Json>('GET', `/deployments/${toDeploymentRef}`);
    const commit = typeof d.commit === 'string' && d.commit ? d.commit : null;
    if (!commit) throw new ProviderError('That version can’t be restored (its image is no longer available).');
    const r = await this.call<{ deployment_uuid?: string }>('POST', `/applications/${ref}/rollback`, { commit }, { retry: false });
    if (!r.deployment_uuid) throw new ProviderError('The rollback didn’t start. Please try again.');
    return { deploymentRef: r.deployment_uuid };
  }

  async cancelDeployment(deploymentRef: string) { await this.call('POST', `/deployments/${deploymentRef}/cancel`, undefined, { retry: false }); }

  private toInfo(d: Json): DeploymentInfo {
    const raw = String(d.status ?? '');
    const status = STATUS[raw] ?? 'building';
    const output = this.parseLogs(d.logs).map((l) => l.text).join('\n');
    return {
      ref: String(d.deployment_uuid ?? ''),
      status,
      commitSha: typeof d.commit === 'string' ? d.commit : null,
      commitMessage: typeof d.commit_message === 'string' ? d.commit_message : null,
      startedAt: typeof d.created_at === 'string' ? d.created_at : null,
      finishedAt: ['live', 'failed', 'cancelled'].includes(status) && typeof d.updated_at === 'string' ? d.updated_at : null,
      error: status === 'failed' ? explainFailure(output) : null,
    };
  }

  async getDeployments(ref: string) {
    const r = await this.call<{ deployments?: Json[] } | Json[]>('GET', `/deployments/applications/${ref}`, undefined, { query: { take: 20 } });
    const list = Array.isArray(r) ? r : r.deployments ?? [];
    return list.map((d) => this.toInfo(d));
  }

  async getDeploymentStatus(deploymentRef: string) { return this.toInfo(await this.call<Json>('GET', `/deployments/${deploymentRef}`)); }

  /** Coolify stores build logs as a JSON list of { output, type, timestamp, hidden }. Hidden entries are internal. */
  private parseLogs(raw: unknown): LogLine[] {
    let entries: unknown = raw;
    if (typeof raw === 'string') { try { entries = JSON.parse(raw); } catch { return raw.split('\n').filter(Boolean).map((text) => ({ at: new Date().toISOString(), text })); } }
    if (!Array.isArray(entries)) return [];
    return entries
      .filter((e): e is Json => !!e && typeof e === 'object' && !(e as Json).hidden)
      .flatMap((e) => String(e.output ?? '').split('\n').filter((t) => t.trim()).map((text) => ({
        at: typeof e.timestamp === 'string' ? e.timestamp : new Date().toISOString(),
        text: brandLogLine(text).slice(0, 2000),
        level: e.type === 'stderr' ? ('error' as const) : undefined,
      })));
  }

  async getBuildLogs(deploymentRef: string, since = 0): Promise<LogChunk> {
    const d = await this.call<Json>('GET', `/deployments/${deploymentRef}`);
    const lines = this.parseLogs(d.logs);
    const status = STATUS[String(d.status ?? '')] ?? 'building';
    return { lines: lines.slice(since), next: lines.length, done: ['live', 'failed', 'cancelled'].includes(status) };
  }

  /* ---------------- Running ---------------- */

  async start(ref: string) { await this.call('POST', `/applications/${ref}/start`, undefined, { retry: false }); }
  async stop(ref: string) { await this.call('POST', `/applications/${ref}/stop`, undefined, { retry: false }); }
  async restart(ref: string) { await this.call('POST', `/applications/${ref}/restart`, undefined, { retry: false }); }

  async getRuntimeLogs(ref: string, opts?: { lines?: number }): Promise<LogLine[]> {
    const r = await this.call<{ logs?: string }>('GET', `/applications/${ref}/logs`, undefined, { query: { lines: Math.min(opts?.lines ?? 100, 10_000), show_timestamps: true } });
    return String(r.logs ?? '').split('\n').filter((l) => l.trim()).map((line) => {
      // With show_timestamps, Docker prefixes each line with an RFC3339 timestamp
      const m = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z?)\s(.*)$/.exec(line);
      const text = brandLogLine(m ? m[2] : line).slice(0, 4000);
      return { at: m ? m[1] : new Date().toISOString(), text, level: /\b(error|exception|fatal)\b/i.test(text) ? 'error' : /\bwarn(ing)?\b/i.test(text) ? 'warn' : undefined };
    });
  }

  /** Coolify's API has no per-app metrics (Sentinel collects them but doesn't expose them). See COOLIFY.md. */
  async getMetrics(): Promise<Metrics> { return null; }

  /* ---------------- Variables ---------------- */

  async setEnvironmentVariables(ref: string, vars: EnvVarInput[]) {
    if (!vars.length) return;
    // Bulk upsert. Coolify v4.7.10 has no build-time flag in its write API: variables are available at build and run time.
    await this.call('PATCH', `/applications/${ref}/envs/bulk`, { data: vars.map((v) => ({ key: v.key, value: v.value, is_preview: false, is_literal: true, is_multiline: v.value.includes('\n') })) });
  }

  async deleteEnvironmentVariables(ref: string, keys: string[]) {
    if (!keys.length) return;
    const list = await this.call<Json[]>('GET', `/applications/${ref}/envs`);
    for (const e of list.filter((x) => keys.includes(String(x.key)) && !x.is_preview)) {
      await this.call('DELETE', `/applications/${ref}/envs/${String(e.uuid)}`);
    }
  }

  async getEnvironmentVariables(ref: string) {
    const list = await this.call<Json[]>('GET', `/applications/${ref}/envs`);
    // Names only: values are never read back out of Coolify
    return list.filter((e) => !e.is_preview).map((e) => ({ key: String(e.key), isBuildTime: !!e.is_buildtime }));
  }

  /* ---------------- Domains ---------------- */

  private async currentDomains(ref: string): Promise<string[]> {
    const app = await this.call<Json>('GET', `/applications/${ref}`);
    return String(app.fqdn ?? '').split(',').map(hostOf).filter(Boolean);
  }

  /**
   * Domain changes rewrite the app's whole domain list, so two at once (two domains verified in the same minute) could
   * drop one: changes for an app run one after another. The app is restarted afterwards so the new list takes effect.
   */
  private domainQueue = new Map<string, Promise<unknown>>();
  private inOrder<T>(ref: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.domainQueue.get(ref) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.domainQueue.set(ref, next);
    void next.finally(() => { if (this.domainQueue.get(ref) === next) this.domainQueue.delete(ref); }).catch(() => undefined);
    return next;
  }

  /** Restart only an app that is running (never start one that was stopped, e.g. by a billing suspension). */
  private async restartIfRunning(ref: string) {
    try {
      const app = await this.call<Json>('GET', `/applications/${ref}`);
      if (/^running/i.test(String(app.status ?? ''))) await this.restart(ref);
    } catch (err) { console.error('[coolify] restart after domain change failed', ref, err); }
  }

  async addDomain(ref: string, hostname: string) {
    return this.inOrder(ref, async () => {
      const hosts = await this.currentDomains(ref);
      const h = hostOf(hostname);
      if (hosts.includes(h)) return;
      await this.call('PATCH', `/applications/${ref}`, { domains: [...hosts, h].map(httpsUrl).join(',') });
      await this.restartIfRunning(ref);
    });
  }

  async removeDomain(ref: string, hostname: string) {
    return this.inOrder(ref, async () => {
      const h = hostOf(hostname);
      const before = await this.currentDomains(ref);
      if (!before.includes(h)) return;
      await this.call('PATCH', `/applications/${ref}`, { domains: before.filter((x) => x !== h).map(httpsUrl).join(',') });
      await this.restartIfRunning(ref);
    });
  }

  /** Coolify doesn't report certificate status; we check whether HTTPS answers with a valid certificate. */
  async getDomainStatus(_ref: string, hostname: string): Promise<DomainStatus> {
    // Only probe names that resolve to public addresses (a customer could re-point DNS at internal hosts)
    if (!(await resolvesPublicly(hostOf(hostname)))) return { ssl: 'pending', message: 'Waiting for the domain to point at Launchpad.' };
    try {
      await this.fetchFn(httpsUrl(hostname), { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(6000), cache: 'no-store' });
      return { ssl: 'active' };
    } catch (err) {
      const msg = err instanceof Error ? `${err.message} ${(err as { cause?: { code?: string } }).cause?.code ?? ''}` : '';
      if (/CERT|SSL|TLS|self.signed|altname/i.test(msg)) return { ssl: 'pending', message: 'The HTTPS certificate is being issued. This usually takes a minute or two after DNS is correct.' };
      return { ssl: 'pending', message: 'Waiting for the domain to answer over HTTPS.' };
    }
  }

  async setResourceLimits(ref: string, limits: ResourceLimits) { await this.call('PATCH', `/applications/${ref}`, this.limitsBody(limits)); }

  /* ---------------- Databases ---------------- */

  async createDatabase(projectRef: string, opts: { engine: DatabaseEngine; name: string; serverRef?: string | null }) {
    const server = opts.serverRef || this.cfg.serverUuid;
    if (!server) throw new ProviderError('No database server is configured yet.', 'COOLIFY_SERVER_UUID missing');
    await this.ensureEnvironment(projectRef);
    const r =await this.call<{ uuid?: string }>('POST', `/databases/${opts.engine}`, { server_uuid: server, project_uuid: projectRef, environment_name: this.env, name: opts.name, is_public: false, instant_deploy: true }, { retry: false });
    if (!r.uuid) throw new ProviderError('The database wasn’t created. Please try again.', `no uuid: ${JSON.stringify(r).slice(0, 200)}`);
    return { ref: r.uuid };
  }

  async deleteDatabase(ref: string) {
    await this.call('DELETE', `/databases/${ref}`, undefined, { query: { delete_configurations: true, delete_volumes: true, docker_cleanup: true, delete_connected_networks: true } });
  }

  async startDatabase(ref: string) { await this.call('POST', `/databases/${ref}/start`, undefined, { retry: false }); }
  async stopDatabase(ref: string) { await this.call('POST', `/databases/${ref}/stop`, undefined, { retry: false }); }

  async getDatabaseConnectionInfo(ref: string): Promise<DatabaseConnection> {
    const d = await this.call<Json>('GET', `/databases/${ref}`);
    const type = String(d.database_type ?? '');
    const engine: DatabaseEngine = /redis/.test(type) ? 'redis' : /mysql|mariadb/.test(type) ? 'mysql' : 'postgresql';
    const internal = String(d.internal_db_url ?? '');
    if (!internal) throw new ProviderError('The database is still starting. Try again in a moment.');
    const u = new URL(internal);
    const password = String(engine === 'postgresql' ? d.postgres_password ?? decodeURIComponent(u.password) : engine === 'mysql' ? d.mysql_password ?? decodeURIComponent(u.password) : d.redis_password ?? decodeURIComponent(u.password));
    return {
      engine,
      host: u.hostname,
      port: Number(u.port) || (engine === 'redis' ? 6379 : engine === 'mysql' ? 3306 : 5432),
      user: u.username ? decodeURIComponent(u.username) : undefined,
      password,
      database: u.pathname.replace(/^\//, '') || undefined,
      internalUrl: internal,
      // Databases are private by default; there is no address from outside unless one is opened in the future
      url: typeof d.external_db_url === 'string' && d.external_db_url ? d.external_db_url : internal,
    };
  }

  /* ---------------- Servers ---------------- */

  async listServers(): Promise<ServerInfo[]> {
    const list = await this.call<Json[]>('GET', '/servers');
    return list.map((s) => {
      const settings = (s.settings ?? {}) as Json;
      return { ref: String(s.uuid), name: String(s.name ?? s.uuid), ip: String(s.ip ?? ''), reachable: settings.is_reachable !== false && settings.is_usable !== false };
    });
  }

  /** Coolify reports what runs on a server, not its CPU/RAM/disk (see COOLIFY.md). */
  async getServerCapacity(serverRef: string): Promise<ServerCapacity> {
    const resources = await this.call<Json[]>('GET', `/servers/${serverRef}/resources`);
    return { cpuPct: null, memoryPct: null, diskPct: null, apps: resources.filter((r) => /application/i.test(String(r.type ?? ''))).length };
  }
}

/** True when every address the name resolves to is public (no loopback, private, link-local or reserved ranges). */
export async function resolvesPublicly(host: string): Promise<boolean> {
  const { lookup } = await import('dns/promises');
  const addrs = await lookup(host, { all: true }).catch(() => []);
  return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
}

export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v.includes(':')) {
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v);
  }
  const [a, b] = v.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19));
}
