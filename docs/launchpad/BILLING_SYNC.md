# Launchpad billing and sync

Launchpad uses the **existing** Stripe integration: the organisation's single Stripe customer, the
same card, the same Billing & Payments page and invoices list as domains and email. A Launchpad
subscription is a `services` row with `product: launchpad` (one per organisation).

Code: `lib/launchpad/entitlements.ts` (what's allowed), `billing-actions.ts` (buy/change/cancel),
`billing-sync.ts` (what happens when billing changes), `metering.ts` (usage + overage),
`stripe-meters.ts` (Stripe meters and prices). Decisions are a pure function (`billingDecision`)
covered by `tests/launchpad/billing-sync.test.ts`.

## Plans and entitlements

- Plans live in **Billing → Plans** with product *Launchpad*. Each has a **Launchpad allowance**: apps,
  vCPU and memory per app, bandwidth, build minutes, assistant requests, databases, custom domains,
  preview deployments, sleep when idle, and optional **overage prices**.
- Saving a plan syncs it to Stripe (product + monthly/yearly prices, as for hosting plans). If overage
  is on, it also creates three shared **Stripe Billing Meters** (bandwidth GB, build minutes, assistant
  requests; IDs in Launchpad settings) and a monthly **metered price** per meter for that plan.
- **Entitlements** (`getEntitlements`) answer every "may I?" question:
  - subscription active / setting up / payment overdue in grace → the plan's allowance
  - suspended (grace over, paused, or ended) → nothing new can be created; existing data is kept
  - no subscription → the **trial allowance** from Launchpad settings (or nothing if the trial is off)
- Checked by: create app, create database, add domain, every build (build minutes), every assistant
  request and prompt plan.

## Flows

| Event | What happens |
| --- | --- |
| **Buy** | Plans page → Stripe Checkout (base price + metered prices on monthly plans; $0 plans don't ask for a card) → back to the Plans page, which confirms the session at once (the webhook repeats it harmlessly). Service is created **active**; limits are applied to all apps. |
| **Upgrade** (more per month, or monthly → yearly) | Subscription items replaced now, prorated, invoiced immediately (`error_if_incomplete`: if the card fails, nothing changes). Limits rise and features unlock straight away; `setResourceLimits` runs on every app. |
| **Downgrade** | A Stripe subscription schedule switches the price **at the end of the period**; the portal shows it as scheduled and the customer can undo it. When it takes effect, limits are applied. If the account is over the new plan (apps, databases, custom domains), the customer is emailed and shown exactly what to remove; **nothing is deleted** and new resources are blocked until it fits. Custom domains are disabled if the new plan doesn't include them. |
| **Payment failed** (`past_due`) | Grace period starts (Launchpad settings, default **7 days**). Apps keep running; a banner shows the date; one email. |
| **Grace over, still unpaid** | Every app and database is **stopped** (`suspendedBy: billing`), custom domains paused, the assistant paused, new resources blocked. Data is kept. Email. |
| **Payment recovered** (Stripe back to `active`) | Everything billing suspended is started again automatically (staff suspensions are left alone), domains re-enabled, limits re-applied. Email. |
| **Cancel** | At the end of the period (customer can undo until then). Apps run until the period ends. |
| **Subscription ended** (`cancelled`) | Same suspension as above, and data is kept for the retention period (default **30 days**). Emails 7 days and 1 day before the end; then the account is only **marked eligible for deletion** (audit log). Deleting is a staff decision, never automatic. Re-subscribing brings everything back. |
| **Paused** (Stripe pause) | Suspended; no deletion is scheduled. |

Every change is synced to: app status and resource limits, custom domains, databases, assistant access,
the portal banner, and the admin (service record → Launchpad billing group; audit log).

## Usage metering

- Per organisation, per **calendar month** (the allowance resets on the 1st): build minutes (from
  deployment durations), assistant requests, outgoing bandwidth (from engine metrics where available;
  Coolify doesn't report it yet, see COOLIFY.md).
- Hourly job: emails at **80% and 100%** of each allowance (once per month each).
- **Overage**: plans with "Bill usage above the allowance" on, on **monthly** billing, report only the
  part above the allowance to Stripe as meter events. Each event carries an idempotent identifier and
  only the increase since the last report, so nothing is billed twice. Yearly plans have hard limits.
- Without overage: new builds stop when build minutes are used up; assistant requests stop at the
  allowance; bandwidth is warned about (it can't be cut off fairly mid-month).

## Webhooks

Uses the existing `/api/stripe/webhook` (signature-verified, each event processed once via
`stripe-events`). `customer.subscription.*` → `syncSubscription` → for Launchpad services,
`onLaunchpadServiceChange`. `checkout.session.completed` creates the service. `invoice.*` are
stored as before (they appear on the billing page). Time-based steps (grace expiry, retention
reminders) run from the worker every minute; metering runs hourly.

## Testing in Stripe test mode (staging)

Staging needs `STRIPE_SECRET_KEY` (an `sk_test_…` key) and `STRIPE_WEBHOOK_SECRET` (from a test-mode
webhook endpoint pointing at `https://remotegeeks-staging.up.railway.app/api/stripe/webhook`). Then:
1. Create Launchpad plans in the admin (one free, one paid with overage on) and save them (Stripe sync).
2. Buy the paid plan with test card `4242 4242 4242 4242`; check limits on apps change.
3. Upgrade and downgrade from the Plans page; check the schedule in Stripe and the portal message.
4. Use a **test clock** customer, or card `4000 0000 0000 0341` (attaches, then fails), to trigger
   `past_due`; advance the clock past the grace period; check apps are suspended, then pay and check
   they come back.
5. Cancel, advance past the period end, check suspension and the retention date.
