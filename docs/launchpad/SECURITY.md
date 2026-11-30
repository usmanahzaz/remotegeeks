# Launchpad security (Milestone 7)

This is the security checklist from the build brief (§9), with where each item is handled. A separate
read-only review of all Launchpad code was done in M7; its findings and fixes are listed at the end.

## Checklist

| Item | How it's handled | Where |
| --- | --- | --- |
| **Tenant isolation** | Our database is the source of truth. Every page, server action, route, REST call, MCP tool and AI action loads the app/deployment/domain/database **filtered by the caller's organisations** (`ownApp`, `ownInstallation`, `ownDb`, `ownDomainRec`, `customerOrgs`). Ids from the browser are always re-checked against the app (e.g. rollback target, cancel). | `lib/launchpad/load.ts`, `actions.ts`, `route-auth.ts`, `api/ops.ts` |
| **Payload API** | Launchpad collections are readable only for the caller's organisations; customers can't write through the API. `valueEncrypted`, `connectionEncrypted` and `tokenHash` have `read: () => false`. Launchpad settings are staff-only except the public infrastructure badges. | `cms/collections/Launchpad.ts`, `cms/globals/LaunchpadSettings.ts` |
| **Resource limits** | CPU and memory limits from the plan are set on every app in the engine; build minutes are metered and enforced; app/database counts are checked before creating. | `entitlements.ts`, `metering.ts`, `provider/coolify.ts` |
| **Secrets** | Variable values and database connection strings are encrypted at rest (AES-256-GCM, key from `ENCRYPTION_KEY`). Values are write-only in REST/MCP/CLI (names only), revealed in the portal only to owners and developers, and every reveal is audited. Values are scrubbed from anything sent to the AI, and Coolify's hidden log lines are dropped. They're never logged; audit entries record field names only. | `lib/crypto.ts`, `ai/context.ts`, `api/ops.ts` |
| **Authorisation by role** | Owner/developer can change apps; billing role can manage plans; read-only can view. Checked in every action (`ctx()`/`ctxFor()`). API tokens only work while their creator is still an **owner or developer** of the account. | `actions.ts`, `tokens.ts` |
| **API tokens** | `rglp_` + 40 random characters, shown once, stored as SHA-256, scoped (`read`, `deploy`, `configure`, `domains`), optional expiry, revocable, max 20 per account. Destructive REST/MCP operations need `confirm: true`. | `tokens.ts`, `api/` |
| **Rate limits** | Per token: 120 API/MCP requests a minute (one MCP message per request; batches are refused). Failed token attempts per IP. Portal edits, log polling (60/min), live build-log streams (120 opens/min and at most 4 open at once per customer). The client IP is taken from Railway's `X-Real-IP` / rightmost `X-Forwarded-For`. | `lib/rate-limit.ts` |
| **AI safety** | The assistant can only *propose*; nothing runs until the customer clicks Apply. Stop, rollback, deleting a variable, changing commands and setting a variable to a value the AI wrote all need a second confirmation. Secret values are never sent to the model; the customer types secrets themselves. | `ai/tools.ts`, `ai-actions.ts` |
| **Abuse prevention** | Verified email required before the first deployment. Repository manifests (`package.json`, `Dockerfile`, `Procfile`) and commands are checked against built-in patterns (crypto miners, mining pools, phishing kits) and the admin's own blocklist when an app is created and when its commands change. Blocks are audited. Staff can suspend any app. | `abuse.ts`, Launchpad settings → Abuse prevention |
| **Input validation** | App names, variable names (and 32 KB values), ports, branch names, root directory, Dockerfile path, publish directory and health-check path are checked against strict patterns on create and on change, so nothing unusual reaches the build server's configuration. Hostnames are normalised; RemoteGeeks domains are reserved. | `actions.ts`, `manage.ts`, `domains.ts` |
| **Domains** | A domain is attached in the engine only after both the TXT ownership record and the routing record check out. An unverified claim by another account stops blocking the real owner after 72 hours. The HTTPS probe only contacts names that resolve to public addresses. | `domains.ts`, `dns-check.ts`, `provider/coolify.ts` |
| **CSRF** | Server actions use Next.js's origin check; the session cookie is SameSite=Lax. Cookie-authenticated route handlers are read-only GETs. REST and MCP accept bearer tokens only (no cookies). | |
| **Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options`, CSP `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`, HSTS in production. | `next.config.mjs` |
| **No secrets in the browser** | Client components don't import server modules or secret environment variables (checked by search). | |
| **Audit log** | App changes (via portal, AI, API token or staff), token create/revoke, variable reveals, domain changes, suspensions, abuse blocks and settings changes are recorded. Customers see their app's history in the Activity tab. | `cms/audit.ts` |
| **Webhooks** | The Coolify webhook needs a 16+ character secret compared in constant time; it only triggers a status re-check. | `coolify/webhook/route.ts` |

## Known gaps (accepted for now)

- **Disk limits.** Coolify doesn't limit a container's disk use. Watch server disk on the admin dashboard; a per-app quota needs a different storage setup.
- **In-memory rate limits** assume a single Railway replica. With more replicas, move them to Postgres or Redis.
- **Shared build server.** Customer builds run on the same Coolify server. Coolify's own escaping of build settings is relied on, so our validation is kept strict. Keep Coolify updated to its latest patch release.
- **Webhook secret in a URL** (Coolify's webhook setting has no header option); see COOLIFY.md.
- **Abuse checks are pattern-based** and won't catch everything. They are a first line; staff suspension is the backstop.
- **AI scrubbing** can't catch secret values shorter than 4 characters or re-encoded copies.

## M7 review findings and what was done

| Finding | Severity | Fix |
| --- | --- | --- |
| API tokens kept working after the creator left the account | High | `verifyToken` now requires the creator to be a current owner or developer |
| Unverified domain claims could block the real owner | Medium | Claims by another account without proof are released after 72 hours |
| One MCP request could carry 100 tool calls | Medium | JSON-RPC batches are refused |
| Dockerfile path, publish directory, branch and health check weren't fully validated on create | Medium | Same strict patterns on create and change |
| Log streams / log polling could fan out to the build server | Medium | Max 4 open streams per customer; 60 log polls a minute |
| Launchpad settings were publicly readable | Low | Staff-only except the public badges |
| Rate-limit IP could be spoofed with `X-Forwarded-For` | Low | Uses `X-Real-IP` / rightmost entry |
| AI command and variable proposals needed one click | Low | Now need a second confirmation |
| HTTPS probe could reach internal addresses | Low | Only probes public addresses |
| Coolify webhook secret in the query string | Low | Documented; Coolify can't send headers |
