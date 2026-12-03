# Listing RemoteGeeks Launchpad in Claude's directory

Everything to paste into the developer portal at <https://claude.ai/directory/manage> (needs a paid Claude plan; on
Team/Enterprise an Owner submits). Two separate submissions: **Submit new → MCP connector** (claude.ai and Claude
Desktop users find it under Connectors) and, optionally, **Submit new → Plugin** (Claude Code users; must be a GitHub
repo, see "Plugin" below). New listings appear as **Community** after Anthropic's automatic checks; Anthropic may later
review it as **Verified** and then asks for a test account by email (never put passwords in the portal).

## Before submitting (blockers)

- **Privacy policy and terms are still marked draft** and contain placeholders in `content/legal.ts`:
  `[Company legal name]`, `[Registered address]`, `[Country / state whose law applies]`, and `[N]` retention periods.
  Fill them in (with legal advice) and set `draft: false`, then release. The directory requires a real privacy policy.
- Release the current staging work to live (tool labels + the "Use Claude with Launchpad" guide).
- Publish the plugin repo (only for the plugin submission).

## MCP connector

| Field | Value |
| --- | --- |
| Server URL | `https://portal.remotegeeks.com/api/launchpad/mcp` |
| Transport | Streamable HTTP |
| Authentication | OAuth 2.1 with dynamic client registration and PKCE (S256). Callback `https://claude.ai/api/mcp/auth_callback` is accepted (any https callback is). Discovery: `401` + `WWW-Authenticate: Bearer resource_metadata=…`, protected-resource metadata `resource` equals the server URL exactly. |
| Name (≤100) | RemoteGeeks Launchpad |
| One-liner (≤200) | Deploy and manage your web apps on RemoteGeeks Launchpad: put a project online, follow the build, fix failed deploys, set variables and connect domains. |
| Categories (1–5) | Developer tools; Deployment / hosting (pick the closest the portal offers) |
| Documentation URL | https://remotegeeks.com/docs/use-claude-with-launchpad |
| Privacy policy URL | https://remotegeeks.com/legal/privacy |
| Support contact | support@remotegeeks.com |
| Icon | `integrations/claude/.claude-plugin/icon.png` (512 × 512 PNG; a sharper version from the vector logo would be better) |
| Suggested slug | `remotegeeks-launchpad` |

### Description (≤2,000)

RemoteGeeks Launchpad hosts websites and web apps. Connect it to Claude and manage them by asking in plain words.

Claude can put a project online straight from its files (a static site, a Node app or a Python app) or deploy the latest
commit of an app connected to GitHub, then follow the build until it is live and give you the address. When a deploy
fails, Claude reads the build and runtime logs, explains the cause and fixes it with you. It can set environment
variables (stored encrypted; values are never shown back), connect your own domain with HTTPS and tell you exactly which
DNS records to add, restart an app, and roll back to an earlier version.

You choose what Claude may do when you connect: see your apps and logs; deploy, restart, stop and roll back; change
variables and settings; add and remove domains. Claude asks you before anything that takes a site offline or replaces
what is live. Everything it does appears in each app's Activity log, and you can disconnect it at any time from your
RemoteGeeks dashboard.

A RemoteGeeks account with a Launchpad plan is needed to deploy.

### Example prompts (at least 3)

1. Deploy this folder to Launchpad and give me the link.
2. My last deploy of store-7k2 failed. Find out why and fix it.
3. Add my Stripe secret key to the shop app and redeploy.
4. Connect shop.example.com to my store app and tell me which DNS records to add.
5. The site broke after the last deploy. Roll back to the previous version.

### Tools (synced from the server; every tool has a title and a read-only / destructive label)

| Tool | Kind |
| --- | --- |
| list_projects, get_app, get_deployment_status, list_deployments, get_logs, list_env_vars, list_domains | read-only |
| deploy, deploy_files, set_env_var, add_domain, restart_app | changes things, not destructive |
| rollback, stop_app | destructive; only act after the user confirms (`confirm: true`) |

### Data handling (for the portal's questions)

- Data accessed: the user's Launchpad projects, apps, deployments, build and runtime logs, environment variable
  **names**, and domains. Files sent with `deploy_files` are stored to build the app (kept for the last 3 versions).
- Variable values can be written but are never returned. No access to Claude conversation history or memory.
- Each connection is tied to one RemoteGeeks account, limited to the permissions the user ticked, with 1-hour access
  tokens and rotating refresh tokens (60 days). Users disconnect under Launchpad → From your AI tool → Connected apps.
- The server only calls RemoteGeeks' own systems (first-party). Hosted on Railway; reachable on port 443 from
  Anthropic's address range.

## Plugin (Claude Code)

The plugin lives in `integrations/claude` and passes `claude plugin validate --strict` with no directory warnings.
It must be published as its own public GitHub repo (planned name `Remote-Geeks/remotegeeks-claude-plugin`); then
submit that repo under **Submit new → Plugin**. Until it is listed, anyone can install it with:

```bash
claude plugin marketplace add Remote-Geeks/remotegeeks-claude-plugin
claude plugin install remotegeeks-launchpad@remotegeeks
```

The icon is read from the repo the first time the plugin is saved in the portal and can't be changed afterwards, so
replace `.claude-plugin/icon.png` with the final artwork before that first save if you want a sharper one.
