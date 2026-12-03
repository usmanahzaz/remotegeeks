/**
 * AI tools customers can connect to Launchpad. Add a tool here (no new page needed).
 * Placeholders: {{TOKEN}} (the customer's token), {{MCP_URL}}, {{API_URL}}.
 * Methods are the officially supported ones: remote MCP over HTTPS (sign-in or a bearer token), the
 * Launchpad CLI, and plain git push (auto-deploy), which works with any tool that commits to GitHub.
 */

export type ToolStep = { text: string; code?: string; lang?: 'bash' | 'json' };
/** noToken: the tool connects with "Sign in with RemoteGeeks" (OAuth), so the token step is skipped. */
export type AiTool = { id: string; name: string; tagline: string; method: string; steps: ToolStep[]; note?: string; noToken?: boolean };

export const AI_TOOL_REGISTRY: AiTool[] = [
  {
    id: 'claude',
    name: 'Claude',
    tagline: 'Use Launchpad from Claude on the web, desktop and mobile.',
    method: 'Connector',
    noToken: true,
    steps: [
      { text: 'In Claude, open Settings → Connectors and choose Add custom connector.' },
      { text: 'Name it “Launchpad” and paste this address as the remote MCP server URL:', code: '{{MCP_URL}}' },
      { text: 'Choose Add, then Connect. Sign in to RemoteGeeks if asked, check what Claude may do, and choose Allow.' },
      { text: 'In any chat, ask things like “list my Launchpad apps”, “deploy my store app” or “why did my last deploy fail?”. Claude asks you before it stops or rolls back an app.' },
      { text: 'No GitHub needed: ask Claude to build something and “put it online with Launchpad”. It sends the files and gives you the address. Works for small static sites, Node apps and Python apps.' },
    ],
    note: 'No token needed: Claude signs in with your RemoteGeeks account. On Claude Team and Enterprise plans an owner may need to add the connector first. Disconnect it any time under Connected apps below.',
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    tagline: 'Deploy, read logs and set variables from your terminal.',
    method: 'MCP server',
    steps: [
      { text: 'Run this once in your terminal to add Launchpad to Claude Code:', code: 'claude mcp add --transport http launchpad {{MCP_URL}} --header "Authorization: Bearer {{TOKEN}}"', lang: 'bash' },
      { text: 'Then ask Claude Code things like “deploy this app to Launchpad” or “why did my last Launchpad deploy fail?”.' },
      { text: 'Prefer signing in to a token? Add it without the header, then type /mcp in Claude Code and choose Authenticate:', code: 'claude mcp add --transport http launchpad {{MCP_URL}}', lang: 'bash' },
    ],
  },
  {
    id: 'cursor',
    name: 'Cursor',
    tagline: 'Use Launchpad tools from Cursor’s agent.',
    method: 'MCP server',
    steps: [
      { text: 'Open Cursor Settings → MCP → Add new global MCP server, and paste this into mcp.json:', code: '{\n  "mcpServers": {\n    "launchpad": {\n      "url": "{{MCP_URL}}",\n      "headers": { "Authorization": "Bearer {{TOKEN}}" }\n    }\n  }\n}', lang: 'json' },
      { text: 'Restart Cursor, then ask the agent to deploy or check your Launchpad apps.' },
    ],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    tagline: 'Let ChatGPT push code; Launchpad deploys it.',
    method: 'GitHub + CLI',
    steps: [
      { text: 'Connect your repository in New deployment → Deploy from GitHub, with auto-deploy on.' },
      { text: 'When ChatGPT (or Codex) commits to that branch on GitHub, Launchpad deploys it automatically.' },
      { text: 'To deploy or read logs from a terminal ChatGPT is helping you in, use the Launchpad CLI (or the REST API below):', code: 'npx @remotegeeks/launchpad login --token {{TOKEN}}\nnpx @remotegeeks/launchpad deploy --app <your-app>', lang: 'bash' },
    ],
    note: 'The CLI is being published to npm; until then, use the REST API. Direct ChatGPT connector support depends on the sign-in ChatGPT accepts for custom connectors; we’ll add it here once confirmed.',
  },
  {
    id: 'any',
    name: 'Any other tool',
    tagline: 'REST API with your token.',
    method: 'REST API',
    steps: [
      { text: 'Send the token as a bearer header. For example, to list your apps:', code: 'curl -H "Authorization: Bearer {{TOKEN}}" {{API_URL}}/apps', lang: 'bash' },
      { text: 'Deploy an app and follow it:', code: 'curl -X POST -H "Authorization: Bearer {{TOKEN}}" {{API_URL}}/apps/<your-app>/deploy\ncurl -H "Authorization: Bearer {{TOKEN}}" {{API_URL}}/deployments/<id>', lang: 'bash' },
      { text: 'All endpoints are listed at {{API_URL}} (no token needed).' },
    ],
  },
];

export const fillTemplate = (s: string, vars: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? `{{${k}}}`);
