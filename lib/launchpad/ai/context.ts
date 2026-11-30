import { getPayload } from 'payload';
import config from '@payload-config';
import type { LaunchpadApp } from '@/cms/payload-types';
import { decrypt } from '@/lib/crypto';
import { getProvider } from '../provider';

/**
 * What the assistant may know about an app: settings, recent deployments, logs, variable NAMES and
 * resource use. Secret values never leave this file: every known variable value (and anything that
 * looks like a credential) is scrubbed from logs before they reach the model.
 */

const getPayloadClient = () => getPayload({ config });
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

export function scrub(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) if (s && s.length >= 4) out = out.split(s).join('[secret]');
  return out
    .replace(/(:\/\/[^:/\s@]+:)[^@\s]+@/g, '$1[secret]@') // credentials in URLs
    .replace(/\b((?:api[_-]?key|secret|token|password|passwd|pwd|authorization|bearer)[\w-]*\s*[:=]\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1[secret]')
    .replace(/\b(sk|pk|rk|ghp|gho|github_pat|xox[bpa]|AKIA)[-_A-Za-z0-9]{12,}\b/g, '[secret]')
    .replace(/\b[A-Za-z0-9+/_-]{40,}={0,2}\b/g, '[redacted]');
}

export type AppContext = {
  text: string; // compact description for the model
  latestFailed: { summary?: string | null; hint?: string | null; logs: string[] } | null;
  deployments: { id: number; status: string; commit: string; when: string }[];
  envKeys: string[];
  port: number;
};

export async function buildAppContext(app: LaunchpadApp): Promise<AppContext> {
  const payload = await getPayloadClient();
  const provider = getProvider();
  const [deps, env, dbs] = await Promise.all([
    payload.find({ collection: 'launchpad-deployments', where: { app: { equals: app.id } }, sort: '-createdAt', limit: 6, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'launchpad-env-vars', where: { app: { equals: app.id } }, limit: 300, depth: 0, overrideAccess: true, showHiddenFields: true }),
    payload.find({ collection: 'launchpad-databases', where: { project: { equals: idOf(app.project) } }, limit: 20, depth: 0, overrideAccess: true }),
  ]);
  const secrets = env.docs.map((e) => { try { return e.valueEncrypted ? decrypt(e.valueEncrypted) : ''; } catch { return ''; } });
  const latest = deps.docs[0];
  let buildLog: string[] = [];
  if (latest?.providerRef) {
    const chunk = await provider.getBuildLogs(latest.providerRef, 0).catch(() => null);
    buildLog = (chunk?.lines ?? []).slice(-40).map((l) => `${l.level === 'error' ? 'ERROR ' : l.level === 'warn' ? 'WARN ' : ''}${l.text}`);
  }
  const runtime = app.providerRef && app.status === 'live' ? (await provider.getRuntimeLogs(app.providerRef, { lines: 30 }).catch(() => [])).map((l) => `${l.level === 'error' ? 'ERROR ' : ''}${l.text}`) : [];
  const metrics = app.providerRef ? await provider.getMetrics(app.providerRef, { minutes: 60 }).catch(() => null) : null;
  const avg = (f: (p: NonNullable<typeof metrics>['points'][number]) => number) => metrics?.points.length ? Math.round(metrics.points.reduce((a, p) => a + f(p), 0) / metrics.points.length) : null;
  const clean = (lines: string[]) => lines.map((l) => scrub(l, secrets).slice(0, 400));

  const b = app.build;
  const lines = [
    `App: ${app.name} (ref ${app.ref}), status ${app.status}${app.currentDeployment ? ', a previous version is live' : ', never been live'}`,
    `Source: ${app.source?.repo ?? app.source?.image ?? 'unknown'} branch ${app.source?.branch ?? '-'}; auto-deploy ${app.autoDeploy ? 'on' : 'off'}`,
    `Build: framework ${b?.framework ?? '?'}; build pack ${b?.buildPack}; ${b?.runtimeVersion ?? ''} ${b?.packageManager ?? ''}`.trim(),
    `Commands: install "${b?.installCommand ?? 'automatic'}", build "${b?.buildCommand ?? 'none'}", start "${b?.startCommand ?? 'automatic'}"; root ${b?.rootDirectory ?? '/'}${b?.dockerfilePath ? `; Dockerfile ${b.dockerfilePath}` : ''}`,
    `Networking: port ${app.network?.port ?? 3000} (PORT is set to this), health check ${app.network?.healthCheckPath ?? '/'}, address ${app.network?.defaultHost}`,
    `Limits: ${app.limits?.cpus ?? 0.5} vCPU, ${app.limits?.memoryMb ?? 512} MB`,
    `Environment variable names (values hidden): ${env.docs.map((e) => `${e.key}${e.source === 'database' ? ' (from database)' : ''}`).join(', ') || 'none'}`,
    `Databases in project: ${dbs.docs.map((d) => `${d.name} (${d.engine}, ${d.status}${(d.linkedApps ?? []).map(idOf).includes(app.id) ? ', connected' : ''})`).join('; ') || 'none'}`,
    metrics ? `Last hour: CPU avg ${avg((p) => p.cpuPct)}%, memory avg ${avg((p) => p.memoryMb)} MB of ${metrics.limits.memoryMb} MB` : 'Metrics: not available',
    'Recent deployments (newest first):',
    ...deps.docs.map((d) => `- #${d.id} ${d.status}${d.trigger === 'rollback' ? ' (rollback)' : ''} commit ${d.commitSha ?? '?'} "${d.commitMessage ?? ''}" ${d.createdAt}${d.errorSummary ? ` | error: ${d.errorSummary}${d.errorHint ? ` | hint: ${d.errorHint}` : ''}` : ''}`),
    buildLog.length ? `Build log of #${latest?.id} (last lines):\n${clean(buildLog).join('\n')}` : 'Build log: none',
    runtime.length ? `Runtime log (recent):\n${clean(runtime).join('\n')}` : 'Runtime log: app not running',
  ];
  return {
    text: lines.join('\n'),
    latestFailed: latest?.status === 'failed' ? { summary: latest.errorSummary, hint: latest.errorHint, logs: clean(buildLog) } : null,
    deployments: deps.docs.map((d) => ({ id: d.id, status: d.status, commit: d.commitSha ?? '', when: d.createdAt })),
    envKeys: env.docs.map((e) => e.key),
    port: app.network?.port ?? 3000,
  };
}
