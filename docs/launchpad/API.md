# Launchpad API, MCP server and CLI (Milestone 6)

All three use the same **personal API tokens** (Launchpad → AI tools): `rglp_…`, shown once, stored as a
SHA-256 hash, with permissions (`read`, `deploy`, `configure`, `domains`), optional expiry, revocable.
Every call checks the token, a rate limit (120 requests/minute per token; repeated bad tokens are slowed
down per IP), the permission, and that the app belongs to the token's account. Everything that changes
an app is recorded in its **Activity** tab ("via an API token"). Variable values are write-only.

The shared logic is `lib/launchpad/api/ops.ts`.

## REST API v1

Base: `https://portal.remotegeeks.com/api/launchpad/v1` · `Authorization: Bearer rglp_…` · JSON.
`GET /api/launchpad/v1` (no token) lists every endpoint. Responses are `{ "data": … }` or
`{ "error": { "code", "message" } }` with a matching status (400, 401, 403, 404, 405, 409, 413, 429, 500).

| Endpoint | Permission |
| --- | --- |
| `GET /apps` (grouped by project) · `GET /apps/{app}` | read |
| `GET /apps/{app}/deployments` · `GET /deployments/{id}` · `GET /deployments/{id}/logs?since=n` | read |
| `GET /apps/{app}/logs?lines=100` (runtime) · `GET /apps/{app}/env` (names only) · `GET /apps/{app}/domains` | read |
| `POST /apps/{app}/deploy` · `POST /apps/{app}/start` · `POST /apps/{app}/restart` | deploy |
| `POST /apps/{app}/rollback {"confirm":true,"deploymentId"?}` · `POST /apps/{app}/stop {"confirm":true}` | deploy (409 without `confirm`) |
| `PUT /apps/{app}/env/{KEY} {"value":"…"}` · `DELETE /apps/{app}/env/{KEY}` | configure |
| `POST /apps/{app}/domains {"hostname":"…"}` (returns the DNS records) · `DELETE /apps/{app}/domains/{host}` | domains |

Build logs are polled: call `/deployments/{id}/logs?since=<next>` until `done` is true.

## MCP server

`https://portal.remotegeeks.com/api/launchpad/mcp`: remote MCP over **Streamable HTTP** (stateless,
JSON responses), built on the official `@modelcontextprotocol/sdk` (v1.32.2), bearer-token auth.

Tools: `list_projects`, `get_app`, `deploy`, `get_deployment_status`, `list_deployments`, `get_logs`,
`list_env_vars`, `set_env_var`, `add_domain`, `list_domains`, `restart_app`, `rollback`†, `stop_app`†.
† Marked `destructiveHint`; they only act when called with `confirm: true`. Without it they return a
message telling the model to ask the user first.

Setup (also on the AI tools page, with the token filled in):
- Claude Code: `claude mcp add --transport http launchpad https://portal.remotegeeks.com/api/launchpad/mcp --header "Authorization: Bearer rglp_…"`
- Cursor: `mcp.json` → `{"mcpServers":{"launchpad":{"url":"…/api/launchpad/mcp","headers":{"Authorization":"Bearer rglp_…"}}}}`
- New tools are added in `lib/launchpad/ai-tools-registry.ts` (no new page needed).

## CLI: `@remotegeeks/launchpad`

`packages/launchpad-cli` (Node 18+, no dependencies): `login`, `logout`, `apps`, `link`, `deploy`
(follows the build), `status`, `logs [--build]`, `env list|set|unset`. Token in
`~/.config/launchpad/config.json` (mode 600) or `LAUNCHPAD_TOKEN`. **Not published yet**: it needs a
`@remotegeeks` organisation on npm; then `cd packages/launchpad-cli && npm publish --access public`
(remove `"private": true` first).

## Tested
- REST: missing/invalid token, listing, names-only variables, write, `confirm` gate, other accounts' apps (404).
- MCP: `initialize`, `tools/list` (13 tools, destructive flagged), confirm gate, logs, 401 without a token.
- CLI: `apps`, `env set`/`list`, `deploy` following a build to Live; argument parsing unit test.
