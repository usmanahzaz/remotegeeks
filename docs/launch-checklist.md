# RemoteGeeks — launch checklist

Everything in the portal is built (milestones 0–11). These are the steps between "built" and "taking real
customers". Items marked **You** need your accounts or decisions; the rest I can do once unblocked.

## 1. Accounts and keys (You)
- [ ] Create your admin account on live: open `https://remotegeeks.com/admin` (first account becomes owner).
- [ ] Stripe: live account verified; add `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (webhook to
      `https://remotegeeks.com/api/stripe/webhook`, events: checkout.session.*, invoice.*, customer.subscription.*,
      payment_intent.succeeded). Test first with test keys on staging.
- [ ] ResellerClub: demo account → verify on staging (see "To confirm" in `docs/panel-plan.md`), then live reseller ID
      and API key in Admin → Suppliers → ResellerClub, mode Live. Fund the balance.
- [ ] Railway static outbound IP (Pro plan) → add it to ResellerClub → Settings → API whitelist.
- [ ] Transactional email: a sending provider (e.g. Resend, Postmark) and `SMTP_*` variables on live, with SPF/DKIM
      for remotegeeks.com. Live currently has no real email delivery.
- [ ] Restore the remotegeeks.com MX records (your own mailboxes) — they were removed during the DNS move.

## 2. Domains and hosting
- [ ] Add `portal.remotegeeks.com` to the live app in Railway and the CNAME it gives you in Cloudflare.
- [ ] Decide on a staging volume (attachments on staging vanish on each deploy; live keeps them).
- [ ] Railway Postgres backups: turn on scheduled backups for the live Postgres volume (Railway → Postgres → Backups).
- [ ] Uptime monitor (e.g. Better Stack, UptimeRobot) on `https://remotegeeks.com/api/health` — 200 = healthy;
      the body also says whether the background worker is running.
- [ ] Error alerts: optional Sentry (needs a DSN) — until then, failures email the admin owners and show on the dashboard.

## 3. Content and legal (You, ideally with a lawyer)
- [ ] Fill the placeholders in `content/legal.ts` (company name, address, governing law, retention periods,
      refund window) and set `draft: false` on each page.
- [ ] Set real prices: Pricing → Pricing settings (domain and email profit), review extensions and email plans.
- [ ] Turn off coming soon: Admin → Website pages → Coming Soon → untick Enabled, and remove `FORCE_COMING_SOON` on live.

## 4. Code and deploys
- [x] Branches: **`staging` deploys to staging** (remotegeeks-staging.up.railway.app), **`main` deploys to live**
      (remotegeeks.com). Ship a change by pushing it to `staging`, checking it there, then merging `staging` into `main`.
      Never push straight to `main` unless it's an urgent fix you've already tested.
- [ ] Railway "Config as Code" change (Railway stops reading `railway.json` after 2026-12-01):
      `railway config migrate --variables unmanaged --apply`, review `.railway/railway.ts`, then
      `railway config migrate cutover` (reversible with `undo`). Safe either way: `npm start` now runs migrations too.
- [ ] Remove `ALLOW_MOCK_SUPPLIER` from staging once ResellerClub demo works (keeps tests honest).

## 5. Final checks on staging (with Stripe test keys + ResellerClub demo)
- [ ] Register a domain, transfer a domain, renew (Renew now), DNS edit, nameservers, Cloudflare connect.
- [ ] Buy Premium Email, change mailbox count, Titan admin sign-in, DNS "Fix it for me".
- [ ] Stripe test clock: domain auto-renewal charge, declined card → Pay now, email subscription renewal.
- [ ] Refund from the admin; ticket with attachment; dashboard numbers.

## What's already in place
Rate limits on sign-in, sign-up, password reset, search, orders and public forms; account lockout after 5 failed
passwords; security headers (no framing, nosniff, strict referrer, HSTS on production); encrypted supplier and
Cloudflare credentials; secrets scrubbed from supplier logs; staff-only supplier fields; private ticket files;
audit log; health check; background worker with retries and staff alerts.
