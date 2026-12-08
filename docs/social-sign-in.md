# One-click sign-in: Google, GitHub, LinkedIn

The "Continue with Google / GitHub / LinkedIn" buttons on `/panel/login` and `/panel/signup` stay **hidden until
that provider's variables are set**. You can turn them on one at a time. Nothing changes for anyone until you do.

👤 = steps only you can do: you create the apps, copy the secrets, and paste them into Railway. Claude never sees the
secrets.

## What is set up (8 Dec 2026)

| Provider | Where | State |
| --- | --- | --- |
| Google | Google Cloud project `remotegeeks-launchpad` → Google Auth Platform → client "RemoteGeeks sign-in" (Web). Consent screen "RemoteGeeks", External, **In production** | Done. Redirect URIs: portal, remotegeeks.com, staging |
| GitHub | GitHub App **RemoteGeeks Sign In** (owner @usmanahzaz, github.com/settings/apps/remotegeeks-sign-in). Email addresses: read-only, no repository access, no webhook, any account | Done. Callback URLs: portal, remotegeeks.com, staging. Its keys go in `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` |
| LinkedIn | Not created yet | Button hidden until `LINKEDIN_*` are set |

The Launchpad GitHub App doesn't exist yet. When it's created, keep it separate from sign-in: it needs repository
permissions, and sign-in shouldn't have them.

Both apps cover staging and live, so the live Railway service takes the same values. The client secrets were
created by you and are only in Railway.

## Redirect URLs

Each address the portal is reached on has its own callback. Register **all** of these at each provider (swap
`google` for `github` or `linkedin`):

| Where | Redirect URL |
| --- | --- |
| Live, portal | `https://portal.remotegeeks.com/api/auth/google/callback` |
| Live, main site | `https://remotegeeks.com/api/auth/google/callback` |
| Live, www (only if the panel is ever served there) | `https://www.remotegeeks.com/api/auth/google/callback` |
| Staging | `https://remotegeeks-staging.up.railway.app/api/auth/google/callback` |

The customer always comes back to the address they started on, so the session cookie lands on the right host.

## 👤 Google

1. Open [Google Cloud Console](https://console.cloud.google.com/) and pick (or create) the RemoteGeeks project.
2. **Google Auth Platform → Branding** (the OAuth consent screen):
   - User type: External.
   - App name: RemoteGeeks, a support email, homepage `https://remotegeeks.com`, and the links
     `https://remotegeeks.com/legal/privacy` and `/legal/terms`. Publishing needs the homepage and privacy link.
     A logo would trigger Google's review, so there is none.
   - Authorised domains: `remotegeeks.com` and `remotegeeks-staging.up.railway.app`.
   - Scopes: `openid`, `email`, `profile` only. These need no Google review.
   - **Audience → Publish app**. While it is in "Testing", only listed test users can sign in.
3. **Google Auth Platform → Clients → Create client**:
   - Type: **Web application**.
   - Authorised JavaScript origins: none needed.
   - Authorised redirect URIs: the `/google/callback` URLs above.
4. Copy the **Client ID** and **Client secret** into Railway (below).

You can use one client for live and staging, or a separate one for each.

## 👤 LinkedIn

1. Open [LinkedIn Developers](https://www.linkedin.com/developers/apps) and choose **Create app**. It needs a
   LinkedIn company page for RemoteGeeks.
2. **Products** tab: request **Sign In with LinkedIn using OpenID Connect**. It is approved instantly.
3. **Auth** tab:
   - Under "Authorized redirect URLs for your app", add the `/linkedin/callback` URLs above.
   - Copy the **Client ID** and **Primary Client Secret**.

LinkedIn only lets someone in when it reports their email as verified. Otherwise the customer sees "LinkedIn didn't
confirm your email address" and can use another way in.

## 👤 GitHub

**What we use: a sign-in-only GitHub App** (RemoteGeeks Sign In). A GitHub App allows up to 10 callback URLs, so one
app covers every address. An OAuth App allows only one, so GitHub sign-in started on `remotegeeks.com` would fail.

1. GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**.
2. Name, homepage, and every `/github/callback` URL above as a **Callback URL**.
3. Webhook: untick **Active**.
4. Permissions: only **Account permissions → Email addresses: Read-only**, to read the customer's verified primary
   email. No repository permissions.
5. Where can it be installed: **Any account**, so every GitHub user can sign in.
6. After creating it: **Credentials → New secret**. In Railway, set `GITHUB_OAUTH_CLIENT_ID` to the app's Client ID
   and `GITHUB_OAUTH_CLIENT_SECRET` to the secret.

Alternative: `GITHUB_SIGNIN_USE_APP=true` reuses the Launchpad GitHub App's `GITHUB_APP_CLIENT_ID`/`SECRET` instead.
That app then needs these callback URLs and the email permission too. If both are set, `GITHUB_OAUTH_*` wins.

## 👤 Railway variables

Railway → staging (later live) → app → **Variables**:

| Variable | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from Google |
| `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` | from LinkedIn |
| `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` | from the RemoteGeeks Sign In GitHub App |

Railway redeploys on save, and the button shows up.

To try it on staging: open `/panel/signup`, click a button, and approve on the provider. You should land in the
portal signed in, with "Welcome to RemoteGeeks" and (on a Mac or phone) the Face ID / Touch ID prompt.

## How it behaves

- **New email** (verified by the provider): creates the customer, their organisation and owner membership, already
  verified. Terms acceptance is recorded in the audit log, and the customer lands on `/panel?welcome=new` (or the
  page they were going to, such as a plan checkout).
- **Existing email**: the provider is linked to that account and the customer is signed in. The customer gets an
  email saying a sign-in method was added.
  - If that account never confirmed its email, someone else may have registered it. In that case the old password is
    replaced and any sessions are signed out, so whoever set it can't get in.
- **Unverified provider email**: refused with a clear message. GitHub uses the account's *primary verified* email.
- **Two-step sign-in**: a provider replaces only the password. Accounts with two-step turned on still go to
  `/panel/two-step` for a code or passkey. Our second step stays in force whatever the provider checked.
- **Password reset** removes connected providers, as it already removed passkeys. A reset means the account may have
  been taken over, so every other way in goes too.
- **Settings → Sign-in methods** connects and disconnects providers and lets a social-only account set a first
  password. It never removes the last way in: there must always be a password, passkey or provider left.
- **Passkey prompt**: after signing up or signing in (password or provider) on an account with no passkey, on a device
  with Face ID / Touch ID / Windows Hello, a small card offers "Sign in next time with Face ID". It needs no password
  in the first 15 minutes of a sign-in. "Not now" is remembered on that device.
- **Audit log** actions:
  - `auth.login` (with `via`), `customer.signup` (with `via`).
  - `auth.social_linked`, `auth.social_unlinked`, `auth.social_refused`, `auth.social_failed`,
    `auth.social_ok_two_step`.
  - `auth.password_set`, `auth.social_removed_on_reset`.
- Links are stored in the staff-only **Social logins** collection (Admin → Social logins, and on each customer).
  Only provider + account id + email are kept. Provider tokens are used once and never stored.

## Security notes

- Authorization code flow with `state`, PKCE (S256) and, for Google, an OIDC `nonce`. LinkedIn's web flow has no
  PKCE.
- `state` and the PKCE verifier live in a signed, httpOnly, 10-minute, one-use cookie scoped to `/api/auth`.
- The button is a POST with an Origin check, rate limited to 60 starts per 10 minutes per IP.
- The Content-Security-Policy `form-action` now names `accounts.google.com`, `github.com` and `www.linkedin.com`.
  Browsers apply it to the form's redirect, so without it the buttons would do nothing.

## Local development

```bash
npx tsx scripts/dev/mock-oauth.ts
SOCIAL_SIGNIN_MOCK_URL=http://mock.localhost:3099 npm run dev
```

All three buttons then go to a local stand-in where you type the account to sign in as. The setting is ignored in
production.
