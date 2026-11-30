import 'server-only';
import { MOCK_REPOS, findMockRepo } from './mock-repos';

/**
 * GitHub access for Launchpad. The real client (GitHub App: JWT → installation token → REST API)
 * arrives with the GitHub App setup; until GITHUB_APP_ID is set, the demo repositories are used.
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

export const githubConfigured = () => !!process.env.GITHUB_APP_ID && !!process.env.GITHUB_APP_PRIVATE_KEY;

export function getGithub(): GithubClient {
  if (githubConfigured()) {
    // Real GitHub App client is part of the GitHub App setup (milestone 2, part 3 / server phase).
    throw new Error('GitHub App client is not built yet. Unset GITHUB_APP_ID to use the demo repositories.');
  }
  return mockClient;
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
