import type { LaunchpadApp } from '@/cms/payload-types';
import { getPayload } from 'payload';
import config from '@payload-config';
import { audit } from '@/cms/audit';
import { ProviderError } from '../provider';
import { setAppRunning, startDeployment, type Actor } from '../service';
import { setEnv, updateSettings, ENV_KEY } from '../manage';

/**
 * Actions the assistant may PROPOSE. Nothing runs until the customer clicks Apply; destructive ones
 * need a second confirmation. Each maps to a permission-checked Launchpad function (never shell or
 * raw infrastructure access), and every applied action is written to the audit log.
 */

export type Proposal = {
  id: string;
  /** deploy_template: account assistant only, sets up a ready-made app (no existing app involved) */
  tool: ToolName | 'deploy_template';
  input: Record<string, unknown>;
  summary: string;
  destructive: boolean;
  /** set_env_var without a value: the customer types it when applying (the AI never sees secrets). */
  needsValue?: boolean;
  status: 'proposed' | 'applied' | 'dismissed' | 'failed';
  /** Suggested in answer to a spoken question: always needs the card's second confirmation step. */
  spoken?: boolean;
  /** Account assistant only: the ref of the app the change is for (the per-app assistant knows its app). */
  app?: string;
  result?: string;
  /** After applying: where to see the result (e.g. the new app's page) */
  link?: string;
  at?: string;
};

export type ToolName = 'set_port' | 'set_health_check_path' | 'set_build_commands' | 'set_env_var' | 'delete_env_var' | 'redeploy' | 'restart' | 'rollback' | 'stop_app';

const str = { type: 'string' };
const nstr = { type: ['string', 'null'] };

/** Tool definitions for the Claude API (strict JSON schemas). */
export const AI_TOOLS = [
  { name: 'set_port', description: 'Propose changing the port the app listens on (Launchpad also sets PORT to this). Takes effect on the next deploy.', input_schema: { type: 'object', properties: { port: { type: 'integer' }, reason: str }, required: ['port', 'reason'], additionalProperties: false } },
  { name: 'set_health_check_path', description: 'Propose changing the HTTP path used for health checks, e.g. /health.', input_schema: { type: 'object', properties: { path: str, reason: str }, required: ['path', 'reason'], additionalProperties: false } },
  { name: 'set_build_commands', description: 'Propose changing install, build or start commands. Use null to leave a command unchanged.', input_schema: { type: 'object', properties: { install_command: nstr, build_command: nstr, start_command: nstr, reason: str }, required: ['install_command', 'build_command', 'start_command', 'reason'], additionalProperties: false } },
  { name: 'set_env_var', description: 'Propose adding or changing an environment variable. Only give a value for non-secret configuration (e.g. NODE_ENV=production). For secrets (keys, passwords, tokens, connection strings) set value to null: the customer types it themselves.', input_schema: { type: 'object', properties: { key: str, value: nstr, reason: str }, required: ['key', 'value', 'reason'], additionalProperties: false } },
  { name: 'delete_env_var', description: 'Propose deleting an environment variable.', input_schema: { type: 'object', properties: { key: str, reason: str }, required: ['key', 'reason'], additionalProperties: false } },
  { name: 'redeploy', description: 'Propose deploying the latest commit again (applies changed settings and variables).', input_schema: { type: 'object', properties: { reason: str }, required: ['reason'], additionalProperties: false } },
  { name: 'restart', description: 'Propose restarting the running app without rebuilding.', input_schema: { type: 'object', properties: { reason: str }, required: ['reason'], additionalProperties: false } },
  { name: 'rollback', description: 'Propose rolling back to an earlier deployment that went live (use its # id from the context).', input_schema: { type: 'object', properties: { deployment_id: { type: 'integer' }, reason: str }, required: ['deployment_id', 'reason'], additionalProperties: false } },
  { name: 'stop_app', description: 'Propose stopping the app (visitors get an error until it is started again).', input_schema: { type: 'object', properties: { reason: str }, required: ['reason'], additionalProperties: false } },
] as const;

// Also confirmed twice: changing commands (they run with the app's secrets) and variables whose value
// the model wrote, so a prompt-injected log line can't get a one-click change through.
const DESTRUCTIVE: ToolName[] = ['rollback', 'stop_app', 'delete_env_var', 'set_build_commands'];
const newId = () => Math.random().toString(36).slice(2, 10);

/** Validates model (or offline) input and turns it into a proposal, or null if it doesn't make sense. */
export function toProposal(tool: string, input: Record<string, unknown>): Proposal | null {
  const t = tool as ToolName;
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const base = { id: newId(), tool: t, destructive: DESTRUCTIVE.includes(t), status: 'proposed' as const };
  switch (t) {
    case 'set_port': {
      const port = Number(input.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
      return { ...base, input: { port }, summary: `Set the port to ${port}` };
    }
    case 'set_health_check_path': {
      const path = s(input.path);
      if (!/^\/[\w./?=&%-]*$/.test(path)) return null;
      return { ...base, input: { path }, summary: `Use ${path} for health checks` };
    }
    case 'set_build_commands': {
      const parts = (['install_command', 'build_command', 'start_command'] as const).filter((k) => typeof input[k] === 'string');
      if (!parts.length) return null;
      const clean = Object.fromEntries(parts.map((k) => [k, s(input[k]).slice(0, 500)]));
      return { ...base, input: clean, summary: parts.map((k) => `${k.replace('_command', '')} command → ${clean[k] || '(automatic)'}`).join(', ') };
    }
    case 'set_env_var': {
      const key = s(input.key).toUpperCase();
      if (!ENV_KEY.test(key) || key === 'PORT') return null;
      const value = typeof input.value === 'string' ? input.value : null;
      return { ...base, destructive: value !== null, input: { key, value }, needsValue: value === null, summary: value === null ? `Add ${key} (you enter the value)` : `Set ${key} = ${value}` };
    }
    case 'delete_env_var': {
      const key = s(input.key);
      if (!ENV_KEY.test(key)) return null;
      return { ...base, input: { key }, summary: `Delete the variable ${key}` };
    }
    case 'redeploy': return { ...base, input: {}, summary: 'Redeploy the latest commit' };
    case 'restart': return { ...base, input: {}, summary: 'Restart the app' };
    case 'stop_app': return { ...base, input: {}, summary: 'Stop the app' };
    case 'rollback': {
      const id = Number(input.deployment_id);
      if (!Number.isInteger(id)) return null;
      return { ...base, input: { deployment_id: id }, summary: `Roll back to deployment #${id}` };
    }
    default: return null;
  }
}

/** Runs an approved proposal. `value` is what the customer typed for a secret variable. */
export async function applyProposal(app: LaunchpadApp, p: Proposal, actor: Actor, value?: string): Promise<string> {
  const payload = await getPayload({ config });
  const ai: Actor = { customerId: actor.customerId, via: 'ai' };
  let result = '';
  switch (p.tool) {
    case 'set_port': await updateSettings(app, { port: Number(p.input.port) }, ai); result = 'Port updated. Redeploy to apply.'; break;
    case 'set_health_check_path': await updateSettings(app, { healthCheckPath: String(p.input.path) }, ai); result = 'Health check updated. Redeploy to apply.'; break;
    case 'set_build_commands': await updateSettings(app, {
      ...(typeof p.input.install_command === 'string' && { installCommand: p.input.install_command }),
      ...(typeof p.input.build_command === 'string' && { buildCommand: p.input.build_command }),
      ...(typeof p.input.start_command === 'string' && { startCommand: p.input.start_command }),
    }, ai); result = 'Commands updated. Redeploy to apply.'; break;
    case 'set_env_var': {
      const v = typeof p.input.value === 'string' ? p.input.value : value;
      if (v === undefined || v === null) throw new ProviderError(`Enter a value for ${p.input.key}.`);
      await setEnv(app, [{ key: String(p.input.key), value: v }], [], ai);
      result = `${p.input.key} saved. Redeploy to apply.`;
      break;
    }
    case 'delete_env_var': await setEnv(app, [], [String(p.input.key)], ai); result = `${p.input.key} deleted. Redeploy to apply.`; break;
    case 'redeploy': {
      // Same as the Redeploy button: deploy the branch's latest commit
      let commit = null;
      const instId = app.source?.installation ? (typeof app.source.installation === 'object' ? app.source.installation.id : app.source.installation) : null;
      if (instId && app.source?.repo) {
        const inst = await payload.findByID({ collection: 'launchpad-github-installations', id: instId, depth: 0, overrideAccess: true }).catch(() => null);
        const { getGithub } = await import('../github');
        if (inst) commit = await getGithub().latestCommit(inst.installationId, app.source.repo, app.source.branch ?? 'main').catch(() => null);
      }
      await startDeployment(app.id, ai, { commit });
      result = 'Deployment started.';
      break;
    }
    case 'restart': await setAppRunning(app.id, 'restart', ai); result = 'Restarted.'; break;
    case 'stop_app': await setAppRunning(app.id, 'stop', ai); result = 'App stopped.'; break;
    case 'rollback': {
      const dep = await payload.findByID({ collection: 'launchpad-deployments', id: Number(p.input.deployment_id), depth: 0, overrideAccess: true }).catch(() => null);
      const depApp = dep ? (typeof dep.app === 'object' ? dep.app.id : dep.app) : null;
      if (!dep || depApp !== app.id || !['live', 'superseded'].includes(dep.status)) throw new ProviderError('That deployment can’t be rolled back to.');
      await startDeployment(app.id, ai, { rollbackOf: dep });
      result = 'Rollback started.';
      break;
    }
  }
  await audit(payload, { action: 'launchpad.ai_action_applied', actorType: 'customer', actorId: actor.customerId ? String(actor.customerId) : undefined, entity: 'launchpad-apps', entityId: String(app.id), meta: { app: app.ref, tool: p.tool, summary: p.summary } });
  return result;
}
