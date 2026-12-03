/**
 * DeploymentProvider: the single interface every Launchpad infrastructure action goes through.
 * Implementations: MockProvider (simulated, no servers) and CoolifyProvider (milestone 3).
 * Chosen with DEPLOYMENT_PROVIDER=mock|coolify. The portal and the AI only ever call this interface.
 *
 * "ref" values are the engine's IDs (Coolify UUIDs); our database stores them next to our own records.
 */

export type BuildPack = 'nixpacks' | 'dockerfile' | 'static';
export type DeployStatus = 'queued' | 'building' | 'deploying' | 'live' | 'failed' | 'cancelled';
export type DatabaseEngine = 'postgresql' | 'mysql' | 'redis';

export type AppSource =
  | { kind: 'github'; repo: string; branch: string; installationId: string }
  | { kind: 'image'; image: string }
  /** Uploaded files: built from a recipe (Dockerfile) that downloads them. Empty = leave the recipe as it is. */
  | { kind: 'upload'; dockerfile: string };

export type ResourceLimits = { cpus: number; memoryMb: number };

export type AppSpec = {
  name: string;
  source: AppSource;
  buildPack: BuildPack;
  installCommand?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  rootDirectory?: string | null;
  dockerfilePath?: string | null;
  publishDirectory?: string | null;
  port: number;
  healthCheckPath?: string | null;
  autoDeploy: boolean;
  previews: boolean;
  limits: ResourceLimits;
  domains: string[];
  serverRef?: string | null;
};

export type DeploymentInfo = {
  ref: string;
  status: DeployStatus;
  commitSha?: string | null;
  commitMessage?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  /** Plain-language failure reason, already translated for customers. */
  error?: { summary: string; hint?: string } | null;
};

export type LogLine = { at: string; text: string; level?: 'info' | 'warn' | 'error' };
export type LogChunk = { lines: LogLine[]; next: number; done: boolean };

export type MetricPoint = { at: string; cpuPct: number; memoryMb: number; netInKb: number; netOutKb: number; diskMb: number };
export type Metrics = { points: MetricPoint[]; limits: ResourceLimits } | null;

export type EnvVarInput = { key: string; value: string; isBuildTime: boolean };
export type DomainStatus = { ssl: 'pending' | 'active' | 'error'; message?: string };

export type DatabaseConnection = { engine: DatabaseEngine; host: string; port: number; user?: string; password: string; database?: string; url: string; internalUrl: string };

export type ServerInfo = { ref: string; name: string; ip: string; reachable: boolean };
/** null = the engine can't report it (Coolify has no API for server CPU/RAM/disk; see docs/launchpad/COOLIFY.md). */
export type ServerCapacity = { cpuPct: number | null; memoryPct: number | null; diskPct: number | null; apps: number };

export interface DeploymentProvider {
  readonly name: 'mock' | 'coolify';

  createProject(name: string): Promise<{ ref: string }>;
  deleteProject(ref: string): Promise<void>;

  createApplication(projectRef: string, spec: AppSpec): Promise<{ ref: string }>;
  updateApplication(ref: string, patch: Partial<AppSpec>): Promise<void>;
  deleteApplication(ref: string): Promise<void>;

  deploy(ref: string, opts?: { force?: boolean; commitSha?: string }): Promise<{ deploymentRef: string }>;
  redeploy(ref: string): Promise<{ deploymentRef: string }>;
  rollback(ref: string, toDeploymentRef: string): Promise<{ deploymentRef: string }>;
  cancelDeployment(deploymentRef: string): Promise<void>;

  start(ref: string): Promise<void>;
  stop(ref: string): Promise<void>;
  restart(ref: string): Promise<void>;

  getDeployments(ref: string): Promise<DeploymentInfo[]>;
  getDeploymentStatus(deploymentRef: string): Promise<DeploymentInfo>;
  /** Build log lines from offset `since` (line index). Poll until `done`. */
  getBuildLogs(deploymentRef: string, since?: number): Promise<LogChunk>;
  getRuntimeLogs(ref: string, opts?: { lines?: number }): Promise<LogLine[]>;
  /** null when the engine can't report metrics (see docs/launchpad/PLAN.md §2). */
  getMetrics(ref: string, opts?: { minutes?: number }): Promise<Metrics>;

  setEnvironmentVariables(ref: string, vars: EnvVarInput[]): Promise<void>;
  deleteEnvironmentVariables(ref: string, keys: string[]): Promise<void>;
  /** Names only: values never leave our database. */
  getEnvironmentVariables(ref: string): Promise<{ key: string; isBuildTime: boolean }[]>;

  addDomain(ref: string, hostname: string): Promise<void>;
  removeDomain(ref: string, hostname: string): Promise<void>;
  getDomainStatus(ref: string, hostname: string): Promise<DomainStatus>;

  setResourceLimits(ref: string, limits: ResourceLimits): Promise<void>;

  createDatabase(projectRef: string, opts: { engine: DatabaseEngine; name: string; serverRef?: string | null }): Promise<{ ref: string }>;
  deleteDatabase(ref: string): Promise<void>;
  startDatabase(ref: string): Promise<void>;
  stopDatabase(ref: string): Promise<void>;
  getDatabaseConnectionInfo(ref: string): Promise<DatabaseConnection>;

  listServers(): Promise<ServerInfo[]>;
  getServerCapacity(serverRef: string): Promise<ServerCapacity>;
}

/** Error with a message safe to show customers (no raw engine output, no stack traces). */
export class ProviderError extends Error {
  constructor(public readonly userMessage: string, public readonly detail?: string) {
    super(userMessage);
    this.name = 'ProviderError';
  }
}
