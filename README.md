# RemoteGeeks

Website, CMS and customer panel in one Next.js 16 + Payload 3 app, on PostgreSQL.

| Area | URL | Who |
| --- | --- | --- |
| Website | http://localhost:3000 | Everyone |
| Customer panel | http://localhost:3000/panel | Customers (sign up at `/panel/signup`) |
| Staff admin + CMS | http://localhost:3000/admin | Staff (first visit creates the **owner** account) |
| Dev email inbox | http://localhost:8025 | Mailpit catches every email sent in development |

## Run it

Needs Node 22+ and Docker Desktop.

```bash
npm install
cp .env.example .env      # fill in POSTGRES_PASSWORD, PAYLOAD_SECRET, ENCRYPTION_KEY
npm run db:up             # Postgres + Mailpit containers
npm run seed              # first time: loads website content + images into the CMS
npm run dev
```

## Project map

| Path | What it is |
| --- | --- |
| `app/(frontend)` | Marketing website |
| `app/(panel)/panel` | Customer panel: `(auth)` sign-in screens, `(app)` signed-in pages |
| `app/(payload)` | Payload admin + REST/GraphQL API (generated files) |
| `content/*.ts` | Default website content; also defines the CMS page forms (`lib/cms/schema.ts`) |
| `cms/collections` | Data model: Customers, Organisations, Memberships, Users (staff), Media, Contact messages, Audit log |
| `cms/access.ts` | Who can do what (staff roles, customer ownership rules) |
| `cms/audit.ts` | Audit-log helper and hooks |
| `cms/emails.ts` | Transactional email templates |
| `lib/panel/` | Panel session handling and server actions (sign-up, login, reset, settings) |
| `lib/crypto.ts` | AES-256-GCM encryption for secrets at rest |
| `migrations/` | Database migrations for production |
| `docs/panel-plan.md` | The full panel plan and milestones |

## Accounts & roles

- **Staff** (`users`, sign in at `/admin`): `owner` · `admin` · `support` · `billing` · `content`.
  The first account created is the owner. Content staff can edit website pages only.
- **Customers** (`customers`, sign in at `/panel`): must confirm their email before signing in.
  Each sign-up creates an **organisation** and an `owner` membership. Customers can only ever see
  their own profile, organisations and memberships.
- Staff and customer sessions share one cookie, so a browser is signed in as one or the other at a time.

## Database changes

Development syncs the schema automatically. Before deploying a schema change:

```bash
npm run migrate:create -- my_change   # writes a file to /migrations — commit it
```

Production deploys run `npm run deploy:build` (applies migrations, then builds).

## Content

- Saving a page in the admin re-renders it straight away.
- `npm run seed -- --force` resets every page to the defaults in `content/` (overwrites CMS edits).
- `npx tsx --env-file=.env scripts/check-content.ts` checks CMS content still matches the defaults after a fresh seed.

## Production checklist (milestone 9 covers the rest)

- Real SMTP or an email API in `SMTP_*` / `EMAIL_FROM_*`
- `NEXT_PUBLIC_SERVER_URL` set to the public URL (used in email links)
- Strong unique `PAYLOAD_SECRET` and `ENCRYPTION_KEY` (never change the encryption key once data exists)
- Uploaded files (`media/`) on persistent or object storage
