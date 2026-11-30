# Launchpad: Plan (Milestone 0)

Status: **approved and built (Milestones 1–7).** This was the original plan; see README.md for the current docs.
Source brief: `LAUNCHPAD_CLAUDE_CODE_PROMPT.md` (Desktop).

---

## 1. What already exists

### Stack
| Area | What we have |
| --- | --- |
| App | One Next.js 15.4 app (React 19.2) serving the website, the portal and `/admin` |
| Backend | Payload 3.94 (auth, data, access control, admin UI) on Postgres, with additive migrations (`migrations/`, `push: false`) |
| Hosting | Railway: `staging` branch → staging, `main` → live. Single `app` replica. Service settings now live in Railway (no `railway.json`) |
| Portal host | `middleware.ts` maps `portal.remotegeeks.com/*` to `/panel/*`, so portal URLs stay short (`portal.remotegeeks.com/domains`) |
| Background work | In-process worker started from `instrumentation-node.ts` (`lib/orders/worker.ts`), ticking every minute: order engine, renewals, supplier sync, email DNS follow-ups. `WORKER=off` turns it off |
| Rate limits | `lib/rate-limit.ts`, in memory with named buckets. Fine while there's one replica |
| Secrets | `lib/crypto.ts`, AES-256-GCM `encrypt` / `decrypt` / `mask`, already used for ResellerClub and Cloudflare tokens |
| Audit | `audit-log` collection plus `auditHooks()` on every sensitive collection |
| Theme | Light only (no dark mode anywhere) |

### Accounts and teams
- **Two separate logins**: `customers` (portal; email verification, lockout after failed tries, 7-day sessions) and `users` (staff; roles owner, admin, support, billing).
- The account belongs to an **organisation** (`organisations` has `stripeCustomerId`). **Memberships** give a customer one of four roles in an organisation: owner, developer, billing, read-only.
- The portal's **Account Settings** page has Profile, Password, Organisation and Cloudflare. There's **no team-members page and no notification preferences yet.** The brief assumes both exist; see question 4.

### Portal
- `components/panel/Shell.tsx`: sidebar with Overview; then Products (Domains, Premium Email, Google Workspace, Services); then Account (Billing & Payments, Support, Account Settings). Also a "New" menu.
- Each product follows the same pattern: list page → `new` (checkout) → `[domain]` (manage). Every list has skeleton loaders, empty states and progress steps.
- The Overview page has "needs attention" items, tiles and renewals.

### Billing (Stripe)
- One Stripe customer per organisation. Payment goes through Stripe Checkout; saved cards are charged off-session for renewals.
- **Services are Stripe subscriptions** (`services.stripeSubscriptionId`): email and Workspace charge per seat, monthly or yearly.
- The `plans` collection (product `web` | `cloud`) already **syncs to Stripe Products and Prices** (`stripeProductId`, monthly and yearly price IDs) and has an unused `usageBased` flag.
- Webhooks (`app/(frontend)/api/stripe/webhook/route.ts`) check signatures and use `stripe-events` so each event is handled once. Events handled: checkout completed and async payment succeeded; subscription created, updated, deleted, paused and resumed; invoice created, finalized, paid, payment failed, updated, voided and uncollectible.
- `services.status` already covers `pending_payment → provisioning → active → past_due → suspended → cancelled | failed`. **Launchpad will use the same lifecycle.**
- Payment fees and supplier costs are recorded per order item, and admin profit reports exist (`lib/admin/stats.ts`).

### Domains and DNS
- `domains` collection: domains registered through us. Nameservers default to ns1/ns2.remotegeeks.com, and DNS is managed through ResellerClub DNS or a connected Cloudflare account (`lib/email/setup.ts` `backendFor`).
- DNS checks use DNS-over-HTTPS (`lib/email/resolve.ts`), because Railway blocks UDP DNS. Launchpad's domain checks will reuse this.
- Email setup already has a "we add the records for you" path. Launchpad custom domains can use it for one-click CNAME/A records on domains whose DNS we host.

### "Cloud Hosting" today
- **It's a public marketing page only.** `/cloud-hosting` (content in `content/cloud-hosting.ts`) shows a deploy canvas mock-up ("Deploy anything. Scale everything.") and plan cards from `plans` where product is `cloud`.
- **The portal has no Cloud Hosting service: nothing to buy, provision or manage.** The brief describes it as existing, but in practice Launchpad *is* that product; see question 1.

### Patterns Launchpad will copy
- **Supplier adapters behind interfaces with a mock implementation:** `getRegistrar()` / `getEmailProvider()` / `getWorkspaceProvider()`, plus `ALLOW_MOCK_SUPPLIER`. `DeploymentProvider` follows the same pattern.
- **Order engine:** each item is locked while it's processed, checked before buying, retried with backoff, and staff are alerted when something fails. Launchpad provisioning will run the same way, as a worker task, never inside a web request.
- **Pricing model** (`cms/pricing.ts`): when staff edit a price it switches to manual and the sync stops overwriting it. Launchpad plans will use the same model.

---

## 2. Third-party APIs checked (no invented endpoints)

### Coolify (`/api/v1`, Bearer token)
I checked the official OpenAPI file. The latest release is **v4.7.10 (2026-11-28)**. I read the file on the `v4.x` branch, so before Milestone 3 I'll re-check it against the exact version we install and pin that version.

| Need | Coolify endpoint | Notes |
| --- | --- | --- |
| Projects | `GET/POST /projects`, `GET/PATCH/DELETE /projects/{uuid}`, environments | One Coolify project per Launchpad project |
| Create app from private repo | `POST /applications/private-github-app` | Required: `project_uuid`, `server_uuid`, `github_app_uuid`, `git_repository`, `git_branch`, `build_pack`. Also accepts `domains`, `build_command`, `start_command`, `install_command`, `base_directory`, `ports_exposes`, `health_check_*`, `limits_memory`, `limits_cpus`, `is_auto_deploy_enabled`, `is_preview_deployments_enabled`, `dockerfile_location`, `instant_deploy` |
| Other sources | `/applications/public`, `/dockerfile`, `/dockerimage`, `/private-deploy-key` | Public repos and Docker images |
| Update / delete | `PATCH/DELETE /applications/{uuid}` | Same fields, used for limits and domains |
| Deploy / redeploy | `POST /deploy?uuid=&force=&pr=` | |
| Deployment list / status / cancel | `GET /deployments/applications/{uuid}`, `GET /deployments/{uuid}`, `POST /deployments/{uuid}/cancel` | |
| Rollback | `GET /applications/{uuid}/rollback-images`, `POST /applications/{uuid}/rollback` | |
| Start / stop / restart | `POST /applications/{uuid}/start|stop|restart` | |
| Env vars | `GET/POST/PATCH /applications/{uuid}/envs`, `PATCH .../envs/bulk`, `DELETE .../envs/{env_uuid}` | |
| Runtime logs | `GET /applications/{uuid}/logs?lines=` | Snapshot only, no streaming → we poll and stream to the browser ourselves (SSE) |
| Preview deployments | `GET/POST /applications/{uuid}/previews`, previews logs | Plan-dependent |
| Databases | `POST /databases/postgresql|mysql|redis` (plus others), `GET/PATCH/DELETE /databases/{uuid}`, start, stop, restart, backups | Connection details come back in the database object |
| Servers | `GET/POST /servers`, `GET/PATCH/DELETE /servers/{uuid}`, `/validate`, `/resources`, `/domains`; `POST /security/keys` (SSH keys) | Add a server by IP plus SSH key, so it works on any cloud |
| GitHub source | `GET/POST /github-apps`, `/github-apps/{id}/repositories`, `.../branches` | We register **our** GitHub App in Coolify, so both use one App |
| Status events | `GET/PATCH /notifications/webhook` (instance-wide) plus polling | I'll confirm webhooks exist in the pinned version; polling is always the fallback |

**What Coolify doesn't provide (design decisions):**
1. **No metrics API** (CPU, RAM, network, disk per app). Coolify's Sentinel collects metrics, but they aren't in the public API. Proposal: the mock provider has metrics now. For real servers, decide in the server phase between (a) reading Sentinel's endpoint once we confirm it's stable, or (b) a small read-only metrics exporter on each app server (cAdvisor or Docker stats) that our backend reads. Until then the Metrics tab shows "Metrics coming soon" on real servers.
2. **No disk limit per app.** Coolify exposes `limits_memory` and `limits_cpus` only. Disk is enforced per server and by storage size, and shown as usage, not as a hard per-app cap.
3. **Logs don't stream.** We poll every 1–2 seconds and push new lines to the browser over SSE.
4. **Bandwidth isn't measured by Coolify.** The plan is to measure it at the proxy (Traefik access logs or metrics) in the server phase. Until then it's recorded as 0 on real servers.

### GitHub App
- **Authentication:** the App signs a JWT and exchanges it for short-lived installation tokens.
- **Webhooks:** `installation` and `installation_repositories` (track connected accounts and repos); `push` (auto-deploy); `pull_request` (preview deployments).
- **Reading repo files** for framework detection goes through the Contents API, using installation tokens.
- **Permissions:** Contents read, Metadata read, Pull requests read, Webhooks.
- The same App is registered in Coolify (`POST /github-apps`) so Coolify can clone private repos.

### Claude API (AI assistant, prompt deploys)
- Anthropic TypeScript SDK (`@anthropic-ai/sdk`) on the server only, key in `ANTHROPIC_API_KEY`.
- **Model `claude-opus-5-5`** ($4 input / $20 output per million tokens).
  - Use the Messages API with our own tool loop, because every action must stop for the customer's **Apply** click.
  - Each tool maps to one `DeploymentProvider` method and is permission-checked. Tools are `strict: true` so their inputs always match the schema.
- **Effort** starts at `medium`, tuned later per type of request.
- **Streaming** responses, with tool inputs streamed as they're written; each tool input is validated before use.
- **Prompt caching** on the fixed system prompt and tool list, so repeat questions cost much less.
- **Fallback:** server-side fallback set to `"default"`, so if the model declines a request it automatically retries on a fallback model.
- **Never sent to the model:** secret values. Env var *names* only, and logs are scrubbed for anything that looks like a secret before sending.

---

## 3. Proposed design

### 3.1 Where things live
```
app/(frontend)/launchpad/page.tsx                 public page
app/(panel)/panel/(app)/launchpad/                portal (portal.remotegeeks.com/launchpad)
  page.tsx                                        projects + apps overview, usage summary
  new/                                            New deployment: GitHub | AI tool | Prompt
  ai-tools/                                       Connect your AI tool (tokens, setup per tool)
  usage/                                          usage vs plan
  [project]/                                      project: apps, databases
  [project]/[app]/[[...tab]]/                     app panel tabs (overview, deployments, logs, metrics,
                                                  variables, domains, networking, settings, usage)
app/(frontend)/api/launchpad/
  v1/...                                          public REST API (token auth, versioned)
  mcp/route.ts                                    remote MCP server (HTTPS, token auth)
  github/webhook/route.ts                         GitHub App webhooks
  coolify/webhook/route.ts                        Coolify notifications (if available)
  stream/[kind]/[id]/route.ts                     SSE: build logs, runtime logs, status
lib/launchpad/
  provider/{types,index,mock,coolify}.ts          DeploymentProvider + the two implementations
  github/{app,detect}.ts                          App auth, repo listing, framework detection
  entitlements.ts                                 the one place that answers "what's allowed?"
  metering.ts, billing-sync.ts                    usage + Stripe → app state
  domains.ts                                      default subdomain, verification, DNS checks
  ai/{assistant,tools,redact}.ts                  Claude tool loop, tool → provider mapping, secret scrubbing
  tokens.ts                                       API tokens (hashed), scopes, expiry
  worker.ts                                       tasks added to the existing worker tick
cms/collections/launchpad/*.ts                    new collections (below)
components/launchpad/*                            Launchpad-only components
packages/launchpad-cli/                           `launchpad` CLI (stub in Milestone 6)
```

### 3.2 Data (new collections, additive migrations only)
| Collection | Key fields |
| --- | --- |
| `launchpad-projects` | organisation, name, slug, coolifyProjectUuid |
| `launchpad-apps` | project, name, slug, shortId, status (building, deploying, live, failed, stopped, suspended), source (github repo/branch, docker image), detected settings + which were detected vs assumed, build/start/install commands, port, root directory, Dockerfile path, health check, auto-deploy, previews, limits (cpu, memoryMb), server, coolifyAppUuid, defaultHost |
| `launchpad-deployments` | app, kind (production, preview), commit SHA, message and author, PR number, status, timestamps, duration, coolifyDeploymentUuid, friendly error, triggered by (user, push, AI, API) |
| `launchpad-env-vars` | app, key, **value encrypted** (`lib/crypto`), isBuildTime, isSecret, updated by; Coolify env UUID |
| `launchpad-databases` | project, engine (postgres, mysql, redis), status, coolifyDbUuid, **connection details encrypted**, injected-into apps |
| `launchpad-app-domains` | app, hostname (**unique across the platform**), link to `domains` when it's one of ours, verification TXT token, verified at, DNS status, SSL status (pending, active, error), disabled reason |
| `launchpad-servers` | name, provider label (`google_cloud`, `aws`…), IP, role (build, apps), coolifyServerUuid, accepts new apps, capacity snapshot |
| `launchpad-github-installations` | organisation, installation ID, account login, repositories selection |
| `launchpad-api-tokens` | organisation, created by, name, **SHA-256 hash** only (shown once), prefix, scopes, expires at, last used, revoked at |
| `launchpad-usage` | app, period, RAM/CPU hours, bandwidth GB, build minutes, AI requests; reported to Stripe at |
| `launchpad-ai-threads` / `launchpad-ai-messages` | per-app chat history, proposed actions and their outcome (applied, dismissed) |
| `launchpad-settings` (global) | infrastructure providers shown on the public page, default app server, RAM alert threshold (75%), grace period days, data retention days, AI limits per plan |

**Changes to existing collections:**
- `plans.product` gets `launchpad`, plus an **entitlements** group: max apps, RAM per app, vCPU per app, bandwidth, custom domains, databases, preview deploys, AI requests per month, sleep when idle, overage allowed. This reuses the plan → Stripe Products and Prices sync that's already built.
- `services.product` gets `launchpad`: **one Launchpad service row per organisation**, holding the plan subscription. That gives it the same pending, active, past-due, suspended and cancelled states as Email and Workspace, and it shows on Services, Billing, Overview and in the admin.
- Audit events for every deployment, domain, billing and AI action go to the existing `audit-log`, and customers see their own entries.

### 3.3 Key flows
- **Ordering:** a customer picks a plan → Stripe Checkout (existing) → `services` row → webhook → activated. The free or trial plan (if we keep one) skips Checkout. Usage overage uses **Stripe Billing Meters** (meter events sent from `metering.ts`) as metered prices on the same subscription.
- **Deploying:** every infrastructure action runs as a worker task through `DeploymentProvider`, with the same lock, retry and check-before-create pattern as the order engine. The UI gets live status over SSE.
- **Billing sync:** follows the brief's rules (upgrade now, downgrade at period end, grace period → suspend → keep data → delete only after warnings). It's documented in `docs/launchpad/BILLING_SYNC.md` in Milestone 4.
- **Default address:** `<app>-<shortId>.<LAUNCHPAD_APP_DOMAIN>`. This needs a wildcard DNS record pointing at the app server, set up in the server phase.

### 3.4 Public page (`/launchpad`)
- Built from the existing website components (`SectionHead`, `Reveal`, `CtaBanner`, FAQ section, hosting styles), content-driven like `/cloud-hosting`.
- Pricing comes from `plans` where product is `launchpad`, so nothing is hard-coded.
- **The infrastructure section reads from `launchpad-settings`:**
  - Currently Google Cloud only.
  - Logos load from `/public/brand/infra/` when a file is present; otherwise a text badge "Runs on Google Cloud".
  - The footer trademark line appears only for enabled providers.
  - No partner, certified or endorsed wording, and no SOC 2 or ISO claims of our own.
- Framework logos appear only where their licences allow; otherwise names in plain type.

---

## 4. Risks and conflicts

1. **Customer apps must not live under `remotegeeks.com`.**
   - If apps get `*.launchpad.remotegeeks.com` addresses, any customer's app becomes "same-site" with `portal.remotegeeks.com`. Our session cookie (`rg-token`, SameSite=Lax) would then be sent on requests started from their app, so the CSRF protection that SameSite gives us stops working.
   - Their app could also set cookies for `.remotegeeks.com` ("cookie tossing").
   - Railway, Vercel and Render use separate domains for exactly this reason (`up.railway.app`, `vercel.app`, `onrender.com`).
   - **Decided (2026-11-30):** customer apps use `remotegeeks.online` (`<app>-<id>.remotegeeks.online`). In the server phase it needs a wildcard DNS record to the app server, and should be added to the Public Suffix List.
2. **Cloud Hosting overlap.** `/cloud-hosting` already markets the same product, with `plans` of product `cloud`. Two pages selling one thing would confuse customers. See question 1.
3. **One invoice for everything.** Stripe makes one invoice per subscription. Launchpad charges will appear on the **same billing page, same Stripe customer, same card**, but as their own invoice unless we bundle subscriptions. I'd keep them separate, which is how Email and Workspace work today. See question 5.
4. **In-memory rate limits and worker.** Both assume one `app` replica on Railway. That's fine for now; if we scale out, rate limits move to Postgres or Redis and the worker gets a single-runner lock.
5. **Railway request time limits for SSE.** SSE connections are capped by Railway's request limit, so the client reconnects automatically (resuming from the last log offset).
6. **AI spend.** Every assistant message costs real money. Limits per plan come from Entitlements, and the admin sees AI cost per customer alongside the existing profit reports.
7. **Abuse.** Free tiers attract crypto miners and phishing.
   - Email verification is required before the first deploy (already built for customers).
   - A card is required even on a trial (recommended).
   - Admins can suspend.
   - Plus a basic repo and image blocklist.
8. **Brief assumptions that don't hold** (team-members page, notification preferences, an existing Cloud Hosting service). I'll build only the small pieces Launchpad needs, inside the existing Account Settings, unless you'd rather do them separately.

---

## 5. Questions for you

1. **Cloud Hosting vs Launchpad:** should Launchpad *replace* Cloud Hosting? My suggestion: `/cloud-hosting` redirects to `/launchpad`, the header menu says "Launchpad", and the `cloud` plans are retired. Or do you want both kept?
2. **App domain:** can we buy a separate domain for customer app addresses (e.g. `remotegeeks.app`)? I'd only build against the env var `LAUNCHPAD_APP_DOMAIN` now; you buy the domain in the server phase.
3. **Free plan:** keep a free plan (with sleeping apps), a time-limited trial, or paid plans only? Should a card be required for the trial?
4. **Team members and notification preferences** don't exist yet. Shall I add a simple Team section (invite, role, remove, using the existing memberships) and notification switches to Account Settings as part of Launchpad Milestone 2?
5. **Invoices:** is a separate Launchpad invoice on the same billing page and card OK, or must everything be on one invoice?
6. **GitHub App:** you'll need to create it under your GitHub account or organisation (name e.g. "RemoteGeeks Launchpad") when we reach Milestone 2b. I'll give exact settings; you paste the App ID, private key and webhook secret into Railway. I never see them. OK?
7. **Metrics on real servers:** OK to finish metrics in the server phase (Coolify's API has no metrics), with the mock provider showing them until then?
8. **AI model and cost:** `claude-opus-5-5` for the assistant. Should AI requests be included per plan (e.g. Starter 100/month, Pro 500/month) with a hard stop, or billed as overage?

---

## 6. Milestones (from the brief, with how each will be checked)

| # | Milestone | Done when |
| --- | --- | --- |
| 0 | This plan | You approve it |
| 1 | Public `/launchpad` page | Live on staging, every section, infrastructure section config-driven, phone and desktop checked |
| 2 | Portal on the mock provider | "Launchpad" in the portal sidebar, same login; every screen in brief §4 works end to end with the mock provider (deploy, logs streaming, rollback, variables, domains flow, databases, AI panel with Apply) |
| 3 | `CoolifyProvider` | Every method implemented against the pinned Coolify version; tests pass on the mock; the real-Coolify suite is skipped unless `COOLIFY_API_URL` is set |
| 4 | Stripe billing + sync | Plans, entitlements, Billing Meters, webhooks and every sync flow tested in Stripe test mode (test clocks); `BILLING_SYNC.md` written |
| 5 | Domains / DNS / SSL | Default address, custom domain with TXT verification, real DNS checks (DoH), SSL status via provider, one-click records for domains on our DNS |
| 6 | AI integrations | API tokens, REST API v1, MCP server, CLI stub, Connect-your-AI-tool page with per-tool setup |
| 7 | Hardening | Security checklist (brief §9) verified, docs written, `.env.example` complete |

After each milestone I stop with a summary, how to test it, and known limits, then wait for your OK.

### New environment variables (documented in `.env.example` as they're introduced)
`DEPLOYMENT_PROVIDER` (mock | coolify), `COOLIFY_API_URL`, `COOLIFY_API_TOKEN`, `LAUNCHPAD_APP_DOMAIN`, `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `LAUNCHPAD_COOLIFY_WEBHOOK_SECRET`, `INFRA_PROVIDERS` (default; the admin setting wins).

### Out of scope now (server phase)
Installing Coolify, Docker, the proxy and firewalls; provisioning scripts; buying or setting DNS records; metrics exporter and bandwidth measurement on servers.
