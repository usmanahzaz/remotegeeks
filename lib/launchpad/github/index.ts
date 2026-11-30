import 'server-only';
import { MOCK_REPOS, findMockRepo } from './mock-repos';
import { GithubAppClient, githubAppConfig } from './app';

/**
 * GitHub access for Launchpad: the real GitHub App client (./app.ts) when GITHUB_APP_ID and
 * GITHUB_APP_PRIVATE_KEY are set, otherwise the demo repositories.
 */

export type Repo = { fullName: string; description: string; private: boolean; defaultBranch: string; updatedAt?: string };
export type Commit = { sha: string; message: string; author: string };

export interface GithubClient {
  readonly mock: boolean;
  listRepos(installationId: string): Promise<Repo[]>;
  listBranches(installationId: string, repo: string): Promise<string[]>;
  latestCommit(installationId: string, repo: string, branch: string): Promise<Commit | null>;
  /** All file paths at the branch head (trimmed to the first levels; enough for detection). */
  listFiles(installationId: string, repo: string, branch: string): Promise<string[]>;
  readFile(installationId: string, repo: string, branch: string, path: string): Promise<string | null>;
}

const mockClient: GithubClient = {
  mock: true,
  async listRepos() {
    return MOCK_REPOS.map(({ fullName, description, private: p, defaultBranch }) => ({ fullName, description, private: p, defaultBranch }));
  },
  async listBranches(_i, repo) {
    return findMockRepo(repo)?.branches ?? [];
  },
  async latestCommit(_i, repo) {
    return findMockRepo(repo)?.commits[0] ?? null;
  },
  async listFiles(_i, repo) {
    return Object.keys(findMockRepo(repo)?.files ?? {});
  },
  async readFile(_i, repo, _b, path) {
    return findMockRepo(repo)?.files[path.replace(/^\/+/, '')] ?? null;
  },
};

export const githubConfigured = () => !!githubAppConfig();

let real: GithubAppClient | null = null;
/** The real client (for install checks and webhooks), or null in demo mode. */
export function githubApp(): GithubAppClient | null {
  const cfg = githubAppConfig();
  if (!cfg) return null;
  return (real ??= new GithubAppClient(cfg));
}

export function getGithub(): GithubClient {
  return githubApp() ?? mockClient;
}

/** Reads the files detection needs, relative to the app's root directory. */
export async function repoFiles(gh: GithubClient, installationId: string, repo: string, branch: string, root = '/') {
  const prefix = root.replace(/^\/+|\/+$/g, '');
  const all = await gh.listFiles(installationId, repo, branch);
  const inRoot = new Set(all.filter((p) => !prefix || p.startsWith(`${prefix}/`)).map((p) => (prefix ? p.slice(prefix.length + 1) : p)));
  const cache = new Map<string, string | null>();
  for (const p of inRoot) {
    // Only small, relevant files are read: manifests, lockfile markers, env examples, entry points
    if (/^(package\.json|composer\.json|requirements\.txt|pyproject\.toml|Procfile|runtime\.txt|\.python-version|\.nvmrc|\.node-version|Dockerfile|\.env\.(example|sample|template)|env\.example|server\.js|index\.js|src\/index\.js|app\.py)$/.test(p)) {
      cache.set(p, await gh.readFile(installationId, repo, branch, prefix ? `${prefix}/${p}` : p));
    }
  }
  return { has: (p: string) => inRoot.has(p), read: (p: string) => cache.get(p) ?? null };
}
