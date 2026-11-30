# Launchpad domains, DNS and SSL (Milestone 5)

## Default address
Every app gets `<app>-<id>.remotegeeks.online` (`LAUNCHPAD_APP_DOMAIN`). It works through one wildcard
DNS record, `*.remotegeeks.online → app server` (server phase); no per-app DNS changes. The admin
dashboard checks the wildcard live and warns if it's missing or points elsewhere. `remotegeeks.online`
is a separate registrable domain from `remotegeeks.com`, so customer apps can't read or set the portal's
cookies; add it to the Public Suffix List once it's live.

## Custom domains
1. **Add**: hostname validated and normalised; must not be ours; **unique across the whole platform**
   (one app only). Plan must include custom domains.
2. **Instructions**: a TXT record `_launchpad.<host> = launchpad-verify=<token>` (ownership), plus a
   **CNAME** to the app's default address (subdomains) or an **A record** to the app server
   (`LAUNCHPAD_APP_SERVER_IP`, root domains). Copy buttons; the page detects where the domain's DNS is
   hosted (from its nameservers: Cloudflare, GoDaddy, Namecheap and ~20 more) and shows that provider's
   steps. Root domains get a one-click "add www too".
   Domains registered with RemoteGeeks (our DNS or a connected Cloudflare) get **"Set up DNS for me"**
   (never in preview mode, so no real record ever points at a server that isn't live).
3. **Checks** (real public DNS over HTTPS): on page view, "Check now", and in the background with
   back-off (every minute for 15 min → 5 min for 2 h → 30 min for 2 days → every 6 h). It explains,
   in plain words: TXT missing or wrong, record missing, record pointing elsewhere, **Cloudflare proxy on**
   (orange cloud), a **stray AAAA** record, and **CAA** records that block Let's Encrypt.
4. **Attach**: only when the TXT proves ownership **and** routing is right, the domain is added in the
   engine (`addDomain`), which issues a Let's Encrypt certificate. SSL shows Pending → Active, or Error
   (still not issued an hour after DNS was right) with the likely fix.
5. **Emails**: when a domain goes live with HTTPS; once if it's still not connected after a day.

## Billing and suspension
- Plan without custom domains (downgrade) → domains are detached from the engine and marked
  "Not included in your plan"; re-attached automatically on upgrade.
- Billing suspension → detached ("Payment overdue" / "Subscription ended" / "Subscription paused");
  re-attached when payment recovers.
- Staff suspension of an app pauses its domains too.
- All of it is visible in the admin (Launchpad → App domains: status, SSL, last check and problems).

## Demo mode
`LAUNCHPAD_SIMULATE_DNS=true` makes a new domain "connect" after 20 seconds, for demos only. It's off by default.
