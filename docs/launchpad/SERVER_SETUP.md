# Launchpad server setup (Google Cloud + Coolify)

Step-by-step guide to take Launchpad from simulated deploys to real hosting. **You** do the steps marked
👤 (accounts, payments, passwords, keys: they stay yours). Steps marked 🤖 are done by Claude in the code
or in Railway. Do everything on **staging first**; live is switched on only after an end-to-end test.

Layout:

```
                         ┌──────────────────────────────┐
 portal.remotegeeks.com ─┤ Coolify control server        │  ops.remotegeeks.com
 (Railway, our app)  API │ e2-medium · Ubuntu 24.04      │  (dashboard + API, no customer apps)
                         └──────────────┬───────────────┘
                                        │ SSH (private network only)
                         ┌──────────────▼───────────────┐
 *.remotegeeks.online ───┤ App server                    │  customer apps: build + run
 + customer domains      │ e2-standard-4 · Ubuntu 24.04  │  Traefik, Let's Encrypt HTTPS
                         └──────────────────────────────┘
```

Rough cost (on-demand, us-central1): control ≈ $25/mo, app server ≈ $100/mo, disks ≈ $15/mo, two static
IPs ≈ $7/mo. More app servers (also on AWS or Azure) can be added later from Coolify.

---

## Phase 1: Google Cloud (👤, about 30 minutes)

1. **Project and billing.** In the Google Cloud console create a project, e.g. `remotegeeks-launchpad`,
   link a billing account, and enable the **Compute Engine API**.
2. **Region.** Pick one close to most customers (e.g. `us-east1` for the US, `europe-west2` for the UK).
   Put both servers in the **same region and zone**.
3. **Two static IP addresses.** VPC network → IP addresses → *Reserve external static address* (×2):
   `lp-control-ip` and `lp-app-ip`, same region.
4. **Control server.** Compute Engine → Create instance:
   - Name `lp-control`, machine type **e2-medium** (2 vCPU, 4 GB)
   - Boot disk **Ubuntu 24.04 LTS (x86/64)**, **40 GB balanced**
   - Networking → network tags `lp-control`; external IP → `lp-control-ip`
   - Tick *Allow HTTP* and *Allow HTTPS*
5. **App server.** Create instance:
   - Name `lp-app-1`, machine type **e2-standard-4** (4 vCPU, 16 GB)
   - Boot disk **Ubuntu 24.04 LTS**, **100 GB balanced**
   - Network tags `lp-app`; external IP → `lp-app-ip`; tick *Allow HTTP* and *Allow HTTPS*
6. **Firewall rules** (VPC network → Firewall → Create rule):

   | Name | Targets (tag) | Source | Ports |
   | --- | --- | --- | --- |
   | `lp-control-setup` | `lp-control` | **your own IP** /32 (whatismyip) | tcp:8000,6001,6002 |
   | `lp-app-from-control` | `lp-app` | `lp-control`'s **internal** IP /32 | tcp:22 |

   HTTP/HTTPS (80, 443) are already open by the ticks above. Leave the default SSH rule for now (it's
   tightened in Phase 6).
7. Send Claude the two **external IPs** and the app server's **internal IP** (they're not secret).

## Phase 2: DNS (👤, about 15 minutes + nameserver wait)

1. **Move `remotegeeks.online` to Cloudflare.** Cloudflare → Add a site → `remotegeeks.online` → Free plan.
   Cloudflare shows two nameservers; at **GoDaddy** → the domain → Nameservers → *Change* → enter them.
   (It's parked today, so nothing breaks.)
2. In the **`remotegeeks.online`** zone add (both **DNS only**, grey cloud):
   - `*` → A → **app server IP**
   - `remotegeeks.online` (`@`) → A → app server IP (optional; we'll redirect it to remotegeeks.com/launchpad)
3. In the **`remotegeeks.com`** zone add (**DNS only**):
   - `ops` → A → **control server IP** (34.31.175.61)

   Coolify lives on `remotegeeks.com`, not on `remotegeeks.online`, so customer apps can never share
   cookies or a wildcard with the control panel.

🤖 Claude then checks the records from outside, and the admin dashboard's wildcard check turns green.

## Phase 3: Install Coolify on the control server (👤, about 15 minutes)

1. Compute Engine → `lp-control` → **SSH** (opens a terminal in the browser). Run:

   ```bash
   curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash -s 4.7.10
   ```

   This installs Docker and **Coolify v4.7.10**, the exact version Launchpad's code is tested against.
2. Open `http://<control IP>:8000` **straight away** and create the admin account. Use your own email and a
   strong password from your password manager. The first person to open it becomes the admin, so don't wait.
3. Coolify → **Settings**:
   - *Instance domain* → `https://ops.remotegeeks.com`, then save. HTTPS comes from Let's Encrypt; give
     it a minute, then use that address from now on.
   - Turn **off** *Registration allowed*.
   - Turn **on** *API access*.
4. Your profile → turn on **two-factor authentication**.

## Phase 4: Connect the app server (👤, about 10 minutes)

1. Coolify → **Keys & Tokens → Private keys → Add** → *Generate new ED25519 key*, name `lp-app`. Copy its
   **public** key (starts `ssh-ed25519`). The private half stays inside Coolify.
2. Compute Engine → `lp-app-1` → **SSH**, then run (paste the public key between the quotes):

   ```bash
   echo 'ssh-ed25519 AAAA…paste…' | sudo tee -a /root/.ssh/authorized_keys
   ```

   ```bash
   sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin prohibit-password/' /etc/ssh/sshd_config && sudo systemctl restart ssh
   ```

   Root can then log in **only with that key**, never with a password.
3. Coolify → **Servers → Add**:
   - Name `lp-app-1`
   - IP: the app server's **internal** IP (10.x.x.x); user `root`, port 22, key `lp-app`
   - Save → **Validate & install**. Coolify installs Docker and its proxy (Traefik).
4. On that server's page:
   - *Wildcard domain* → `https://remotegeeks.online`
   - Docker cleanup threshold → 80 %
5. Send Claude the server's **UUID** (shown in its URL in Coolify). It's not secret.

## Phase 5: GitHub App and API keys (👤 + 🤖)

🤖 Built: the real GitHub connection. It covers:
- the install flow, verified through the customer's own GitHub sign-in;
- repository and branch listing and detection;
- push webhooks that deploy through Launchpad's rules;
- a Coolify GitHub source per customer installation, created automatically.

Preview deployments for pull requests are wired up during the Phase 6 test against the real Coolify.

👤 Create **two** GitHub Apps (GitHub → your organisation → Settings → Developer settings → GitHub Apps →
New): one for live, one for staging. Settings for each:

| Setting | Live | Staging |
| --- | --- | --- |
| Name | `RemoteGeeks Launchpad` | `RemoteGeeks Launchpad (staging)` |
| Homepage URL | `https://www.remotegeeks.com/launchpad` | same |
| Callback URL | `https://portal.remotegeeks.com/api/launchpad/github/callback` | `https://remotegeeks-staging.up.railway.app/api/launchpad/github/callback` |
| Request user authorization (OAuth) during installation | ✓ (required: it proves the customer's GitHub account owns the installation) | ✓ |
| Setup URL | leave empty (the callback above is used) | same |
| Expire user authorization tokens | ✓ (default) | ✓ |
| Webhook URL | `https://portal.remotegeeks.com/api/launchpad/github/webhook` | `https://remotegeeks-staging.up.railway.app/api/launchpad/github/webhook` |
| Webhook secret | a new random value (`openssl rand -hex 32`) | a different one |
| Repository permissions | Contents: **Read** · Metadata: **Read** · Pull requests: **Read** · Commit statuses: **Read & write** | same |
| Subscribe to events | **Push**, **Pull request** | same |
| Where can it be installed | **Any account** | Only this account (fine for testing) |

After creating each app: note the **App ID**, **Client ID** and **app slug** (from its public URL).
Generate a **client secret** and a **private key** (downloads a `.pem`).

👤 Put the secrets in **Railway → staging → app → Variables** yourself (Claude never sees them):

| Variable | Value |
| --- | --- |
| `GITHUB_APP_ID` | App ID |
| `GITHUB_APP_SLUG` | app slug |
| `GITHUB_APP_CLIENT_ID` | Client ID |
| `GITHUB_APP_CLIENT_SECRET` | client secret |
| `GITHUB_APP_PRIVATE_KEY` | contents of the `.pem` |
| `GITHUB_APP_WEBHOOK_SECRET` | webhook secret |
| `COOLIFY_API_TOKEN` | Coolify → Keys & Tokens → API tokens → *Create*, name `launchpad-staging`, permissions **read, write, deploy, delete, read:sensitive** (Coolify 4.7 checks delete separately, and only returns build logs to tokens with read:sensitive; leave root off) |
| `LAUNCHPAD_COOLIFY_WEBHOOK_SECRET` | a new random value (`openssl rand -hex 24`) |

👤 Also add the staging app's `.pem` to Coolify (Keys & Tokens → Private keys → Add → paste), name it
`github-staging`, and send Claude its **UUID**.

🤖 Claude sets the non-secret variables on staging:
- `COOLIFY_API_URL=https://ops.remotegeeks.com`
- `COOLIFY_SERVER_UUID`
- `COOLIFY_GITHUB_KEY_UUID`
- `COOLIFY_ENVIRONMENT=staging`
- `LAUNCHPAD_APP_SERVER_IP`

👤 Coolify → Notifications → Webhook:
- URL `https://remotegeeks-staging.up.railway.app/api/launchpad/coolify/webhook?secret=<the value above>`
- Events: deployments.

## Phase 6: Test on staging, then go live (🤖 + 👤)

1. 🤖 Run the live Coolify contract suite against the real server. It creates and deletes throwaway
   resources only.
2. 🤖 Switch staging to `DEPLOYMENT_PROVIDER=coolify`. 👤 Connect a GitHub account in the staging portal and
   deploy a real repository. 🤖 Check build logs, the live URL with HTTPS, a custom domain, rollback,
   stop/start, a database, and a push that auto-deploys.
3. ✅ Tighten SSH (done 2026-12-02):
   - Deleted `default-allow-ssh` (SSH from the whole internet) and `default-allow-rdp`.
   - Added `lp-ssh-iap`: targets `lp-control,lp-app`, source `35.235.240.0/20` (Google IAP), tcp:22.
   - `default-allow-internal` stays: Coolify reaches `lp-app-1` over the private network (10.128.0.0/9).
   - To get a shell now, use Cloud Shell: `gcloud compute ssh lp-app-1 --zone=us-central1-a --tunnel-through-iap`.
     The console's plain **SSH** button may hang, because it connects from a wider Google range.
   - `lp-control-setup` (port 8000) was already deleted once `https://ops.remotegeeks.com` worked.
4. 👤 Live: repeat Phase 5 with the **live** GitHub App, a `launchpad-live` API token and
   `COOLIFY_ENVIRONMENT=production`. 🤖 Switch live to `DEPLOYMENT_PROVIDER=coolify`. Launchpad plans can then
   be bought on the live site automatically (they show "open soon" until this switch).
5. 👤 Later:
   - Submit `remotegeeks.online` to the Public Suffix List (DOMAINS.md).
   - Turn on Coolify's instance backups (Settings → Backup, S3-compatible: a Google Cloud Storage bucket
     with HMAC keys works).
