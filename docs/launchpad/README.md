# Launchpad docs

Launchpad is RemoteGeeks' app hosting product: connect a GitHub repository and it builds and runs the
app, with an AI assistant, custom domains, databases and an API for AI tools.

| Doc | What's in it |
| --- | --- |
| [PLAN.md](PLAN.md) | The original plan (Milestone 0): data model, architecture, milestones |
| [COOLIFY.md](COOLIFY.md) | The deployment engine: Coolify setup, environment variables, API mapping, limits |
| [BILLING_SYNC.md](BILLING_SYNC.md) | Plans, trial, metering and overage, grace → suspend → resume, retention |
| [DOMAINS.md](DOMAINS.md) | Default addresses, custom domains, DNS checks, SSL, server wildcard DNS |
| [API.md](API.md) | API tokens, REST API v1, MCP server, `@remotegeeks/launchpad` CLI |
| [SERVER_SETUP.md](SERVER_SETUP.md) | Step-by-step: Google Cloud servers, DNS, Coolify, GitHub App, go-live |
| [SECURITY.md](SECURITY.md) | Security checklist, abuse prevention, known gaps, review findings |

## Where things live
- Engine switch: `DEPLOYMENT_PROVIDER=mock|coolify` (mock simulates builds; nothing is hosted).
- Code: `lib/launchpad/` (provider, service, billing, domains, AI, API), portal pages under
  `app/(panel)/panel/(app)/launchpad/`, components in `components/launchpad/`.
- Admin: Launchpad section on the dashboard and **Launchpad settings** (portal visibility, trial, grace
  and retention, abuse blocklist, server for new apps, public page providers).
- Tests: `npm run test:launchpad`.

## Going live checklist
1. Install Coolify (pinned v4.7.10) on a server, set the `LAUNCHPAD_COOLIFY_*` variables (COOLIFY.md).
2. Wildcard DNS `*.remotegeeks.online` → the server, and `LAUNCHPAD_APP_SERVER_IP` (DOMAINS.md).
3. Create the GitHub App and set its variables.
4. Stripe: run the plan sync so prices and meters exist (BILLING_SYNC.md).
5. Optional: `ANTHROPIC_API_KEY` for the AI assistant; publish the CLI on npm (API.md).
6. Switch `DEPLOYMENT_PROVIDER=coolify`; Launchpad then appears in the live portal (setting “Automatic”).
