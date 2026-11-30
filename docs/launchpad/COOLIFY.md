# Launchpad on Coolify (Milestone 3)

`lib/launchpad/provider/coolify.ts` implements every `DeploymentProvider` method against Coolify's official
REST API (`/api/v1`, Bearer token). It's written for **Coolify v4.7.10** (released 2026-11-28); the endpoint
list it is tested against is in `tests/launchpad/fixtures/coolify-4.7.10-endpoints.json`, taken from
[the official spec](https://raw.githubusercontent.com/coollabsio/coolify/v4.7.10/openapi.json).
**Install that version (or re-run the contract tests against the new spec before upgrading).**

Customers never see Coolify: all calls are made by our server, the token is never sent to browsers or
logged, and Coolify errors are turned into plain-language messages.

## Switching it on (server phase)

| Variable | What |
| --- | --- |
| `DEPLOYMENT_PROVIDER` | `coolify` (default `mock`) |
| `COOLIFY_API_URL` | The Coolify control server, e.g. `https://coolify.remotegeeks.com` (never on remotegeeks.online) (without `/api/v1`) |
| `COOLIFY_API_TOKEN` | API token from Coolify → Keys & Tokens → API tokens (permission: read + write + deploy) |
| `COOLIFY_SERVER_UUID` | Default app server. Launchpad settings → "Server for new apps" overrides it |
| `COOLIFY_GITHUB_KEY_UUID` | The GitHub App's private key as stored in Coolify. A Coolify GitHub source is created per customer installation (`POST /github-apps`), reusing it. (`COOLIFY_GITHUB_APP_UUID` still works for a single fixed source.) |
| `COOLIFY_ENVIRONMENT` | Coolify environment name inside each project (default `production`) |
| `LAUNCHPAD_COOLIFY_WEBHOOK_SECRET` | 16+ random characters; Coolify → Notifications → Webhook URL `https://portal.remotegeeks.com/api/launchpad/coolify/webhook?secret=…` |
| `LAUNCHPAD_APP_DOMAIN` | `remotegeeks.online` (wildcard `*.remotegeeks.online` → app server) |
| `LAUNCHPAD_APP_SERVER_IP` | App server IP, shown to customers for root-domain A records |

Checklist:
1. Install Coolify v4.7.10 on the control/build server; add the app server by IP + SSH key.
2. Create the API token, register the GitHub App, and set the variables above (staging first).
3. Add the wildcard DNS record for `remotegeeks.online`, and set Coolify's wildcard domain to it.
4. Run `COOLIFY_API_URL=… COOLIFY_API_TOKEN=… COOLIFY_LIVE_WRITE=1 COOLIFY_SERVER_UUID=… npm run test:launchpad`
   against staging's Coolify (creates and deletes throwaway resources only).
5. Switch `DEPLOYMENT_PROVIDER=coolify` on staging and deploy a real repository end to end.

## Method → endpoint

| Provider method | Coolify endpoint |
| --- | --- |
| createProject / deleteProject | `POST /projects`, `DELETE /projects/{uuid}` |
| createApplication | `GET/POST /github-apps` (source for the customer's installation) → `POST /applications/private-github-app` (repo as `owner/name`, Coolify auto-deploy off: pushes come through Launchpad), or `POST /applications/dockerimage` |
| updateApplication, setResourceLimits | `PATCH /applications/{uuid}` (`limits_memory: "512m"`, `limits_cpus: "0.5"`, ports, commands, health check) |
| deleteApplication | `DELETE /applications/{uuid}?delete_configurations&delete_volumes&docker_cleanup&delete_connected_networks` |
| deploy / redeploy | `POST /deploy?uuid=…&force=…` → `deployments[0].deployment_uuid` |
| rollback | `GET /deployments/{uuid}` (its `commit`) → `POST /applications/{uuid}/rollback {commit}` |
| cancelDeployment | `POST /deployments/{uuid}/cancel` |
| getDeploymentStatus / getBuildLogs | `GET /deployments/{uuid}` (`status`, `logs` = JSON list of `{output, type, timestamp, hidden}`) |
| getDeployments | `GET /deployments/applications/{uuid}` |
| start / stop / restart | `POST /applications/{uuid}/start|stop|restart` |
| getRuntimeLogs | `GET /applications/{uuid}/logs?lines=…&show_timestamps=true` |
| setEnvironmentVariables | `PATCH /applications/{uuid}/envs/bulk {data:[{key,value,…}]}` |
| deleteEnvironmentVariables | `GET /applications/{uuid}/envs` → `DELETE /applications/{uuid}/envs/{env_uuid}` |
| getEnvironmentVariables | `GET /applications/{uuid}/envs` (names only are returned to Launchpad) |
| addDomain / removeDomain | `GET /applications/{uuid}` (`fqdn`) → `PATCH /applications/{uuid} {domains}` (existing domains kept) |
| createDatabase | `POST /databases/postgresql|mysql|redis` (private, `instant_deploy`) → 201 `{uuid, internal_db_url}` |
| getDatabaseConnectionInfo / deleteDatabase | `GET /databases/{uuid}` (`internal_db_url`, passwords), `DELETE /databases/{uuid}` |
| listServers / getServerCapacity | `GET /servers`, `GET /servers/{uuid}/resources` |

Status mapping: `queued`→queued, `in_progress`→building, `finished`→live, `failed`→failed,
`cancelled-by-user` and `skipped`→cancelled. Reads are retried on 429/5xx/network errors (with backoff);
deploys, rollbacks and other actions are never retried automatically, so nothing can start twice.

## Gaps in Coolify's API, and what we do instead

| Gap | What Launchpad does |
| --- | --- |
| **No per-app metrics** (CPU/RAM/network/disk). Sentinel collects them but has no public API. | `getMetrics` returns `null`; the Metrics tab says metrics aren't available yet. Server phase: decide between Sentinel (once it has a stable API) or a small read-only exporter (cAdvisor) we query. |
| **No server CPU/RAM/disk.** | `getServerCapacity` reports app counts; load shows "—" in admin and the 75% RAM alert stays silent until the exporter above exists. |
| **No per-app disk limit.** | CPU and memory limits are enforced on every create/update; disk is watched per server. |
| **No "deploy this commit".** | Deploys build the branch head (what customers expect from Redeploy). Rollback uses an earlier image by commit. Rollback needs the **full** commit SHA, which the real GitHub client stores (the demo repos use short ones). |
| **No build-time flag for variables** in v4.7.10's write API. | All variables are available at build and run time; the "Also available while building" checkbox is kept for later versions. |
| **No certificate status.** | We check that the domain answers over HTTPS with a valid certificate; "pending" until it does. |
| **Database create response isn't documented** in the spec (the code returns 201 `{uuid, internal_db_url}`). | We read `uuid` and fail clearly if it's missing. |
| **Webhook secret in the URL.** Coolify's webhook setting is a URL only, so the secret is a query parameter and may appear in proxy logs. It only triggers a status re-check (no data, no changes); rotate it if it leaks. The route also accepts an `X-Launchpad-Secret` header. |
| **Webhook payload format** isn't specified. | Any authenticated webhook call triggers an immediate status sync; the every-minute sync is the fallback. |
| **Bandwidth isn't measured.** | Measured at the proxy in the server phase (Traefik metrics/access logs). |

## Tests

`npm run test:launchpad`:
- `detect.test.ts`: framework detection on the demo repositories.
- `mock-provider.test.ts`: simulated deploys, failures and fixes, rollbacks, metrics, databases.
- `coolify-contract.test.ts`: a fake Coolify checks that **every request is an endpoint in the pinned spec**, with the right method, auth, path and body; status mapping, log parsing, retries, error messages and that tokens and secret values never leak.
- `coolify-live.test.ts`: against a real Coolify; skipped unless `COOLIFY_API_URL` and `COOLIFY_API_TOKEN` are set (writes only with `COOLIFY_LIVE_WRITE=1`).
