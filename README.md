# Digital Invoicing & Inventory ERP

Multi-tenant invoicing, inventory and tax-compliance web app built with **Next.js 15**,
**Supabase** (Postgres + RLS) and **TypeScript**. Runs entirely on the **Vercel Hobby** and
**Supabase Free** tiers.

> Architecture, conventions, decisions and status live in [`super.md`](./super.md). Running it in production
> (deploys, monitoring, backups, restore, secrets, incidents): [`docs/runbook.md`](./docs/runbook.md).

## Contents

- [Prerequisites](#prerequisites)
- [Local development](#local-development)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Deploying (free)](#deploying-free)
- [Free-tier limits and how to live with them](#free-tier-limits-and-how-to-live-with-them)
- [Backups](#backups)
- [Project layout](#project-layout)

## Prerequisites

| Tool           | Version                  | Notes                                                    |
| -------------- | ------------------------ | -------------------------------------------------------- |
| Node.js        | ≥ 20.18 (22 recommended) | `.nvmrc` pins 22                                         |
| pnpm           | 10.x                     | `corepack enable` picks up the pinned version            |
| Docker Desktop | recent                   | Required for the local Supabase stack (`supabase start`) |
| Git            | any                      |                                                          |

The Supabase CLI is installed as a dev dependency of `backend/`, so there's no global install.

## Local development

```bash
# 1. Install dependencies (also installs Git hooks via Husky)
corepack enable
pnpm install

# 2. Start Supabase locally (Postgres, Auth, Storage, Mailpit). Applies migrations + seed.
pnpm db:start

# 3. Configure the frontend
cp frontend/.env.example frontend/.env.local
#    Fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY from:
pnpm --filter backend db:status

# 4. Generate DB types from the running database
pnpm db:types

# 5. Run the app
pnpm dev            # http://localhost:3000
```

**Demo accounts** (seeded, password `Password123!`):

| Email                  | Role in "Al-Noor Petroleum" (`/demo`)  |
| ---------------------- | -------------------------------------- |
| `owner@demo.test`      | owner (also viewer of "Rival Traders") |
| `admin@demo.test`      | admin                                  |
| `accountant@demo.test` | accountant                             |
| `sales@demo.test`      | sales                                  |
| `inventory@demo.test`  | inventory                              |
| `viewer@demo.test`     | viewer                                 |
| `other@demo.test`      | owner of "Rival Traders" (`/rival`)    |
| `superadmin@demo.test` | platform admin (`/admin`)              |

The demo org also has ~20 chemicals (toluene, kerosene, caustic soda…) with drum/bag/IBC packaging, opening stock, HS
codes, customers and suppliers. **HS codes and rates in the seed are illustrative** — verify against current tariffs.

Emails sent locally (confirmations, magic links, invites) appear in **Mailpit** at the URL shown
by `pnpm --filter backend db:status` (usually http://127.0.0.1:54324).

**Importing your product list:** Products → Import → download the Excel template (or use your own file; common headers
such as "Item Code", "Product Name", "UOM", "Cost Price", "Opening Stock" are recognised). Add your HS codes in Master data
first.

**Tax rules:** each new organization starts with Sales Tax (your onboarding rate), 0% for zero-rated and exempt items,
Further Tax for unregistered buyers, and a Petroleum Levy type without a rate. Open **Tax rules** to add your HS-code or
product-specific rates and the current per-liter levies, and use the calculator to check a line before invoicing.

Useful commands:

```bash
pnpm lint | pnpm typecheck | pnpm test   # all workspaces
pnpm db:reset                            # rebuild the local DB from migrations + seed
pnpm db:test                             # pgTAP tests (RLS, roles, numbering, audit)
pnpm format                              # Prettier
```

On Windows, run the commands in PowerShell or Git Bash. `scripts/db-test-local.sh` needs Bash and
a local Postgres install. It's only for machines without Docker.

## Environment variables

| Name                                   | Required | Exposed to browser | Purpose                                                                                         |
| -------------------------------------- | -------- | ------------------ | ----------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | yes      | yes                | Supabase API URL                                                                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | yes      | yes                | Publishable key (`sb_publishable_…`) or legacy anon key. Safe in the browser: RLS protects data |
| `NEXT_PUBLIC_SITE_URL`                 | yes      | yes                | Public URL of the app, used in email links                                                      |
| `SUPABASE_SERVICE_ROLE_KEY`            | no       | **never**          | Lets the app send invitation emails. Without it, admins get a link to share manually            |

Variables are validated at startup (`frontend/src/lib/env.ts`). **Never** prefix the service-role
key with `NEXT_PUBLIC_`.

## Testing

| Layer         | Tool       | Command                    | Notes                                                                                               |
| ------------- | ---------- | -------------------------- | --------------------------------------------------------------------------------------------------- |
| Unit          | Vitest     | `pnpm test`                | `packages/shared` + `frontend`                                                                      |
| Database      | pgTAP      | `pnpm db:test`             | Tenant isolation, roles, numbering, tax parity, posting, payments, reports, closing, security sweep |
| End-to-end    | Playwright | `pnpm test:e2e`            | Needs `pnpm db:start` (seeded). Run `pnpm --filter frontend exec playwright install chromium` once  |
| Accessibility | axe-core   | (in e2e)                   | WCAG 2.1 A/AA scan of 25 screens in light and dark mode                                             |
| Restore drill | bash       | `scripts/restore-drill.sh` | Dump → fresh Postgres → compares every table; see the runbook                                       |

The e2e suite needs the mock FBR/email server (`node frontend/tests/e2e/mock-services.mjs`) and these app env vars:
`AUTH_RATE_LIMIT_MULTIPLIER=5 RESEND_API_KEY=re_test EMAIL_FROM="Test <t@example.test>" RESEND_API_URL=http://127.0.0.1:4010
FBR_API_BASE_URL=http://127.0.0.1:4010` (CI sets them).

CI (`.github/workflows/ci.yml`) runs **quality** (format, lint, typecheck, unit tests, build),
**database** (migrations + pgTAP on a real Supabase stack) and **e2e** on every push and PR.

## Deploying (free)

### 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com) (Free plan). Pick the region nearest
   your users. Save the database password.
2. Link and push the schema from your machine:
   ```bash
   cd backend
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <your-project-ref>
   pnpm exec supabase db push --remote          # applies migrations/ (NOT seed.sql)
   ```
   > Supabase CLI v3 targets the **local** database by default. Pass `--remote` for the hosted project.
3. **Auth → URL Configuration**
   - Site URL: `https://<your-app>.vercel.app`
   - Redirect URLs: `https://<your-app>.vercel.app/**` (plus `http://localhost:3000/**` for dev)
4. **Auth → Email Templates.** Paste the templates from `backend/supabase/templates/`
   (Confirm signup, Magic link, Reset password, Invite user, Change email). They send users to
   `/auth/confirm` with a token hash, which works across browsers and devices.
5. **Auth → Providers → Email.** Keep "Confirm email" on. Under Auth settings, set the minimum
   password length to 10 and require letters and digits, to match the app.
6. **Auth → SMTP.** Configure a custom SMTP provider. The built-in sender only delivers to your
   project's team members and is limited to a few emails per hour. Free options include Resend
   (3,000/month) and Brevo (300/day).
7. **Make yourself platform admin** (SQL editor, after signing up in the deployed app):
   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```
8. Edge Functions (from Phase 4): `pnpm --filter backend functions:deploy`.

### 2. Vercel

1. Import the GitHub repository in Vercel.
2. **Root Directory:** `frontend`. Framework preset: Next.js. Vercel detects pnpm from the lockfile.
   Under "Build & Development Settings", enable "Include files outside the root directory"
   so `packages/shared` is available.
3. Environment variables (Production and Preview): the four in the table above. Get the values
   from Supabase → Project Settings → API Keys.
4. Deploy. Set `NEXT_PUBLIC_SITE_URL` to the final domain and make sure it's listed in the
   Supabase Redirect URLs.

### 3. After each schema change (e.g. deploying a new phase)

Push migrations **before** (or together with) the frontend deploy:

```bash
pnpm --filter backend db:push       # supabase db push --remote
pnpm --filter backend db:types:remote   # or pnpm db:types against local
```

## Free-tier limits and how to live with them

| Limit (at time of writing)                                          | Mitigation                                                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Supabase Free projects **pause after ~7 days of inactivity**        | Restore from the dashboard (data is kept). For a live product, any regular traffic keeps it awake              |
| 500 MB database, 1 GB storage, 5 GB egress / month                  | Reports are SQL views (no bulk downloads), logos are capped at 1 MB, and old audit logs can be archived        |
| No point-in-time recovery or automatic downloadable backups on Free | Nightly `backup.yml` workflow (below)                                                                          |
| Built-in email sender is restricted                                 | Custom SMTP (see above)                                                                                        |
| Vercel Hobby is for **non-commercial** use                          | When you start charging tenants, move to Vercel Pro or self-host the Next.js app (it's a standard Node server) |
| Serverless function time limits                                     | Heavy jobs (PDF email, month close) run as Supabase Edge Functions                                             |

Check the current limits on the Supabase and Vercel pricing pages. They change.

## Backups

`.github/workflows/backup.yml` runs nightly (and on demand). It runs `supabase db dump` for roles,
schema and data, and stores the result as a workflow artifact for 30 days.

1. Supabase → **Connect** → copy the **Session pooler** connection string (with your DB password).
2. GitHub → Settings → Secrets and variables → Actions → add `SUPABASE_DB_URL`.
3. To restore into a fresh project, follow [`docs/runbook.md` → Restore a backup](./docs/runbook.md#restore-a-backup)
   (it uses `SET session_replication_role = replica` for the data step). The procedure is rehearsed by
   `scripts/restore-drill.sh`.

Download artifacts regularly if you need longer retention.

## Project layout

```
frontend/          Next.js app (Vercel root)
backend/           Supabase project: migrations, RLS, functions, seed, pgTAP tests
packages/shared/   Zod schemas, roles, money and rounding, (Phase 3) tax engine
scripts/           Helper scripts
super.md           Living project context (read this first)
```

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
(enforced by commitlint), e.g. `feat(sales): post invoice atomically`.
