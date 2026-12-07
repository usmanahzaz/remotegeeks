import crypto from 'crypto';
import type { Commit, GithubClient, Repo } from './index';

/**
 * The real GitHub App client: app JWT (RS256) → installation access token → GitHub REST API.
 * Configuration comes from GITHUB_APP_* variables; nothing here is ever sent to browsers or logged.
 */

const API = 'https://api.github.com';
const UA = 'RemoteGeeks-Launchpad';

export type GithubAppConfig = { appId: string; privateKey: string; slug?: string; clientId?: string; clientSecret?: string; webhookSecret?: string };

export function githubAppConfig(): GithubAppConfig | null {
  const appId = process.env.GITHUB_APP_ID?.trim();
  const privateKey = normalisePem(process.env.GITHUB_APP_PRIVATE_KEY ?? '');
  if (!appId || !privateKey) return null;
  return {
    appId,
    privateKey,
    slug: process.env.GITHUB_APP_SLUG?.trim(),
    clientId: process.env.GITHUB_APP_CLIENT_ID?.trim(),
    clientSecret: process.env.GITHUB_APP_CLIENT_SECRET?.trim(),
    webhookSecret: process.env.GITHUB_APP_WEBHOOK_SECRET?.trim(),
  };
}

/** Railway variables often hold the PEM with literal "\n" sequences; accept both forms. */
export function normalisePem(raw: string) {
  const s = raw.trim().replace(/\\n/g, '\n');
  return s.includes('-----BEGIN') ? s : '';
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');

/** A short-lived JWT that authenticates as the GitHub App itself (max 10 minutes; we use 9). */
export function appJwt(appId: string, privateKey: string, now = Math.floor(Date.now() / 1000)) {
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: appId }));
  const sig = crypto.createSign('RSA-SHA256').update(`${header}.${body}`).sign(privateKey);
  return `${header}.${body}.${b64url(sig)}`;
}

export class GithubError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Fetch = typeof fetch;

export class GithubAppClient implements GithubClient {
  readonly mock = false;
  private tokens = new Map<string, { token: string; expires: number }>();
  constructor(private readonly cfg: GithubAppConfig, private readonly fetchFn: Fetch = fetch) {}

  private async request<T>(path: string, auth: string, init: { method?: string; body?: unknown; accept?: string } = {}): Promise<{ status: number; data: T | null; text: string }> {
    const res = await this.fetchFn(path.startsWith('http') ? path : `${API}${path}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: auth, Accept: init.accept ?? 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': UA, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    });
    const text = await res.text();
    let data: T | null = null;
    try { data = text ? (JSON.parse(text) as T) : null; } catch { /* raw content */ }
    if (res.status >= 400 && res.status !== 404) throw new GithubError(`GitHub answered ${res.status} for ${path.split('?')[0]}`, res.status);
    return { status: res.status, data, text };
  }

  /** As the app (JWT): details of one installation, or null if it doesn't exist / was removed. */
  async getInstallation(installationId: string) {
    const r = await this.request<{ id: number; account: { login: string; type: string } | null; repository_selection: 'all' | 'selected'; suspended_at: string | null }>(`/app/installations/${encodeURIComponent(installationId)}`, `Bearer ${appJwt(this.cfg.appId, this.cfg.privateKey)}`);
    return r.status === 404 ? null : r.data;
  }

  /** Installation access token, cached until five minutes before it expires. */
  async installationToken(installationId: string) {
    const hit = this.tokens.get(installationId);
    if (hit && hit.expires - Date.now() > 5 * 60_000) return hit.token;
    const r = await this.request<{ token: string; expires_at: string }>(`/app/installations/${encodeURIComponent(installationId)}/access_tokens`, `Bearer ${appJwt(this.cfg.appId, this.cfg.privateKey)}`, { method: 'POST' });
    if (r.status === 404 || !r.data?.token) throw new GithubError('This GitHub connection was removed. Connect GitHub again.', 404);
    this.tokens.set(installationId, { token: r.data.token, expires: new Date(r.data.expires_at).getTime() });
    return r.data.token;
  }

  private async asInstallation<T>(installationId: string, path: string, accept?: string) {
    return this.request<T>(path, `token ${await this.installationToken(installationId)}`, { accept });
  }

  async listRepos(installationId: string): Promise<Repo[]> {
    const out: Repo[] = [];
    for (let page = 1; page <= 10; page++) {
      const r = await this.asInstallation<{ repositories: { full_name: string; description: string | null; private: boolean; default_branch: string; pushed_at: string | null; archived: boolean }[] }>(installationId, `/installation/repositories?per_page=100&page=${page}`);
      const repos = r.data?.repositories ?? [];
      out.push(...repos.filter((x) => !x.archived).map((x) => ({ fullName: x.full_name, description: x.description ?? '', private: x.private, defaultBranch: x.default_branch, updatedAt: x.pushed_at ?? undefined })));
      if (repos.length < 100) break;
    }
    return out.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
  }

  async listBranches(installationId: string, repo: string): Promise<string[]> {
    const out: string[] = [];
    for (let page = 1; page <= 5; page++) {
      const r = await this.asInstallation<{ name: string }[]>(installationId, `/repos/${repoPath(repo)}/branches?per_page=100&page=${page}`);
      const list = r.data ?? [];
      out.push(...list.map((b) => b.name));
      if (list.length < 100) break;
    }
    return out;
  }

  async latestCommit(installationId: string, repo: string, branch: string): Promise<Commit | null> {
    const r = await this.asInstallation<{ sha: string; commit: { message: string; author: { name: string } | null }; author: { login: string } | null }>(installationId, `/repos/${repoPath(repo)}/commits/${encodeURIComponent(branch)}`);
    if (!r.data?.sha) return null;
    return { sha: r.data.sha.slice(0, 7), message: r.data.commit.message.split('\n')[0].slice(0, 200), author: r.data.author?.login ?? r.data.commit.author?.name ?? 'unknown' };
  }

  async listFiles(installationId: string, repo: string, branch: string): Promise<string[]> {
    const r = await this.asInstallation<{ tree: { path: string; type: string }[] }>(installationId, `/repos/${repoPath(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    // Detection only needs the first few levels; skip dependency folders
    return (r.data?.tree ?? []).filter((t) => t.type === 'blob' && t.path.split('/').length <= 4 && !/(^|\/)(node_modules|vendor|\.git)\//.test(t.path)).map((t) => t.path).slice(0, 20_000);
  }

  async readFile(installationId: string, repo: string, branch: string, path: string): Promise<string | null> {
    const clean = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    const r = await this.asInstallation<unknown>(installationId, `/repos/${repoPath(repo)}/contents/${clean}?ref=${encodeURIComponent(branch)}`, 'application/vnd.github.raw+json');
    if (r.status === 404) return null;
    return r.text.length > 512_000 ? r.text.slice(0, 512_000) : r.text;
  }
}

/** owner/name → URL path, refusing anything that isn't a plain repository name. */
export function repoPath(repo: string) {
  if (!/^[\w.-]{1,100}\/[\w.-]{1,100}$/.test(repo)) throw new GithubError('That isn’t a valid repository name.', 400);
  const [o, n] = repo.split('/');
  return `${encodeURIComponent(o)}/${encodeURIComponent(n)}`;
}

/* ---------------- Install flow helpers ---------------- */

/** Exchanges the OAuth code GitHub sends back after installation for a user token (proves who installed it). */
export async function exchangeOAuthCode(cfg: GithubAppConfig, code: string, fetchFn: Fetch = fetch): Promise<string | null> {
  if (!cfg.clientId || !cfg.clientSecret) return null;
  const res = await fetchFn('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ client_id: cfg.clientId, client_secret: cfg.clientSecret, code }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => null)) as { access_token?: string } | null;
  return data?.access_token ?? null;
}

/** Installations of this app that the GitHub user behind `userToken` can access (null if GitHub couldn't be asked). */
export async function userInstallationIds(userToken: string, fetchFn: Fetch = fetch): Promise<string[] | null> {
  const ids: string[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetchFn(`${API}/user/installations?per_page=100&page=${page}`, { headers: { Authorization: `token ${userToken}`, Accept: 'application/vnd.github+json', 'User-Agent': UA }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { installations?: { id: number }[] };
    const list = data.installations ?? [];
    ids.push(...list.map((i) => String(i.id)));
    if (list.length < 100) break;
  }
  return ids;
}

/** True when the GitHub user behind `userToken` can access installation `installationId` of this app. */
export async function userCanAccessInstallation(userToken: string, installationId: string, fetchFn: Fetch = fetch): Promise<boolean> {
  const ids = await userInstallationIds(userToken, fetchFn);
  return !!ids?.includes(String(installationId));
}

/**
 * May this GitHub user link installation `inst` to a RemoteGeeks account? An installation gives Launchpad every
 * repository it covers. On a personal account only that user may link it. On an organisation, only someone who can
 * already read every repository the installation covers: an ordinary member who can see one repository must not hand
 * the whole organisation's code to their own RemoteGeeks account. (Uses no extra GitHub permissions: the user's own
 * view of the installation's repositories is compared with the app's.)
 */
export async function userMayLinkInstallation(
  userToken: string,
  inst: { id?: number | string; account?: { login?: string; type?: string } | null },
  installationRepos: () => Promise<{ fullName: string }[]>,
  fetchFn: Fetch = fetch,
): Promise<boolean> {
  const login = inst.account?.login;
  if (!login || inst.id == null) return false;
  const headers = { Authorization: `token ${userToken}`, Accept: 'application/vnd.github+json', 'User-Agent': UA };
  if (inst.account?.type !== 'Organization') {
    const res = await fetchFn(`${API}/user`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return false;
    return ((await res.json()) as { login?: string }).login?.toLowerCase() === login.toLowerCase();
  }
  const visible = new Set<string>();
  for (let page = 1; page <= 10; page++) {
    const res = await fetchFn(`${API}/user/installations/${encodeURIComponent(String(inst.id))}/repositories?per_page=100&page=${page}`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return false;
    const list = ((await res.json()) as { repositories?: { full_name: string }[] }).repositories ?? [];
    for (const r of list) visible.add(r.full_name.toLowerCase());
    if (list.length < 100) break;
  }
  const all = await installationRepos();
  return all.every((r) => visible.has(r.fullName.toLowerCase()));
}

/** GitHub's page for installing the app on an account (or changing which repositories it can see). */
export const installUrl = (slug: string, state: string) => `https://github.com/apps/${encodeURIComponent(slug)}/installations/new?state=${encodeURIComponent(state)}`;

/** GitHub sign-in for the app: tells us who the customer is on GitHub, so installs they already made can be linked. */
export const authorizeUrl = (clientId: string, state: string) => `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}&state=${encodeURIComponent(state)}`;

export { isOwnOrigin } from '../../panel/next';

/** Key for signing install `state` (derived from PAYLOAD_SECRET, never sent anywhere). */
export function stateSecret() {
  const base = process.env.PAYLOAD_SECRET ?? '';
  if (base.length < 16) throw new Error('PAYLOAD_SECRET must be set');
  return crypto.createHash('sha256').update(`launchpad-github-state:${base}`).digest('hex');
}

/**
 * Signed `state` for the GitHub round trip: ties it to one organisation and customer, and remembers the address the
 * customer started from (their sign-in cookie belongs to that address).
 */
export function signState(secret: string, organisationId: number, customerId: number, now = Date.now(), origin?: string) {
  const body = `${organisationId}.${customerId}.${now + 30 * 60_000}${origin ? `.${Buffer.from(origin).toString('base64url')}` : ''}`;
  return `${body}.${crypto.createHmac('sha256', secret).update(`lp-gh:${body}`).digest('base64url')}`;
}

export function verifyState(secret: string, state: string, now = Date.now()): { organisationId: number; customerId: number; origin?: string } | null {
  const parts = state.split('.');
  if (parts.length !== 4 && parts.length !== 5) return null;
  const sig = parts.pop()!;
  const [org, cust, exp, host] = parts;
  const expected = crypto.createHmac('sha256', secret).update(`lp-gh:${parts.join('.')}`).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (!(Number(exp) > now)) return null;
  return { organisationId: Number(org), customerId: Number(cust), ...(host ? { origin: Buffer.from(host, 'base64url').toString() } : {}) };
}

/** Checks GitHub's X-Hub-Signature-256 header against the raw body. */
export function verifyWebhookSignature(secret: string, rawBody: string, header: string | null) {
  if (!secret || !header?.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
  return header.length === expected.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}
