import { getPayload } from 'payload';
import config from '@payload-config';
import { decrypt } from '@/lib/crypto';
import type { ApiAuth } from '../api/ops';
import { ProviderError } from '../provider';
import { AI_TOOLS, toProposal, type Proposal } from './tools';
import { scrub } from './context';
import { TEMPLATES, findTemplate } from '../templates';

/**
 * What the account assistant can look up and suggest. Every lookup runs here, on our server, with the
 * organisation of the person signed in: the model never chooses an account, so it can't reach another
 * customer's data. Lookups go through the same customer-facing operations as the public API (names of
 * variables only, never values), and everything is cleaned before it reaches the model: secret values,
 * credentials, internal addresses and the names of the systems underneath are removed.
 * Suggestions are only proposals: nothing changes until the customer clicks Apply.
 */

const getPayloadClient = () => getPayload({ config });
// Loaded on first use: they pull in server-only modules, and the tool definitions above are also used in tests
const opsModule = () => import('../api/ops');

/** A customer-safe message the model can pass on (same idea as the API's errors). */
class LookupError extends Error {}
const idOf = (v: unknown) => (typeof v === 'object' && v ? (v as { id: number }).id : (v as number));

const appRef = { type: 'string', description: 'The app’s ref, e.g. "store-7k2" (from the account overview or list_apps)' };
const lines = { type: 'integer', description: 'How many of the latest lines (default 80, at most 300)' };
const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });

/** Read-only lookups, all limited to the signed-in account. */
export const LOOKUP_TOOLS = [
  { name: 'list_apps', description: 'Lists every project and app in this account with status, address, framework, repository and branch.', input_schema: obj({}, []) },
  { name: 'get_app', description: 'Details of one app: status, address, framework, repository, branch, port and limits.', input_schema: obj({ app: appRef }, ['app']) },
  { name: 'list_deployments', description: 'An app’s recent deployments, newest first, with a plain-language error for failed ones.', input_schema: obj({ app: appRef }, ['app']) },
  { name: 'get_build_log', description: 'The build log of one deployment (by its # id from list_deployments). Use it to explain why a deploy failed.', input_schema: obj({ deployment_id: { type: 'integer' }, lines }, ['deployment_id']) },
  { name: 'get_runtime_log', description: 'The running app’s recent output (errors, requests). Empty when the app isn’t running.', input_schema: obj({ app: appRef, lines }, ['app']) },
  { name: 'list_variable_names', description: 'Names of an app’s environment variables. Values are never available.', input_schema: obj({ app: appRef }, ['app']) },
  { name: 'list_domains', description: 'An app’s custom domains, their DNS and HTTPS status, the DNS records to create and any problems found.', input_schema: obj({ app: appRef }, ['app']) },
  { name: 'list_databases', description: 'The account’s databases: name, type, status and which apps they are connected to. Connection details are never available.', input_schema: obj({}, []) },
  { name: 'list_backups', description: 'An app’s recent backups (time, kind, size) and how many days backups are kept on this plan.', input_schema: obj({ app: appRef }, ['app']) },
  { name: 'get_plan_and_usage', description: 'The account’s Launchpad plan, what it includes, its billing state, and usage this month (apps, databases, build minutes, bandwidth, assistant requests).', input_schema: obj({}, []) },
] as const;

/** The per-app suggestions, each with the app it is for. */
export const SUGGEST_TOOLS = AI_TOOLS.map((t) => ({
  name: t.name,
  description: `${t.description} Only suggests: the customer sees a card and decides.`,
  input_schema: { ...t.input_schema, properties: { app: appRef, ...t.input_schema.properties }, required: ['app', ...t.input_schema.required] },
}));

/** Suggest setting up a ready-made app or starter from the template gallery (a card the customer applies). */
export const TEMPLATE_TOOL = {
  name: 'deploy_template',
  description: 'Suggest setting up one of the Launchpad templates for this account (listed in the account overview), when it fits what the customer wants to do. Only suggests: the customer sees a card and decides. Uses one of the plan’s apps; don’t suggest a template the overview marks as unavailable.',
  input_schema: obj({ template: { type: 'string', enum: TEMPLATES.map((t) => t.slug) }, reason: { type: 'string' } }, ['template', 'reason']),
};

export const ACCOUNT_TOOLS = [...LOOKUP_TOOLS, ...SUGGEST_TOOLS, TEMPLATE_TOOL];
const LOOKUPS = new Set<string>(LOOKUP_TOOLS.map((t) => t.name));
export const isLookup = (name: string) => LOOKUPS.has(name);

/* ---------------- cleaning ---------------- */

/**
 * Private-network addresses, server addresses and the engine underneath never reach the model. Logs (`secrets`
 * given) also lose every variable value and anything that looks like a credential.
 */
export function sanitize(text: string, secrets?: string[]): string {
  return (secrets ? scrub(text, secrets) : text)
    .replace(/\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/g, '[internal address]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?\b/g, (m) => (/^(127\.0\.0\.1|0\.0\.0\.0)(:|$)/.test(m) ? m : '[server address]'))
    .replace(/\bcoolify\b/gi, 'Launchpad')
    .replace(/\b(?:traefik|caddy)\b/gi, 'the Launchpad router')
    .replace(/\b[a-z0-9]{24}(?=[-.\s/"']|$)/g, (m) => (/\d/.test(m) && /[a-z]/.test(m) ? '[id]' : m)) // engine resource ids
    .replace(/\b[\w-]+\.internal\b/gi, '[internal host]');
}

export function forModel(data: unknown, secrets?: string[], max = 12_000): string {
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 1);
  const clean = sanitize(text, secrets);
  return clean.length > max ? `${clean.slice(0, max)}\n… (cut short)` : clean;
}

/* ---------------- running lookups ---------------- */

export type LookupContext = { auth: ApiAuth; secrets: () => Promise<string[]> };

export function lookupContext(organisationId: number, customerId: number | null): LookupContext {
  let cached: string[] | null = null;
  return {
    auth: { organisationId, customerId, scopes: ['read'], tokenId: 0, name: 'assistant' },
    // Every variable value in the account, so none can leak through a log line
    secrets: async () => {
      if (cached) return cached;
      const payload = await getPayloadClient();
      const { docs } = await payload.find({ collection: 'launchpad-env-vars', where: { organisation: { equals: organisationId } }, limit: 2000, depth: 0, overrideAccess: true, showHiddenFields: true });
      cached = docs.map((e) => { try { return e.valueEncrypted ? decrypt(e.valueEncrypted) : ''; } catch { return ''; } }).filter((v) => v.length >= 4);
      return cached;
    },
  };
}

const clampLines = (n: unknown) => Math.min(300, Math.max(1, Number.isInteger(n) ? Number(n) : 80));
const refOf = (input: Record<string, unknown>) => {
  const ref = typeof input.app === 'string' ? input.app.trim() : '';
  if (!/^[a-z0-9][a-z0-9-]{0,80}$/i.test(ref)) throw new LookupError('Give the app’s ref, e.g. "store-7k2" (see list_apps).');
  return ref;
};

async function appId(auth: ApiAuth, ref: string) {
  const payload = await getPayloadClient();
  const { docs } = await payload.find({ collection: 'launchpad-apps', where: { and: [{ ref: { equals: ref } }, { organisation: { equals: auth.organisationId } }] }, limit: 1, depth: 0, overrideAccess: true, select: { ref: true } });
  if (!docs[0]) throw new LookupError(`No app “${ref}” in this account. Use list_apps to see the refs.`);
  return docs[0].id;
}

/** Runs one lookup for the model. Errors come back as plain text the model can explain; nothing internal. */
export async function runLookup(c: LookupContext, name: string, input: Record<string, unknown>): Promise<{ text: string; isError?: boolean }> {
  const { auth } = c;
  const payload = await getPayloadClient();
  const [ops, { getEntitlements }, { usageThisMonth }] = await Promise.all([opsModule(), import('../entitlements'), import('../metering')]);
  try {
    switch (name) {
      case 'list_apps': return { text: forModel(await ops.listApps(auth)) };
      case 'get_app': return { text: forModel(await ops.getApp(auth, refOf(input))) };
      case 'list_deployments': return { text: forModel(await ops.listDeployments(auth, refOf(input))) };
      case 'get_build_log': {
        const id = Number(input.deployment_id);
        if (!Number.isInteger(id) || id <= 0) throw new LookupError('Give the deployment’s # id from list_deployments.');
        const log = await ops.deploymentLogs(auth, id, 0);
        const text = log.lines.slice(-clampLines(input.lines)).map((l) => `${l.level === 'error' ? 'ERROR ' : l.level === 'warn' ? 'WARN ' : ''}${l.text.slice(0, 400)}`).join('\n');
        return { text: forModel(`Deployment #${id} (${log.status}):\n${text || '(no output yet)'}`, await c.secrets()) };
      }
      case 'get_runtime_log': {
        const out = await ops.runtimeLogs(auth, refOf(input), clampLines(input.lines));
        return { text: forModel(out.map((l) => l.text.slice(0, 400)).join('\n') || '(no output: the app may not be running)', await c.secrets()) };
      }
      case 'list_variable_names': return { text: forModel(await ops.listVariables(auth, refOf(input))) };
      case 'list_domains': return { text: forModel(await ops.listDomains(auth, refOf(input))) };
      case 'list_databases': {
        const [dbs, apps] = await Promise.all([
          payload.find({ collection: 'launchpad-databases', where: { organisation: { equals: auth.organisationId } }, limit: 100, depth: 0, overrideAccess: true, select: { name: true, engine: true, status: true, linkedApps: true } }),
          payload.find({ collection: 'launchpad-apps', where: { organisation: { equals: auth.organisationId } }, limit: 200, depth: 0, overrideAccess: true, select: { ref: true } }),
        ]);
        const refs = new Map(apps.docs.map((a) => [a.id, a.ref]));
        return { text: forModel(dbs.docs.map((d) => ({ name: d.name, type: d.engine, status: d.status, connectedTo: (d.linkedApps ?? []).map((x) => refs.get(idOf(x))).filter(Boolean) }))) };
      }
      case 'list_backups': {
        const id = await appId(auth, refOf(input));
        const [list, ent] = await Promise.all([
          payload.find({ collection: 'launchpad-backups', where: { app: { equals: id } }, sort: '-takenAt', limit: 20, depth: 0, overrideAccess: true, select: { takenAt: true, kind: true, sizeBytes: true, databases: true } }),
          getEntitlements(auth.organisationId),
        ]);
        return { text: forModel({ keptForDays: ent.backupDays, madeEveryHours: ent.backupEveryHours, backups: list.docs.map((b) => ({ takenAt: b.takenAt, kind: b.kind, sizeMb: Math.round(((b.sizeBytes ?? 0) / 1e6) * 10) / 10, databases: b.databases })) }) };
      }
      case 'get_plan_and_usage': {
        const org = auth.organisationId;
        const [ent, usage, apps, dbs] = await Promise.all([
          getEntitlements(org),
          usageThisMonth(payload, org),
          payload.count({ collection: 'launchpad-apps', where: { organisation: { equals: org } }, overrideAccess: true }),
          payload.count({ collection: 'launchpad-databases', where: { organisation: { equals: org } }, overrideAccess: true }),
        ]);
        return {
          text: forModel({
            plan: ent.plan, billing: ent.state, billedEvery: ent.interval,
            includes: { apps: ent.maxApps, databases: ent.maxDatabases, storageGb: ent.storageGb, buildMinutesPerMonth: ent.buildMinutes, bandwidthGbPerMonth: ent.bandwidthGb, customDomains: ent.customDomains, backupsKeptDays: ent.backupDays, assistantRequestsPerMonth: ent.aiRequestsPerMonth },
            usedThisMonth: { apps: apps.totalDocs, databases: dbs.totalDocs, buildMinutes: usage.buildMinutes, bandwidthGb: usage.bandwidthGb, assistantRequests: usage.aiRequests },
            plansPage: '/panel/launchpad/plans',
          }),
        };
      }
      default: return { text: `There is no lookup called ${name}.`, isError: true };
    }
  } catch (err) {
    if (err instanceof LookupError || err instanceof ops.ApiError) return { text: err.message, isError: true };
    if (err instanceof ProviderError) return { text: err.userMessage, isError: true };
    console.error('[launchpad] assistant lookup failed', name, err);
    return { text: 'That information isn’t available right now.', isError: true };
  }
}

/** A suggestion from the model → a proposal card for one of this account's apps, or null if it doesn't hold up. */
export async function toAccountProposal(auth: ApiAuth, name: string, input: Record<string, unknown>): Promise<Proposal | null> {
  if (name === TEMPLATE_TOOL.name) {
    const t = findTemplate(typeof input.template === 'string' ? input.template : '');
    if (!t) return null;
    return { id: Math.random().toString(36).slice(2, 10), tool: 'deploy_template', input: { template: t.slug }, summary: `Set up ${t.name} (a new app, ready in a few minutes)`, destructive: false, status: 'proposed' };
  }
  let ref: string;
  try { ref = refOf(input); await appId(auth, ref); } catch { return null; }
  const { app: _drop, ...rest } = input;
  void _drop;
  const p = toProposal(name, rest);
  return p ? { ...p, app: ref, summary: `${ref}: ${p.summary}` } : null;
}
