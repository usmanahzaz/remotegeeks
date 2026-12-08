# RemoteGeeks Build: AI app builder — Plan

**Status:** draft for approval (8 December 2026). Nothing is built yet.
**Working name:** "RemoteGeeks Build" (placeholder, see Decisions).

Visitors describe what they want ("an online store for my coffee roastery"), the AI builds it, they watch a live
preview and keep changing it by chatting, and one click puts it live on Launchpad with their own domain and email.

---

## 1. Why it's different

Base44 (Wix), Lovable, Bolt and Replit already build and host apps, so "AI builds it and we host it" is not unique.
The headline that sets RemoteGeeks apart:

> **"You own your code. We don't."**

Many AI builders tie the app to their own back end, database or SDK, so leaving means rebuilding. We make the
opposite promise, and every part of the product is built to keep it:

| Promise | What makes it true |
| --- | --- |
| **The code is yours** | Our terms say the customer owns the app and its code; we claim no rights to it. We never train AI on it |
| **Download it any time from Starter ($20)** | "Download code" (zip) on Starter, Pro and Business, as often as they like. Upgrade for one month and they can take everything |
| **Push it to your own GitHub** | Every version can go to the customer's repo, which they keep even if they leave |
| **It runs anywhere** | Standard open-source stack (React, Node, SQLite/Postgres) and a plain Dockerfile. **No RemoteGeeks SDK, library or API inside the app.** It runs on any server, Vercel, Railway, or a laptop |
| **Your data is yours too** | Download the database (SQLite file or SQL dump) any time from Starter |
| **Leave in one click** | "Take my app elsewhere" (Starter and up) gives code + database + a short README on running it. No exit fees |

Two more reasons to pick us, behind the headline:

1. **The whole business in one flow:** app + domain + business email + hosting, one account, one bill.
2. **Real engineers:** the **Geeks plan ($299/month)** puts real RemoteGeeks engineers on the customer's project
   every month. No AI builder offers this. On other plans, "a geek finishes it" is a fixed-price add-on.
3. **Websites, web apps and mobile apps:** iPhone and Android apps from the same chat, published under the
   customer's own App Store and Google Play accounts (so they own those too).

The home page, the ads and the pricing page lead with "You own your code", not with "AI builds apps".
Marketing lines to use: "Your app. Your code. Your server, if you want it." / "Build with AI, keep everything." /
"Own your code from $20. No lock-in, no exit fees." / "Start for $1.99."

**Entry vs paid in one line:** the $1.99 Basic plan lets anyone build a website and put it live on
`name.remotegeeks.online`. Starter and up give them a database, sign-in for their users, the code, GitHub and their
own domain. Ownership and real apps are the reasons to upgrade, so Basic sells the paid plans.

There is **no free plan**. Only the plan preview (what the AI will build, before paying) is free; it costs ~$0.001.

**Legal check before launch:** update the Terms of Service with the ownership clause and have a lawyer confirm it.
Anthropic's commercial terms give us the rights to what the model writes, which we pass to the customer; the
wording should be checked, not assumed.

**Rule for every later feature:** nothing we add may make a customer's app depend on RemoteGeeks to run. Hosted
extras (backups, monitoring, email sending) are optional and sit outside the app's code.

---

## 2. Decisions (my defaults, confirm or change)

| # | Question | Default | Why |
| --- | --- | --- | --- |
| D1 | Which AI | **Claude only at launch.** Second provider later if asked for | One provider = one set of prompts and tests. Haiku already covers the cheap tier |
| D2 | What the first version builds | **Websites and simple apps with a built-in database and sign-in** | "Website only" is what Wix already does; a database is what makes it an app |
| D3 | Entry plan | **Basic, $1.99 a month: 1 website, 10 messages, live on `name.remotegeeks.online` only. No database, no sign-in for their users, no code access, no GitHub, no custom domain. Card required. Hidden AI cost cap $1.25/month. No refund promise: the first build is checked and repaired before the customer sees it, with a working plan-based site as the last resort** | A card stops abuse; Basic pays for itself; database, code and domain are the reasons to upgrade |
| D4 | Name | "RemoteGeeks Build" | Easy to change later |
| D5 | Where previews run | **A small Hetzner cloud server** (4 CPUs, 8 GB, roughly €8–15/month; exact price checked when created), separate from Google Cloud and customer servers | Cheapest option; keeps AI-written code away from our own servers. Upgrade in minutes if busy |
| D6 | Launch date | **Not before the ad campaign is stable.** Built on staging behind a switch | Ads start 9 Dec and point at today's pages |

---

## 3. What it costs us

All AI prices are Anthropic's published rates (December 2026). Token counts are estimates for a small
React site; **we measure the real numbers on staging before prices are final** (see 4.4).

### 3.1 Models

| Job | Model | Price per million tokens (in / out / cached read) |
| --- | --- | --- |
| Build and edit the app (default) | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | $2 / $10 / $0.10 |
| "Pro" mode, hard builds (Pro plan) | Claude Opus 5.5 (`claude-opus-5-5`) | $4 / $20 / $0.20 |
| Chat, planning, small text/colour changes, sorting requests | Claude Haiku 5.5 (`claude-haiku-5-5`) | $0.10 / $0.50 / $0.01 |

One "message" from the customer is several AI steps behind the scenes (read files, write files, run the build,
fix errors). The figures below are the whole message.

### 3.2 AI cost per message

| What the customer asks | Sonnet (default) | Opus (Pro mode) | Haiku |
| --- | --- | --- | --- |
| **First build** (a new site from one prompt) | **~$0.64** | ~$1.27 | not good enough |
| **Small change** (text, colour, swap an image) | ~$0.10 | ~$0.20 | **~$0.005** |
| **Medium change** (new page, booking form, new feature) | **~$0.28** | ~$0.56 | not good enough |
| **Fix after a build error** | ~$0.25 | ~$0.50 | not good enough |
| Coming back after a break of 5+ minutes (memory rebuilt) | +$0.10 | +$0.20 | — |
| Chat / question, no code | ~$0.01 | ~$0.02 | **~$0.001** |

### 3.3 AI cost per website

A typical website = 1 first build + 20 changes (12 small, 6 medium, 2 fixes) + 3 breaks:

| Setup | AI cost for the whole site | Average per message |
| --- | --- | --- |
| Everything on Sonnet | ~$4.30 | ~$0.20 |
| **Smart routing (small changes and chat on Haiku, the rest on Sonnet)** | **~$3.20** | **~$0.15** |
| Everything on Opus | ~$8.60 | ~$0.41 |

Starting the first build from a ready template (e.g. "Coffee shop") instead of a blank page should cut the first
build roughly in half; measured in Phase 1.

### 3.4 Hosting and other costs

| Item | Cost | Notes |
| --- | --- | --- |
| Builder/preview server (new) | ~$98 / month | e2-standard-4, same as `lp-app-1`. Runs ~30–40 open previews at once. **Needs your OK** |
| Basic site on `remotegeeks.online` | ~$0.25 / month each | Website only (no database), served as static files: very light. Stays live while Basic is paid |
| Paid site | ~$1–2 / month each | Runs on the existing Launchpad servers; one more e2-standard-4 (~$98) per ~60–80 always-on apps |
| Project files and versions | Pennies | Stored on our volume; a few MB per project |
| Stripe | 2.9% + $0.30 per payment | ~$1.03 on $25, ~$1.75 on $50 |
| Anthropic | Pay as you go | No monthly fee. Higher rate limits come with prepaid credit on the Anthropic account |
| `remotegeeks.online` | Already ours | Used by Launchpad today |

**Fixed costs to start:** ~$100 a month (builder server). Add ~$100 per extra app server as sites grow.

---

## 4. Pricing, margin and cost control

### 4.1 Plans (draft, to be confirmed after 4.4)

Customers see **messages (credits)**. Behind the scenes we also track the **real dollar cost** of each one.

| Plan | Price | Messages / month | Includes |
| --- | --- | --- | --- |
| Basic | **$1.99** | **1 website, 10 messages** (first build counts as 1) | Sonnet + Haiku, preview, live on `name.remotegeeks.online` with a "Built with RemoteGeeks" badge. **Websites only: no database, no sign-in for their users, no code access, no custom domain.** Works on phones. First build checked before the customer sees it |
| Starter | ~$20 | 100 | **Database and sign-in**, own domain, code tab, download code + database, GitHub export, no badge. **Unlimited projects, 3 live sites.** **Phone-installable web app** (icon on the home screen) |
| Pro | ~$50 | **250** (Opus message = 2) | Everything in Starter + Opus mode, priority builds. **Unlimited projects, 10 live sites. 1 native iPhone + Android app (10 App Store builds a month)** |
| Business | ~$100 | 500 (Opus message = 2) | Everything in Pro + **unlimited live sites (fair use)**, **3 mobile apps**, team members, priority human help |
| **Geeks** | **$299** | 600 (Opus message = 2) | Everything in Business + **real engineers: 5 hours a month** (fixes, features, code and security review before launch), private chat with the team (reply within 4 working hours), **App Store and Google Play publishing done for you**, monthly call, unlimited live sites (fair use), 5 mobile apps. Extra engineer hours ~$60/hour |
| Top-up | ~$4.99 (Basic) / ~$10 (Starter and up) | 15 / 30 | Kept while subscribed |

### 4.2 What each customer costs and earns us (per month)

| Customer | Revenue | AI cost | Hosting | Stripe | **Margin** |
| --- | --- | --- | --- | --- | --- |
| Basic, typical (uses half: 5 msgs) | $1.99 | ~$0.95 | ~$0.25 | $0.36 | **~$0.43 (22%)** |
| Basic, uses all 10 | $1.99 | ~$1.25 (hard cap) | ~$0.25 | $0.36 | **~$0.13** (never a loss) |
| Starter, typical (uses half: 50 msgs) | $20 | ~$7.50 | ~$2 | $0.88 | **~$9.60 (48%)** |
| Starter, uses all 100 | $20 | ~$15 | ~$2 | $0.88 | **~$2 (10%)** |
| Pro, typical (uses half: 125 credits) | $50 | ~$19 | ~$5 | $1.75 | **~$24 (48%)** |
| Pro, uses all 250 | $50 | ~$37.50 | ~$5 | $1.75 | **~$5.75 (12%)** |
| Business, typical (uses half: 250 credits) | $100 | ~$38 | ~$10 | $3.20 | **~$49 (49%)** |
| Business, uses all 500 | $100 | ~$75 | ~$10 | $3.20 | **~$12 (12%)** |
| Geeks, typical (300 msgs, 3 engineer hours) | $299 | ~$45 + engineers ~$90 | ~$20 | $8.97 | **~$135 (45%)** |
| Geeks, uses everything (600 msgs, 5 hours) | $299 | ~$90 + engineers ~$150 | ~$20 | $8.97 | **~$30 (10%)** |

| Top-up (30 msgs) | $10 | ~$4.50 | — | $0.59 | **~$4.90 (49%)** |

Engineer cost assumes **$30/hour** for RemoteGeeks' own engineers; replace it with the real figure. Unused engineer
hours don't carry over. Extra hours at ~$60/hour make money on their own.

- "Uses half" is an assumption (most subscribers don't use every credit); we track the real figure.
- **No customer costs us money any more.** With a free plan, 1,000 sign-ups a month would have cost ~$2,000–2,700.
  With Basic at $1.99, every entry customer covers their own AI and hosting, and the $1.99 purchase gives the ad
  platforms a real "purchase" signal to optimise for.
- **Basic web hosting stays cheap because Basic sites have no database:** static files, no running server.
- Starter at $20 matches Base44's price; its thin margin at full use is why its hidden ceiling (below) is $16.
- The dangerous case is a heavy user doing only expensive messages; the per-message and per-user caps below stop
  that from ever losing money.

### 4.3 How we control and manage cost

**Layer 1: each message**
- Hard cost cap per message: **$0.60 on Sonnet, $1.20 on Opus** (first build allowed up to $1 / $2). When it's
  reached, the AI stops and asks "Keep going? (uses 1 more message)".
- At most 15 AI steps per message; output length limits; Sonnet runs at medium effort unless the task needs more.
- Only the files the change needs are sent; edits are small patches, not whole files.
- Prompt caching for the system prompt, stack rules and project files (cached reads cost 1/20 of normal).

**Layer 2: smart routing**
- Haiku reads each request first (cost ~$0.001) and sends it to the cheapest model that can do it: text, colour
  and image swaps and questions → Haiku; features and fixes → Sonnet; Opus only when a Pro, Business or Geeks customer picks it.

**Layer 3: each customer**
- Credits are what the customer sees. Behind them is a **hidden dollar ceiling** per customer per month:
  Basic $1.25, Starter $16, Pro $42, Business $85, Geeks $95 (each top-up adds its own share). The ceiling leaves room for hosting and Stripe fees, so a
  paying customer can never cost more than they pay. Near the ceiling we suggest a top-up or upgrade; at the
  ceiling, building pauses until the next month or a top-up. Normal use stays well below it (Starter full use
  ~$15, Pro ~$37.50, Business ~$75).
- One build at a time per customer.

**Layer 4: the whole business**
- **Daily AI budget** (start at $50/day, raise as revenue grows) with emails to you at 50%, 80% and 100%.
- At 100%: new Basic builds pause ("We're busy, try again shortly"); Starter, Pro and Business continue until a
  second, higher ceiling.
- **Kill switch** in the admin: pause Basic building, new sign-ups, or all building, in one click.
- **Anthropic spend limit**: a monthly limit set on the Anthropic account itself, as the last safety net even if
  our code had a bug.

**Layer 5: abuse**
- Email confirmed before the first build; disposable email domains refused; sign-up rate limits per IP (the
  honeypot and limits from December stay).
- **A card is needed for every plan**, which stops most abuse on its own. Guard the cheap $1.99 checkout against
  card testing: Stripe Radar, 3D Secure, a bot check and rate limit before checkout, and blocks after repeated
  failed payments.
- Basic sites have a bandwidth limit and go offline when Basic is cancelled or unpaid (email warning first).
- Prompt and file checks for phishing, malware and miners (see section 7).

**Layer 6: visibility**
- Every AI call is recorded: customer, project, model, tokens, dollar cost.
- New admin page **"AI costs"**: today's spend vs budget, spend and margin per plan, top 20 customers by
  cost, average cost per message by type, Basic-to-Starter upgrades.
- Daily check against Anthropic's own usage and cost report, with an alert if the numbers differ.

### 4.4 Measure before final prices

Before launch, run ~20 real test builds on staging (websites, a store, a booking app, a dashboard) and record the
true cost of every message. Expected API spend for this test: **~$20–40 (needs your OK)**. The plan prices and the
hidden ceilings are then set from real numbers, not estimates.

---

## 5. How it works for the customer

1. **Home page:** a big prompt box ("What do you want to build?") with chips: Website, App, Dashboard, Store,
   Booking, Portfolio. Typing works signed out.
2. **Plan preview (free):** Haiku shows the pages, features and look it will build. If the idea needs a database
   or sign-in (a store, bookings, members), the preview says it needs Starter.
3. **Pay and build:** sign up (one click with Google sign-in from PR #2), pay $1.99 for Basic or choose Starter or
   Pro (Apple Pay / Google Pay in Stripe Checkout). The prompt is kept and the build starts straight after
   payment. If the first build fails, the $1.99 is refunded automatically.
4. **Builder screen:** chat on the left; live preview on the right (desktop/phone toggle); tabs for Code
   and Database (Starter and up), and Settings. Each AI change is a version that can be undone.
5. **Deploy:** "Go live" puts it on Launchpad at `name.remotegeeks.online` (all plans). "Use my own domain" (Starter+)
   searches and buys a domain in the same panel; "Add business email" offers Titan.
6. **Keep going:** later edits deploy again with one click. On Starter and up "Download code", "Download database"
   and "Push to GitHub" are always there. On Basic these show as locked with "Upgrade to own your code", and
   asking for a database or sign-in feature offers "Upgrade to Starter to add this".
7. **If a Starter, Pro or Business plan ends:** the app moves back to `name.remotegeeks.online`, the custom domain is released from
   the app (the domain itself stays theirs), and anything they already downloaded or pushed to GitHub is theirs
   to keep.

---

## 6. How it works inside

### 6.1 One fixed stack

Every project uses the same template so the AI is reliable and every app deploys the same way:

- **Front end:** React + Vite + Tailwind, with a small set of ready UI components.
- **Back end:** a small Node API (Hono) in the same project.
- **Basic plan:** the front end only (a website built as static files); no back end or database is generated.
- **Database (Starter and up):** SQLite file on a volume for small apps (Postgres later for bigger ones), with a simple
  data layer the AI uses instead of writing raw SQL. The data layer is plain code inside the project, not a
  RemoteGeeks service.
- **Sign-in for the customer's own users:** built into the template (email + password, Google later).
- **One Dockerfile** for all projects, so Launchpad deploys them like any uploaded app.

### 6.2 The AI loop

- Claude API with tools: `list_files`, `read_file`, `write_file`, `edit_file`, `delete_file`,
  `run_check` (type check and build in the preview container), `add_package` (from an allowed list),
  `db_schema`.
- Each message runs the loop until the build passes or it gives up; errors from the build are fed back
  automatically (up to a few tries, counted in the same credit).
- Streaming to the browser so the customer sees what it's doing ("Adding the product page…").
- Reuses the patterns of the existing Launchpad assistant (`lib/launchpad/ai/`): tool registry, context,
  confirm policy.

### 6.3 Previews

- A **separate builder server** on Google Cloud runs one small Docker container per open project
  (Vite dev server), at `preview-<id>.<preview domain>`.
- Containers sleep after 15 minutes idle and are removed after 24 hours; project files live in our storage,
  not in the container.
- Each preview container: no access to other containers or our private network, CPU/memory limits,
  outgoing network limited to the package registry.
- Server: one Hetzner cloud server (4 CPUs, 8 GB), roughly **€8–15 a month**, created once the preview code is ready. You create the Hetzner account. About 15–25 previews open at once.

### 6.4 Deploy

- Project files become a Launchpad bundle with `saveBundle(..., via: 'ai')` (already exists in
  `lib/launchpad/upload-source.ts`) and deploy through the existing Launchpad flow: domains, SSL, logs,
  backups and metering already work.
- GitHub export reuses the Launchpad GitHub app (`lib/launchpad/github/`).

### 6.5 Data we store

New collections: **Build projects** (owner, name, stack version, current version, linked Launchpad app),
**Build versions** (files snapshot, message that created it), **Build messages** (chat, tokens, cost),
**Credit ledger** (grants, spends, top-ups), **Engineer hours** (who worked, on what, how long).

### 6.6 Mobile apps

- **Starter:** every web app can be installed on a phone (home-screen icon, full screen). Almost no extra cost.
- **Pro and up: real iPhone and Android apps** with React Native + Expo, the same React skills as the web
  stack, so the AI and the back end are shared. One project can have a website and a mobile app using the same
  database.
- **Preview:** the customer scans a QR code and the app opens on their own phone while they chat.
- **Building the store files:** Expo's build service (pay per build, roughly a few dollars each; to be confirmed)
  at first. iPhone builds need a Mac, so a Mac build server of our own comes later if volume grows.
- **Publishing:** under the customer's own Apple Developer account ($99/year, paid by them to Apple) and Google
  Play account ($25 once). The app is theirs, in their name. On the Geeks plan our engineers do the submission
  and handle App Store review feedback.
- **Ownership** is the same as for websites: standard React Native code, download and GitHub from the plan that
  includes it.
- Mobile builds use more AI per message; the staging cost test (4.4) includes mobile apps.

---

## 7. Safety and abuse

- **Must fix first:** the possible shared Docker network between customer apps on the Coolify servers
  (open item from the Dec 2026 review). AI-written apps are untrusted code.
- **Prompt and output checks:** refuse phishing pages (look-alike bank or brand sign-in pages), malware,
  miners and adult content. Reuse and extend `lib/launchpad/abuse.ts`; Haiku classifies prompts that look risky.
- **Before deploy:** scan the files with the same checks; brand look-alike pages need staff review.
- **Report this site** link on Basic `*.remotegeeks.online` sites; staff can suspend from the admin (exists).
- **Rate limits:** per account, per IP, and on sign-up (the honeypot and limits from 72b76de stay). Cost limits
  are in section 4.3.
- Customers never see "Coolify" or internal server names.

---

## 8. Phases

| Phase | What | Rough size |
| --- | --- | --- |
| **0. Ready** | Fix the Docker network isolation; create the builder server (after your OK); choose the preview domain | ~1 week |
| **1. First version** | Prompt box on a hidden staging page, builder screen, Sonnet loop, previews, versions/undo, deploy to `*.remotegeeks.online`, code tab + download code/database on Starter and up (locked on Basic), ownership clause in the Terms, credits + Basic/Starter/Pro/Business in Stripe, $1.99 checkout with card-testing protection, first build checked and repaired (no refund promise), abuse checks, cost dashboard for staff | ~3–4 weeks |
| **2. Business** | Own domain + email in the deploy flow, GitHub export, "Take my app elsewhere", Opus "Pro" mode, Plan mode, "Geek finishes it" order | ~2 weeks |
| **3. Mobile and Geeks** | Installable web apps (Starter), native iPhone + Android apps with QR preview (Pro and up), store publishing, Geeks plan: engineer hours tracking, private chat, request queue for engineers | ~3–4 weeks |
| **4. Grow** | Template gallery ("Coffee shop", "Booking site"), share a preview link, teams, visual click-to-edit | Later |
| **Launch** | The new home page (prompt box first, other services below) is on staging and local now (`lib/build/flags.ts`). Live keeps today's home page until Phase 1 is tested end to end; then set `BUILD_HOME=on` on live | — |

Projects are unlimited on paid plans; live sites are limited instead (Starter 3, Pro 10, Business and Geeks
unlimited with fair use). Apps don't sleep in Phase 1: builder apps are small (about 200 fit on one $98 server).
Sleeping idle apps (Sablier on Traefik) can come later if servers fill up.

Sizes are estimates for planning, not promises.

---

## 9. What I need from you before Phase 0

1. Confirm or change decisions D1–D6.
2. OK to create the builder server (~$98 a month), once Phase 0 starts, and ~$20–40 of API spend for the cost test (4.4).
3. `remotegeeks.online` (already ours, used by Launchpad) for Basic and default app addresses; choose a separate
   subdomain for previews.
4. Final prices, credit amounts and the daily AI budget, once the cost test shows the real cost per message.
5. Geeks plan: the real hourly cost of your engineers, how many engineers can take Geeks customers, and how many
   Geeks customers one engineer can look after (at 5 hours each, about 25–30 per full-time engineer).
6. OK to open an Expo account for mobile builds when Phase 3 starts (pay per build).
