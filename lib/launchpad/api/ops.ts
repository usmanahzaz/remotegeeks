import { getPayload } from 'payload';
import config from '@payload-config';
import { hit } from '@/lib/rate-limit';
import { ProviderError, getProvider } from '../provider';
import { verifyToken, type TokenScope } from '../tokens';
import { isTerminal, setAppRunning, startDeployment, syncDeployment, type Actor } from '../service';
import { listEnv, setEnv } from '../manage';
import { addAppDomain, removeAppDomain, checkAppDomain, instructionsFor } from '../domains';
import { getEntitlements } from '../entitlements';

/**
 * The operations behind the public REST API (/api/launchpad/v1), the MCP server and the CLI.
 * Every call: valid, unexpired, unrevoked token → rate limit → scope check → the app must belong to the
 * token's organisation. Secret values are write-only here: variables are listed by name only.
 */

export type ApiAuth = { organisationId: number; scopes: TokenScope[]; tokenId: number; customerId: number | null; name: string };
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

/** Bearer token → auth context (or ApiError 401/429). */
/**
 * Who is calling: a Launchpad API token (rglp_…, REST API and MCP), or, for the MCP server only, an access token from
 * "Sign in with RemoteGeeks" (rglpa_…), which must have been issued for that MCP address (`resource`).
 */
export async function authenticate(authorization: string | null, ip: string, resource?: string): Promise<ApiAuth> {
  const raw = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];
  if (!raw) throw new ApiError(401, 'unauthorized', 'Send your Launchpad token as “Authorization: Bearer rglp_…”, or connect with “Sign in with RemoteGeeks”.');
  const auth = raw.startsWith('rglpa_')
    ? (resource ? await (await import('@/lib/launchpad/oauth/store')).verifyAccessToken(raw, resource) : null)
    : await verifyToken(raw);
  if (!auth) {
    if (!hit('lpapiauth', ip)) throw new ApiError(429, 'rate_limited', 'Too many requests. Try again in a few minutes.');
    throw new ApiError(401, 'invalid_token', 'This token is invalid, expired or revoked. Create a new one in Launchpad → AI tools, or connect again.');
  }
  if (!hit('lpapi', `t${auth.tokenId}`)) throw new ApiError(429, 'rate_limited', 'Rate limit: 120 requests a minute per token.');
  return auth;
}

export function requireScope(auth: ApiAuth, scope: TokenScope) {
  if (auth.scopes.includes(scope)) return;
  // Negative ids are apps connected with "Sign in with RemoteGeeks" (lib/launchpad/oauth/store.ts)
  if (auth.tokenId < 0) throw new ApiError(403, 'missing_scope', `This connection wasn’t allowed to do that. To allow it, disconnect the app in Launchpad → AI tools, connect again and tick “${scope}”.`);
  throw new ApiError(403, 'missing_scope', `This token can’t do that. It needs the “${scope}” permission (Launchpad → AI tools → create a token with it).`);
}

const actorOf = (auth: ApiAuth): Actor => ({ customerId: auth.customerId ?? undefined, via: 'api' });

async function appFor(auth: ApiAuth, ref: string) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { equals: auth.organisationId } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new ApiError(404, 'not_found', `No app “${ref}” in this account. List apps to see their names.`);
  return docs[0];
}

/** Turns internal errors into API errors with customer-safe messages. */
export async function run<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof ProviderError) throw new ApiError(400, 'rejected', err.userMessage);
    console.error('[launchpad api] failed', err);
    throw new ApiError(500, 'internal', 'Something went wrong on our side. Please try again in a moment.');
  }
}

/* ---------------- read ---------------- */

const appSummary = (a: Awaited<ReturnType<typeof appFor>>) => ({
  ref: a.ref, name: a.name, status: a.status, url: a.network?.defaultHost ? `https://${a.network.defaultHost}` : null,
  framework: a.build?.framework ?? null, repo: a.source?.repo ?? null, branch: a.source?.branch ?? null,
  port: a.network?.port ?? null, lastDeployedAt: a.lastDeployedAt ?? null,
});

export async function listApps(auth: ApiAuth) {
  requireScope(auth, 'read');
  const payload = await getPayloadClient();
  const [apps, projects] = await Promise.all([
    payload.find({ collection: 'launchpad-apps', where: { organisation: { equals: auth.organisationId } }, sort: 'name', limit: 200, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'launchpad-projects', where: { organisation: { equals: auth.organisationId } }, limit: 200, depth: 0, overrideAccess: true }),
  ]);
  return projects.docs.map((p) => ({ project: p.name, apps: apps.docs.filter((a) => idOf(a.project) === p.id).map(appSummary) })).filter((p) => p.apps.length);
}

export async function getApp(auth: ApiAuth, ref: string) {
  requireScope(auth, 'read');
  const a = await appFor(auth, ref);
  const ent = await getEntitlements(auth.organisationId);
  return { ...appSummary(a), limits: a.limits, plan: ent.plan };
}

const depView = (d: { id: number; status: string; commitSha?: string | null; commitMessage?: string | null; trigger?: string | null; createdAt: string; durationSec?: number | null; errorSummary?: string | null; errorHint?: string | null }) => ({
  id: d.id, status: d.status, commit: d.commitSha ?? null, message: d.commitMessage ?? null, trigger: d.trigger ?? null, createdAt: d.createdAt, durationSec: d.durationSec ?? null,
  error: d.errorSummary ? { summary: d.errorSummary, hint: d.errorHint ?? null } : null,
});

export async function listDeployments(auth: ApiAuth, ref: string) {
  requireScope(auth, 'read');
  const a = await appFor(auth, ref);
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: a.id } }, sort: '-createdAt', limit: 20, depth: 0, overrideAccess: true });
  return Promise.all(docs.map(async (d) => depView(await syncDeployment(d))));
}

async function deploymentFor(auth: ApiAuth, id: number) {
  const payload = await getPayloadClient();
  const d = await payload.findByID({ collection: 'launchpad-deployments', id, depth: 0, overrideAccess: true }).catch(() => null);
  if (!d || idOf(d.organisation) !== auth.organisationId) throw new ApiError(404, 'not_found', `No deployment #${id} in this account.`);
  return syncDeployment(d);
}

export async function getDeployment(auth: ApiAuth, id: number) {
  requireScope(auth, 'read');
  return depView(await deploymentFor(auth, id));
}

export async function deploymentLogs(auth: ApiAuth, id: number, since = 0) {
  requireScope(auth, 'read');
  const d = await deploymentFor(auth, id);
  if (!d.providerRef) return { lines: [], next: 0, done: true, status: d.status };
  const chunk = await getProvider().getBuildLogs(d.providerRef, since);
  return { ...chunk, done: chunk.done || isTerminal(d.status), status: d.status };
}

export async function runtimeLogs(auth: ApiAuth, ref: string, lines = 100) {
  requireScope(auth, 'read');
  const a = await appFor(auth, ref);
  if (!a.providerRef) return [];
  return getProvider().getRuntimeLogs(a.providerRef, { lines: Math.min(Math.max(lines, 1), 1000) });
}

export async function listVariables(auth: ApiAuth, ref: string) {
  requireScope(auth, 'read');
  const a = await appFor(auth, ref);
  return (await listEnv(a.id)).map(({ key, source, updatedAt }) => ({ key, source, updatedAt })); // names only
}

export async function listDomains(auth: ApiAuth, ref: string) {
  requireScope(auth, 'read');
  const a = await appFor(auth, ref);
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { app: { equals: a.id } }, limit: 20, depth: 1, overrideAccess: true });
  return docs.map((d) => ({
    hostname: d.hostname, dns: d.dnsStatus, ssl: d.sslStatus, connected: !!d.verifiedAt, disabled: d.disabledReason ?? null,
    records: instructionsFor(d, a, typeof d.domain === 'object' && d.domain ? d.domain.name : null).map(({ type, host, value }) => ({ type, host, value })),
    problems: ((d.lastCheck ?? {}) as { problems?: { text: string }[] }).problems?.map((p) => p.text) ?? [],
  }));
}

/* ---------------- write ---------------- */

export async function deploy(auth: ApiAuth, ref: string) {
  requireScope(auth, 'deploy');
  const a = await appFor(auth, ref);
  let commit = null;
  if (a.source?.installation && a.source.repo) {
    const payload = await getPayloadClient();
    const inst = await payload.findByID({ collection: 'launchpad-github-installations', id: idOf(a.source.installation), depth: 0, overrideAccess: true }).catch(() => null);
    if (inst) { const { getGithub } = await import('../github'); commit = await getGithub().latestCommit(inst.installationId, a.source.repo, a.source.branch ?? 'main').catch(() => null); }
  }
  return depView(await startDeployment(a.id, actorOf(auth), { commit }));
}

export async function rollback(auth: ApiAuth, ref: string, deploymentId?: number) {
  requireScope(auth, 'deploy');
  const a = await appFor(auth, ref);
  const payload = await getPayloadClient();
  let target;
  if (deploymentId) {
    target = await deploymentFor(auth, deploymentId);
    if (idOf(target.app) !== a.id) throw new ApiError(400, 'rejected', 'That deployment belongs to another app.');
  } else {
    // Default: the most recent earlier version that went live
    const { docs } = await payload.find({ collection: 'launchpad-deployments', where: { and: [{ app: { equals: a.id } }, { status: { equals: 'superseded' } }] }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true });
    target = docs[0];
  }
  if (!target || !['live', 'superseded'].includes(target.status)) throw new ApiError(400, 'rejected', 'There’s no earlier version that went live to roll back to.');
  return depView(await startDeployment(a.id, actorOf(auth), { rollbackOf: target }));
}

export async function setRunning(auth: ApiAuth, ref: string, action: 'start' | 'stop' | 'restart') {
  requireScope(auth, 'deploy');
  const a = await appFor(auth, ref);
  await setAppRunning(a.id, action, actorOf(auth));
  return { ok: true, action };
}

const KEY = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
export async function setVariable(auth: ApiAuth, ref: string, key: string, value: string) {
  requireScope(auth, 'configure');
  if (!KEY.test(key)) throw new ApiError(400, 'invalid', 'Variable names use letters, numbers and underscores, not starting with a number.');
  if (typeof value !== 'string') throw new ApiError(400, 'invalid', 'Send the value as a string.');
  const a = await appFor(auth, ref);
  await setEnv(a, [{ key, value }], [], actorOf(auth));
  return { ok: true, key, note: 'Saved. Redeploy to apply.' };
}

export async function deleteVariable(auth: ApiAuth, ref: string, key: string) {
  requireScope(auth, 'configure');
  const a = await appFor(auth, ref);
  await setEnv(a, [], [key], actorOf(auth));
  return { ok: true, key, note: 'Deleted. Redeploy to apply.' };
}

export async function addDomain(auth: ApiAuth, ref: string, hostname: string) {
  requireScope(auth, 'domains');
  const a = await appFor(auth, ref);
  const ent = await getEntitlements(auth.organisationId);
  if (!ent.customDomains) throw new ApiError(403, 'plan', 'Custom domains aren’t included in this account’s plan.');
  const { rec } = await addAppDomain(a, hostname, { customerId: auth.customerId ?? undefined });
  const checked = await checkAppDomain(rec, a).catch(() => rec);
  return {
    hostname: checked.hostname, dns: checked.dnsStatus, connected: !!checked.verifiedAt,
    records: instructionsFor(checked, a, null).map(({ type, host, value, why }) => ({ type, host, value, why })),
    next: 'Add these DNS records where the domain’s DNS is managed. Launchpad checks automatically and connects the domain with HTTPS once they’re visible.',
  };
}

export async function removeDomain(auth: ApiAuth, ref: string, hostname: string) {
  requireScope(auth, 'domains');
  const a = await appFor(auth, ref);
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-app-domains', where: { and: [{ app: { equals: a.id } }, { hostname: { equals: hostname.toLowerCase() } }] }, limit: 1, depth: 0, overrideAccess: true });
  if (!docs[0]) throw new ApiError(404, 'not_found', `${hostname} isn’t on this app.`);
  await removeAppDomain(docs[0], a, { customerId: auth.customerId ?? undefined });
  return { ok: true, hostname };
}

/* ---------------- Deploy files directly (no GitHub) ---------------- */

export type FileInput = { path: string; content: string; encoding?: 'utf8' | 'base64' };

/**
 * Files sent by an AI tool become a new app, or a new version of an app that was deployed from files.
 * Same rules as a portal upload (lib/launchpad/uploads.ts), with the smaller limits of a chat.
 */
export async function deployFiles(auth: ApiAuth, input: { app?: string; name?: string; files: FileInput[] }) {
  requireScope(auth, 'deploy');
  const files = input.files.map((f) => ({ path: f.path, data: Buffer.from(f.content, f.encoding === 'base64' ? 'base64' : 'utf8') }));
  const { createUploadApp, deployNewVersion } = await import('../uploads');
  const actor = actorOf(auth);
  const r = input.app
    ? await deployNewVersion(await appFor(auth, input.app), files, 'ai', actor)
    : await createUploadApp({ organisationId: auth.organisationId, name: input.name ?? 'my-app', files, via: 'ai' }, actor);
  const app = await appFor(auth, r.ref);
  const payload = await getPayloadClient();
  const dep = (await payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true })).docs[0];
  return {
    app: r.ref,
    url: app.network?.defaultHost ? `https://${app.network.defaultHost}` : null,
    version: r.version,
    detected: r.framework,
    deployment_id: dep?.id ?? null,
    status: dep?.status ?? 'queued',
    next: 'Poll get_deployment_status with deployment_id until it is live or failed.',
    ...(r.missingEnv.length ? { variables_needed: r.missingEnv, note: 'The code expects these variables. Ask the user for the values and set them with set_env_var, then call deploy.' } : {}),
    ...(r.left.dockerfile ? { dockerfile_not_used: `The project's own Dockerfile can't be used for uploads; it was built as a ${r.framework} app with detected settings. Tell the user.` } : {}),
    ...(r.left.secrets.length ? { not_uploaded: r.left.secrets, why: 'Files holding secrets are never uploaded. Set their values with set_env_var instead.' } : {}),
  };
}
