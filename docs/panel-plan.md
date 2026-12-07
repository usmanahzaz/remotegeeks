# RemoteGeeks Customer Portal — Plan

**Scope (decided 2026-11-28):** Phase 1 sells **domains** and **Titan Premium Business Email**, both bought
wholesale from **ResellerClub**, through a premium customer portal at **`portal.remotegeeks.com`**, with
our own admin for pricing, billing, orders and support. Hosting, cloud and apps are Phase 2. Phase 1 must
not build them, but nothing in it may make them hard to add.

The earlier plan (cPanel/WHM hosting and Cloud first) is replaced by this one. Milestones 0–1 (foundations,
catalogue and Stripe billing) are done and are reused as they are.

---

## 1. Who uses what

| Area | URL | Who | Built with |
| --- | --- | --- | --- |
| Website | `remotegeeks.com` | Everyone | Existing site (coming soon mode for now) |
| **Customer portal** | `portal.remotegeeks.com` | Customers and their team members | Custom UI, same design system as the site |
| **Admin** | `remotegeeks.com/admin` | Staff (owner, admin, support, billing) | Payload admin + custom dashboards and views |

`portal.remotegeeks.com` is served by the same app: the proxy (`proxy.ts`) maps the `portal.` host to the existing
`/panel` routes, so links stay short (`portal.remotegeeks.com/domains`). The portal is open on live even
while the website shows coming soon, once we decide to let customers in.

---

## 2. Design rules for the portal

The portal should feel like Railway or Vercel, not a hosting control panel.

- Same tokens, fonts (Geist), buttons and colours as the website, so the two feel like one product.
- A sidebar with seven items (below) and nothing else. Each page has one clear main action.
- **Skeleton loaders** for every list. **Optimistic updates** for small changes (auto-renew toggle, mailbox
  added) that roll back if the server refuses. **Progress steps** for anything that waits on the supplier
  ("Payment received → Registering domain → Ready").
- Forms: inline validation as you type, clear error text, never lose what the customer typed.
- Motion: short (150–250 ms), eased, never in the way; respects `prefers-reduced-motion`.
- Works at phone width; tables become cards on small screens.
- Empty states explain what to do next ("No domains yet — search for one").
- Plain words: "Renews 12 March", not "Expiry: 2027-03-12T00:00Z".

**Navigation:** Overview · Domains · Premium Email · Services · Billing & Payments · Support · Account Settings

---

## 3. Customer portal — features

**Overview**
- What they own, what's active, **what needs attention** (unpaid invoice, DNS not set up for email,
  domain expiring with auto-renew off, transfer waiting for approval), upcoming renewals, open tickets.

**Domains**
- Search with live availability and our price for each extension, plus suggestions for taken names.
- Register (1–10 years), cart for several domains, checkout.
- Transfer in: enter domain + auth (EPP) code, see transfer status step by step.
- Domain list: status, expiry date, auto-renew toggle.
- Domain page: nameservers (RemoteGeeks DNS, Cloudflare, or custom), DNS records (when on RemoteGeeks
  DNS), registrant contact, WHOIS privacy, transfer lock, get auth code, renew now.
- **Cloudflare connection:** the customer pastes a Cloudflare API token with limited permissions (we store
  it encrypted) → we add the domain to their Cloudflare account → read the two Cloudflare nameservers →
  **switch the nameservers at ResellerClub automatically** (because we are the registrar) → check every few
  minutes and show "Connected" when Cloudflare reports the zone active. Without a token we show the exact
  manual steps instead.

**Premium Email (Titan)**
- Plans side by side with features and per-mailbox price, monthly or yearly.
- Buy: pick a domain (one of theirs, or any domain they own elsewhere), number of mailboxes, checkout.
- Manage: list of mailboxes, add or remove, change quantity, reset a mailbox password, webmail link,
  setup guides for phone and Outlook.
- **DNS checker:** shows the MX, SPF, DKIM and DMARC records needed, checks them live, and marks each green
  or red. For domains on RemoteGeeks DNS or a connected Cloudflare account there is a **"Fix it for me"**
  button that adds the records.

**Services** — every service in one list (domains, email now; hosting and apps later).

**Billing & Payments** — invoices and receipts (PDF), outstanding payments with a Pay button, payment
history, upcoming renewals, saved cards (Stripe Billing Portal).

**Support** — create a ticket (service, category, message, attachments), reply, status, email when staff reply.

**Account Settings** — profile, billing address and tax ID, password, team members, notification preferences.

---

## 4. Admin — features

**Dashboard:** revenue this month, new orders, active services, renewals due in 30 days, supplier cost and
gross profit, **ResellerClub balance** (with an alert when it is low), failed orders needing attention.

**Pricing**
- **Domain extensions:** one row per extension (`.com`, `.net`, `.org`, `.io`…) with supplier cost
  (synced from ResellerClub) and our register / renew / transfer / restore prices; margin and margin %
  shown next to each; enabled toggle; optional promo price with start and end dates (first year only).
- **Bulk rules:** "cost + X% rounded up to .99" to fill or refresh prices; manual prices always win.
- **Email plans:** each Titan plan with supplier cost per mailbox, monthly and yearly selling price, margin,
  enabled toggle.
- **Price history:** every change records who, when, old and new value (append-only).
- **Cost changes:** when the nightly sync sees a supplier cost change, any extension whose margin drops
  below a set minimum is flagged on the dashboard.
- Currencies: USD to start; prices are stored per currency so more can be added.

**Customers, orders, services, invoices, refunds, transactions, tickets, logs** — full lists with search and
filters; customer page shows everything they own; staff can retry a failed order, refund, add credit,
suspend, and (audited) view the portal as the customer.

**Supplier settings:** ResellerClub reseller ID and API key (encrypted, masked after saving), live/test
switch, default nameservers, connection test button.

---

## 5. Architecture

```
Browser ── Next.js (website, portal, /admin, API routes / server actions)
              │
              ├── Payload (auth, data, access control, admin, jobs queue) ── PostgreSQL
              │
              ├── Provider layer
              │     ├── Registrar adapter ── ResellerClub (domains)       [mock adapter for tests]
              │     ├── Email adapter ────── ResellerClub → Titan        [mock adapter for tests]
              │     └── DNS adapter ──────── ResellerClub DNS / Cloudflare
              ├── Stripe (Checkout, saved cards, subscriptions, webhooks)
              └── Transactional email (Resend or SMTP)
```

**Key decisions**
- **Supplier calls only on the server.** The browser never sees ResellerClub or Cloudflare credentials;
  they are encrypted at rest (existing AES-256-GCM helper) and never logged.
- **Adapters:** the portal only talks to interfaces (`Registrar`, `EmailProvider`, `DnsProvider`). ResellerClub
  is the first implementation; a second registrar or email provider is a new adapter, not a rewrite. Hosting
  and cloud adapters slot into the same `services` model in Phase 2.
- **Orders are a state machine, run by background jobs** (Payload Jobs) with retries, never inside a web
  request. An order is only **completed** when payment is confirmed **and** the supplier confirms the
  domain/email is set up.
- **Idempotency everywhere:** Stripe webhooks are keyed by event ID (existing `stripe-events`); every supplier
  call is keyed by our order item ID, and before retrying a job checks whether the supplier already did the
  work (e.g. the domain is already registered to us), so nothing is bought twice.
- **Money:** Stripe holds the card and takes payments. Our database owns orders, services and prices; the
  supplier owns what is actually registered. A **nightly sync** pulls domain status, expiry dates and mailbox
  counts from ResellerClub and reports any difference to staff.
- **Billing model:**
  - Email = Stripe subscription, quantity = number of mailboxes, monthly or yearly (fits the existing code).
  - Domains = yearly Stripe subscription at the renewal price; the first payment covers the registration
    price and the number of years chosen. The renewal job renews at ResellerClub only after Stripe confirms
    the renewal payment, ~30 days before expiry.
  - One-off charges (transfer, restore, add years) use Checkout or the saved card.
- **Failed payments:** Stripe retries; customer gets emails; email is suspended after a grace period; a
  domain is never renewed unpaid, and the customer is warned before it expires.
- **Supplier balance:** ResellerClub is prepaid. If the balance is too low, the order waits in a
  "supplier funds needed" state and staff are alerted; the customer sees "Setting up" instead of an error.

---

## 6. Data model changes

Kept: `users`, `customers`, `organisations`, `memberships`, `invoices`, `stripe-events`, `audit-log`, `services`.

| Collection | Purpose |
| --- | --- |
| `services` (extended) | Add product types `domain` and `email`, provider + provider IDs, expiry, auto-renew |
| `tlds` | Extension, enabled, supplier costs, our prices per currency (register/renew/transfer/restore), promo |
| `email-plans` | Titan plans: supplier cost, monthly/yearly price, features, enabled |
| `price-history` | Append-only log of price changes |
| `orders`, `order-items` | What the customer bought, state machine, payment link, supplier order ID |
| `supplier-transactions` | Every supplier API call that costs or changes something: request summary, result, cost |
| `domains` | Domain, status, expiry, nameservers, lock, privacy, registrant contact, DNS mode, Cloudflare zone |
| `mailboxes` | Address, status, linked email service |
| `provider-settings` (global) | Encrypted ResellerClub credentials, mode, defaults |
| `cloudflare-connections` | Encrypted customer Cloudflare token, account ID |
| `tickets`, `ticket-messages` | Support, with attachments (private media) |

**Order item lifecycle:**
`awaiting_payment → paid → provisioning → completed`, with `waiting_supplier_funds`, `waiting_customer`
(e.g. transfer approval email), `failed` (staff can retry) and `refunded`.

---

## 7. Key flows

**Register a domain**
1. Search → live availability from ResellerClub, prices from our `tlds` table.
2. Checkout (Stripe) → `checkout.session.completed` → order item `paid` → enqueue `register-domain`.
3. Job: ensure the customer has a ResellerClub customer + contact (created once, reused) → check balance →
   register → store the supplier order ID → `completed` → domain appears in the portal with progress shown live.
4. Any failure after payment: retry with backoff; if it still fails, staff are alerted and the customer can be
   refunded from the admin in one click.

**Transfer in** → payment → transfer request with the auth code → status `waiting_customer` until the
current registrar releases it → nightly/hourly sync moves it to `completed`.

**Buy Titan email** → payment → order email for the domain at ResellerClub → create mailboxes → DNS checker
shows what's missing → "Fix it for me" when we control DNS.

**Renewal** → Stripe subscription renews ~30 days before expiry → `invoice.paid` → `renew-domain` job →
new expiry synced. Auto-renew off = subscription set to cancel; reminders at 30, 7 and 1 days.

---

## 8. Build order (Phase 1)

| # | Milestone | Done when |
| --- | --- | --- |
| 0–1 | ✅ Foundations, catalogue, Stripe billing | Done |
| 2 | **Portal shell & design** — `portal.` host, new sidebar and Overview, skeletons, motion, empty states | Portal looks finished with empty states, on desktop and phone |
| 3 | **Pricing admin** — `tlds`, `email-plans`, price history, supplier cost sync, margins, bulk rules | Admin can set and change every price; history recorded |
| 4 | **ResellerClub adapter + orders engine** — client, mock, orders state machine, jobs, supplier logs, balance check | Test-mode order runs end to end against ResellerClub's demo API |
| 5 | **Domains** — search, cart, register, transfer, list, domain page, nameservers, DNS, lock, privacy, auth code | Customer registers and manages a domain in the demo environment |
| 6 | **Premium Email** — plans, purchase, mailboxes, quantity changes, DNS checker | Customer buys Titan, adds mailboxes, DNS shows green |
| 7 | **Billing completion** — domain renewals, failed payments, refunds, outstanding balance, invoice PDFs | Renewal and failed-payment paths tested with Stripe test clocks |
| 8 | **Cloudflare connection** | Domain connected to a Cloudflare account automatically |
| 9 | **Support tickets** — tickets, replies, attachments, email notifications, admin queue | Customer and staff hold a ticket conversation |
| 10 | **Admin dashboard & tools** — revenue, profit, renewals, failed orders, reconciliation report | Staff run the business without touching the database |
| 11 | **Hardening & launch** — rate limits, backups, monitoring, security review, legal pages, deploy from `main` | Ready for real customers |

Each milestone is tested with Stripe test mode and ResellerClub's **demo (test) API**, with mock adapters for
automated tests.

---

## 8b. Milestone 4 notes — ResellerClub connection

**How pricing works (decided 2026-11-28):** every cost comes from ResellerClub. Staff only set the profit:
a domain profit % and minimum, and an email profit % and minimum (Pricing → Pricing settings). The nightly
sync (or "Sync prices now") adds every extension and Titan plan ResellerClub offers, already priced, and on
sale if "Sell new extensions and plans automatically" is ticked.

**Built:** Suppliers → ResellerClub settings (mode Off/Demo/Live/Mock, encrypted API key, connection test,
sync on demand, balance, low-balance alert), supplier log, orders + order items, domains, the order engine
(atomic lock per item, check-before-buy, retries with backoff, waits for funds/access, staff alerts), and a
worker started with the server (`instrumentation.ts`) that runs every minute.

**To confirm with the demo account before going live** (parsing is defensive, but unverified):
- `products/reseller-cost-price.json` domain shape and the product key → extension mapping (we map through
  `domains/available.json` "classkey")
- Titan: plan names from `products/plan-details.json` and costs under the `titanmail*` keys (tenure 1 and 12)
- `billing/reseller-balance.json` field name for the available balance
- `customers/details.json` "not found" response, `domains/details-by-name.json` fields (`endtime`, `ns1…`,
  `orderstatus`, `isprivacyprotected`)

**Milestone 6 (Premium Email) — to confirm with the demo account:** the Titan API paths in
`lib/suppliers/resellerclub/titan.ts` (`PATHS`: add order, order details/by domain, seats, renew, autologin)
and their field names, and whether mailboxes can be created through ResellerClub's API. Until confirmed,
`manageMailboxes` is false for Titan: customers create mailboxes in Titan's admin panel via one-click sign-in,
while we manage the plan, the number of mailboxes, billing and DNS. Email renewals at the supplier follow the
Stripe subscription in milestone 7.

**Milestone 7 (billing) — done, to finish with Stripe keys:** domain auto-renewal (order 30 days ahead,
saved card charged off-session, 3 tries, then staff alerted), expiry reminders (30/7/1 days) and expired
marking, email renewals on each paid subscription invoice, payment-failed emails, refunds per order item
from the admin (partial allowed), Pay now for unpaid orders, Renew now, printable receipts, Stripe invoice
PDFs for one-off payments. Tested in test mode (no Stripe); the Stripe paths (off-session charge, 3-D Secure,
subscription renewal webhooks, refunds) still need a run with Stripe test keys and test clocks.

**Milestone 8 (Cloudflare) — done:** customers connect their Cloudflare account with a scoped API token
(Zone·Zone·Edit, Zone·DNS·Edit; stored encrypted), then "Add to Cloudflare" on a domain creates the zone, copies
existing records, switches the nameservers at ResellerClub, and the worker checks every 5 minutes until the zone
is active (customer emailed). DNS records and the email "Fix it for me" work on Cloudflare zones (with proxy).
Tested with a mock; first real run needs a real Cloudflare token (any test domain on staging).

## 9. Needed from you (before the matching milestone)

1. **ResellerClub reseller account** with demo/test API access: reseller ID and API key (milestone 4).
2. **Static outbound IP:** ResellerClub only accepts API calls from whitelisted IPs. Railway offers static
   outbound IPs on its Pro plan; we whitelist that IP in ResellerClub (milestone 4).
3. **Extensions to sell** and your starting markup. **Note:** `.pk` is run by PKNIC; check in your
   ResellerClub account that it is offered, or we sell it through another route later (milestone 3).
4. **Titan plans** available in your ResellerClub account and the prices you want (milestone 3/6).
5. **Stripe** test keys now, live keys at launch; tax/VAT approach (milestone 7).
6. **Transactional email provider** (e.g. Resend) for order, renewal and ticket emails (before milestone 5).
7. **Legal pages:** terms, privacy, domain registration agreement, refund policy (before launch).

---

## 10. Risks to manage

- **Buying twice / charging without delivering:** idempotency keys, state checks before retries, refunds from admin.
- **Supplier balance runs out:** balance alert, orders wait instead of failing.
- **Losing a customer's domain:** renewals start 30 days early, reminders, staff report of domains expiring
  without a paid renewal.
- **Prices out of date:** nightly cost sync, low-margin alerts.
- **Secrets exposure:** encrypted at rest, masked in the admin, server-only.
- **Phase 2 creep:** hosting and cloud stay out until Phase 1 is live.
