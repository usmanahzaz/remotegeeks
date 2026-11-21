# RemoteGeeks Panel — Plan

**Scope (decided 2026-11-21):** a customer panel + a staff area, Stripe billing, real provisioning on
cPanel/WHM servers and on the Cloud Hosting platform, planned as the full platform.

It is built inside the existing Next.js + Payload app, so the website, CMS, panel and staff tools share one
codebase, one database and one design system.

---

## 1. Who uses what

| Area | URL | Who | Built with |
| --- | --- | --- | --- |
| Website | `/` | Everyone | Existing site |
| **Customer panel** | `/panel` | Customers and their team members | New custom UI in the site's design |
| **Staff area** | `/admin` | Your team (roles: owner, admin, support, billing) | Payload admin, extended with custom views |
| Content | `/admin → Pages` | Marketing staff | Existing CMS |

Why staff use the Payload admin: it already gives search, filters, editing, access control and audit-friendly
hooks for every collection. We add custom dashboards (revenue, failed provisions, open tickets) instead of
rebuilding CRUD screens.

---

## 2. Customer panel — features

**Account**
- Sign up, email verification, login, password reset, optional two-factor (TOTP authenticator app)
- Profile, billing address and tax ID, notification preferences
- **Teams:** invite members with roles (owner, developer, billing, read-only); one customer account = one organisation

**Dashboard**
- Overview of every service with status, upcoming renewals, unpaid invoices, open tickets, recent deploys

**Ordering & billing (Stripe)**
- Browse plans → checkout (Stripe Checkout) → service is provisioned automatically
- Upgrade/downgrade with proration, cancel at period end, monthly/yearly billing
- Invoices and receipts, saved cards and payment methods (Stripe Billing Portal)
- Usage-based billing for Cloud (base plan + metered vCPU/RAM/bandwidth)

**Web Hosting services (cPanel/WHM)**
- Service page: domain, plan, disk/bandwidth usage, server, nameservers
- **One-click "Open cPanel"** (single sign-on, no password needed), plus webmail and WordPress admin shortcuts
- Change primary domain, reset cPanel password, view usage
- Request a migration (creates a ticket with a structured form)
- Backups list and restore requests

**Cloud Hosting**
- Projects → services (apps, workers, databases), matching the architecture view on the website
- Connect GitHub (GitHub App), pick repo/branch, auto-detected runtime, build and start commands
- Deploy, redeploy, roll back; live build logs; runtime logs
- Environment variables (stored encrypted), custom domains with automatic SSL
- Managed PostgreSQL/MySQL: create, connection details, backups
- Scale instances / resources; metrics charts (CPU, RAM, requests)

**Domains & DNS**
- Domain list, DNS records editor for domains pointed to RemoteGeeks, SSL status
- (Registration and transfers need a registrar API — see open questions)

**Support**
- Tickets with threaded messages and attachments, linked to a service; email notifications both ways
- Knowledge-base search (from the Documentation content) before opening a ticket

**Security & activity**
- Active sessions, login history, API tokens (for automation), activity log of every change

---

## 3. Staff area — features

- **Customers:** search, view everything a customer sees, notes, credit balance, suspend/unsuspend
- **"Log in as customer"** (impersonation) for support — always recorded in the audit log
- **Services:** manual provision/suspend/terminate/retry, move a cPanel account between servers
- **Servers:** WHM servers with capacity, health and which plans they accept; cloud regions/nodes
- **Products & plans:** one place for every plan (price IDs, limits, WHM package, cloud resources).
  **The website pricing sections read from this too**, so prices are never typed twice.
- **Billing:** invoices, refunds and credits (via Stripe), failed payments queue, dunning status
- **Tickets:** queues, assignment, canned replies, internal notes, SLA timers
- **Jobs:** provisioning queue with failures and retry buttons
- **Reports:** MRR, new/churned customers, revenue by product, server utilisation
- **Audit log:** who did what, when, from where
- Staff roles: owner (everything), admin, support (no billing changes), billing (no infra actions), content (CMS only)

---

## 4. Architecture

```
Browser ── Next.js (site, /panel, /admin, API routes)
              │
              ├── Payload (auth, data, access control, admin, jobs queue)
              │      └── PostgreSQL
              │
              ├── Provisioning layer ── WHM API (per server)
              │                     └── Cloud platform API (adapter)
              ├── Stripe (Checkout, Billing, webhooks)
              ├── GitHub App (repo access, push webhooks)
              └── Email (transactional: Resend or SMTP)
```

**Key decisions**
- **PostgreSQL** replaces SQLite before any customer data exists (needed for concurrency and backups).
- **Provider adapters:** all infrastructure calls go through one interface per product
  (`createAccount`, `suspend`, `unsuspend`, `terminate`, `changePlan`, `getUsage`, `ssoUrl` …).
  WHM is the first web adapter; the cloud adapter targets your platform. Tests use a mock adapter.
- **Jobs queue (Payload Jobs):** every provisioning action runs as a background job with retries and a
  visible status, never inside a web request. Stripe webhooks only enqueue jobs.
- **Source of truth:** Stripe owns money (subscriptions, invoices); the panel database owns services,
  and the infrastructure owns what is actually running. A nightly sync job reports drift between them.
- **Secrets:** WHM API tokens, env vars and database passwords are encrypted at rest (AES-256-GCM, key from
  env), never sent to the browser after creation.
- **Hosting:** a long-running Node server (VPS or container), not serverless: jobs, log streaming and
  webhooks need it.

---

## 5. Data model (Payload collections)

| Collection | Purpose |
| --- | --- |
| `users` | Staff accounts (existing), plus `role` |
| `customers` | Customer logins (separate auth collection) |
| `organisations` | The billing entity; Stripe customer ID, tax info, credit |
| `memberships` | customer ↔ organisation with team role |
| `products` / `plans` | Catalogue: price IDs, limits, WHM package, cloud resource sizes, website display fields |
| `services` | One per purchased plan: type, status, plan, organisation, Stripe subscription, provider IDs |
| `servers` | WHM servers / cloud regions: URL, encrypted token, capacity, accepts plans |
| `cloud-projects`, `cloud-apps`, `deployments`, `databases`, `env-vars` | Cloud Hosting resources |
| `domains` | Domains, DNS records, SSL status |
| `invoices` | Mirror of Stripe invoices for fast listing and reports |
| `tickets`, `ticket-messages` | Support |
| `audit-log` | Append-only record of every sensitive action |
| `api-tokens`, `sessions` | Security features |

**Service lifecycle:** `pending_payment → provisioning → active → (past_due) → suspended → terminated`,
plus `failed` for provisioning errors that staff can retry. Every transition is a job + an audit-log entry.

---

## 6. Key flows

**Order a Web Hosting plan**
1. Customer picks plan + domain → Stripe Checkout
2. `checkout.session.completed` webhook → create `service` (provisioning) → enqueue `provision-web`
3. Job picks a server with capacity → WHM `createacct` with the plan's package → stores username
4. Service becomes active → welcome email with nameservers → "Open cPanel" works via `create_user_session`

**Payment fails** → Stripe retries per dunning settings → `invoice.payment_failed` emails the customer →
after the grace period, the `customer.subscription` update marks the service past_due → suspend job →
paying the invoice unsuspends automatically.

**Cloud deploy** → GitHub push webhook (or manual deploy) → `deployment` record → cloud adapter builds →
logs streamed to the panel → health check passes → traffic switches → previous deploy kept for rollback.

---

## 7. Build order

Everything below is in scope; this is the order that keeps each step testable end to end.

| # | Milestone | Done when |
| --- | --- | --- |
| 0 | **Foundations** — Postgres, migrations, email, encryption helper, roles, audit log, panel shell & design | A customer can sign up, verify email, log in, see an empty dashboard |
| 1 | **Catalogue & billing** — products/plans (site pricing reads them), Stripe Checkout, webhooks, invoices, Billing Portal | A test-mode purchase creates a service and an invoice |
| 2 | **Web Hosting provisioning** — servers, WHM adapter, jobs, suspend/unsuspend/terminate, cPanel SSO, usage | Buying a plan creates a real cPanel account on a test WHM server |
| 3 | **Support** — tickets, email in/out, staff queues, knowledge-base search | Customer and staff can hold a ticket conversation |
| 4 | **Staff tools** — customer 360 view, impersonation, job retry, reports, server health | Support can resolve issues without touching the database |
| 5 | **Cloud Hosting** — cloud adapter, GitHub App, projects/apps, deploys, logs, env vars, domains/SSL | Push to GitHub → app live at its URL, logs visible |
| 6 | **Cloud data & scale** — managed databases, scaling, metrics, usage-based billing | Usage appears on the next invoice |
| 7 | **Teams & security** — invitations, team roles, 2FA, sessions, API tokens | A team member with "billing" role sees invoices but cannot deploy |
| 8 | **Domains & DNS** — DNS editor, SSL status, (registrar integration if chosen) | DNS changes apply from the panel |
| 9 | **Hardening** — rate limits, backups of the panel DB, monitoring, load tests, security review | Ready for real customers |

Each milestone ships with: Stripe test mode, a mock provider for automated tests, and a staging WHM/cloud target.

---

## 8. Open questions (needed before the matching milestone)

1. **Cloud platform:** what runs Cloud Hosting (e.g. Coolify, Kubernetes, Docker hosts, a provider API)?
   This decides the cloud adapter (milestone 5).
2. **WHM servers:** how many, root/reseller access, and API token per server; package names per plan (milestone 2).
3. **Stripe:** account, currencies, tax handling (Stripe Tax / VAT), trial or setup fees, refund policy (milestone 1).
4. **Domain registration:** sell domains (needs a registrar such as OpenSRS, Enom or ResellerClub) or DNS only?
5. **Email sending:** provider and from-address (e.g. Resend with `no-reply@` your domain).
6. **Where the panel runs in production:** VPS/container provider and domain (e.g. `my.remotegeeks…`).
7. **Migrations from another provider/billing system:** any existing customers to import?
8. **Legal:** terms, privacy, acceptable-use and data-processing pages before taking payments.

---

## 9. Risks to manage

- **Double provisioning or lost orders:** webhooks are idempotent (keyed by Stripe event ID); jobs check
  current state before acting.
- **Billing ↔ infrastructure drift:** nightly reconciliation job + staff report.
- **Secrets exposure:** encrypted at rest, masked in UI, never logged; WHM tokens scoped to least privilege.
- **Impersonation abuse:** staff-only, role-gated, always audited, visible banner during the session.
- **Scope size:** the full platform is large; the build order keeps something working and demoable at
  every milestone.
