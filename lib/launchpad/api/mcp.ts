import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as ops from './ops';
import { ApiError, run, type ApiAuth } from './ops';

/**
 * Launchpad as an MCP server, for Claude Code, Cursor and other MCP clients (remote, Streamable HTTP,
 * bearer token). One server per request, bound to the caller's token, so every tool runs with that
 * token's organisation and scopes. Destructive tools (rollback, stop) only act when called with
 * confirm: true, after the model has asked the user.
 */

type Out = { content: { type: 'text'; text: string }[]; isError?: boolean };
const ok = (data: unknown): Out => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });
const fail = (msg: string): Out => ({ content: [{ type: 'text', text: msg }], isError: true });

async function call(fn: () => Promise<unknown>): Promise<Out> {
  try { return ok(await run(fn)); } catch (err) { return fail(err instanceof ApiError ? err.message : 'Something went wrong. Try again in a moment.'); }
}

const needsConfirm = (what: string): Out => ok(`${what} This needs the user's go-ahead: ask them to confirm, then call this tool again with confirm: true.`);

export function launchpadMcpServer(auth: ApiAuth) {
  const server = new McpServer({ name: 'remotegeeks-launchpad', version: '1.0.0' }, {
    instructions: 'Launchpad (by RemoteGeeks) hosts the user’s web apps. Apps are referred to by their ref (e.g. "store-7k2", from list_projects). To put something online without a GitHub repository (for example a site you just wrote for the user), use deploy_files. After deploy or deploy_files, poll get_deployment_status until it is live or failed; on failure read get_logs and explain the cause in plain words. Never ask the user to paste secrets into the chat unless they choose to; set_env_var stores values encrypted. Variables are listed by name only.',
  });
  const app = z.string().min(1).describe('The app’s ref, e.g. "store-7k2" (see list_projects)');

  server.registerTool('list_projects', { title: 'List projects and apps', description: 'Lists the user’s Launchpad projects and the apps in each, with status and live URL.', annotations: { readOnlyHint: true, openWorldHint: false } },
    () => call(() => ops.listApps(auth)));

  server.registerTool('get_app', { title: 'Get an app', description: 'Details of one app: status, URL, framework, repository, branch, port and limits.', inputSchema: { app }, annotations: { readOnlyHint: true, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.getApp(auth, ref)));

  server.registerTool('deploy', { title: 'Deploy an app', description: 'Deploys the latest commit of the app’s branch. Returns the deployment id; poll get_deployment_status.', inputSchema: { app }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.deploy(auth, ref)));

  server.registerTool('deploy_files', {
    title: 'Deploy files',
    description: 'Deploys a project straight from its files, with no GitHub repository: a static site (index.html at the top), a Node app (package.json) or a Python app (requirements.txt). Give `name` to create a new app, or `app` to publish a new version of an app that was created this way. Send every file the app needs, as text; leave out node_modules, build output and .env files (set secrets with set_env_var). Up to 200 files and 1 MB in total. Creating an app uses one of the apps in the user’s plan, so ask before creating a second one. Returns the app’s address and a deployment id to poll.',
    inputSchema: {
      name: z.string().min(2).max(60).optional().describe('Name for a new app, e.g. "portfolio-site"'),
      app: app.optional().describe('Ref of an existing app deployed from files, to publish a new version'),
      files: z.array(z.object({
        path: z.string().min(1).max(240).describe('Relative path, e.g. "index.html" or "src/server.js"'),
        content: z.string().describe('The file’s content'),
        encoding: z.enum(['utf8', 'base64']).optional().describe('"base64" for small binary files such as images; default utf8'),
      })).min(1).max(200),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, ({ name, app: ref, files }) => {
    if (!name && !ref) return Promise.resolve(fail('Give `name` for a new app, or `app` to update an existing one.'));
    return call(() => ops.deployFiles(auth, { name, app: ref, files }));
  });

  server.registerTool('get_deployment_status', { title: 'Deployment status', description: 'Status of a deployment (queued, building, deploying, live, failed, cancelled), with a plain-language error if it failed.', inputSchema: { deployment_id: z.number().int().positive() }, annotations: { readOnlyHint: true, openWorldHint: false } },
    ({ deployment_id }) => call(() => ops.getDeployment(auth, deployment_id)));

  server.registerTool('list_deployments', { title: 'Recent deployments', description: 'The app’s recent deployments, newest first.', inputSchema: { app }, annotations: { readOnlyHint: true, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.listDeployments(auth, ref)));

  server.registerTool('get_logs', {
    title: 'Get logs',
    description: 'Build logs of a deployment (give deployment_id), or the running app’s recent logs (give app).',
    inputSchema: { app: app.optional(), deployment_id: z.number().int().positive().optional(), lines: z.number().int().min(1).max(500).optional() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ app: ref, deployment_id, lines }) => {
    if (deployment_id) return call(async () => (await ops.deploymentLogs(auth, deployment_id, 0)).lines.slice(-(lines ?? 200)).map((l) => `${l.level === 'error' ? 'ERROR ' : ''}${l.text}`).join('\n') || '(no output yet)');
    if (ref) return call(async () => (await ops.runtimeLogs(auth, ref, lines ?? 100)).map((l) => l.text).join('\n') || '(no output: the app may not be running)');
    return Promise.resolve(fail('Give either deployment_id (build logs) or app (runtime logs).'));
  });

  server.registerTool('list_env_vars', { title: 'List variable names', description: 'Names of the app’s environment variables (values are never returned).', inputSchema: { app }, annotations: { readOnlyHint: true, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.listVariables(auth, ref)));

  server.registerTool('set_env_var', { title: 'Set a variable', description: 'Adds or changes an environment variable (stored encrypted). Takes effect on the next deploy.', inputSchema: { app, key: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/), value: z.string().max(32_000) }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
    ({ app: ref, key, value }) => call(() => ops.setVariable(auth, ref, key, value)));

  server.registerTool('add_domain', { title: 'Add a custom domain', description: 'Adds a custom domain to the app and returns the DNS records to create. Launchpad connects it with HTTPS once the records are visible.', inputSchema: { app, hostname: z.string().min(3).max(253) }, annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false } },
    ({ app: ref, hostname }) => call(() => ops.addDomain(auth, ref, hostname)));

  server.registerTool('list_domains', { title: 'List domains', description: 'The app’s custom domains, their DNS/HTTPS status and any problems.', inputSchema: { app }, annotations: { readOnlyHint: true, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.listDomains(auth, ref)));

  server.registerTool('restart_app', { title: 'Restart an app', description: 'Restarts the running app without rebuilding.', inputSchema: { app }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
    ({ app: ref }) => call(() => ops.setRunning(auth, ref, 'restart')));

  server.registerTool('rollback', {
    title: 'Roll back',
    description: 'Rolls the app back to an earlier deployment that went live (default: the previous one). Replaces what is live now, so the user must confirm first.',
    inputSchema: { app, deployment_id: z.number().int().positive().optional(), confirm: z.boolean().optional().describe('Set to true only after the user has confirmed') },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, ({ app: ref, deployment_id, confirm }) => (confirm === true
    ? call(() => ops.rollback(auth, ref, deployment_id))
    : Promise.resolve(needsConfirm(`Rolling back ${ref}${deployment_id ? ` to deployment #${deployment_id}` : ' to the previous version'} replaces what is live now.`))));

  server.registerTool('stop_app', {
    title: 'Stop an app',
    description: 'Stops the app (visitors get an error until it is started again). The user must confirm first.',
    inputSchema: { app, confirm: z.boolean().optional().describe('Set to true only after the user has confirmed') },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, ({ app: ref, confirm }) => (confirm === true ? call(() => ops.setRunning(auth, ref, 'stop')) : Promise.resolve(needsConfirm(`Stopping ${ref} takes it offline.`))));

  return server;
}
