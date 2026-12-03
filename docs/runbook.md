# Operations runbook

Day-to-day running of the ERP on Vercel (Hobby) + Supabase (Free). Architecture and decisions: [`super.md`](../super.md).

- [Deploying a change](#deploying-a-change)
- [Environment variables](#environment-variables)
- [Monitoring](#monitoring)
- [Backups](#backups)
- [Restore a backup](#restore-a-backup)
- [Rotating secrets](#rotating-secrets)
- [Common admin tasks](#common-admin-tasks)
- [Incidents](#incidents)

## Deploying a change

Always **database first, then app** — every migration is written so the previous app version keeps working.

```bash
cd backend
npx supabase migration list --remote   # what is pending
npx supabase db push --remote          # apply
cd ..
git push                               # Vercel builds and deploys main
```

CI (GitHub Actions) runs lint, typecheck, unit tests, all pgTAP tests (incl. the security sweep) and the full Playwright
suite on every push. Don't merge a red build.

## Environment variables

Set in Vercel → Project → Settings → Environment Variables (Production), then **Redeploy**.

| Name                                   | Where it comes from                                         | Notes                                 |
| -------------------------------------- | ----------------------------------------------------------- | ------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase → Project Settings → API                           | public                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys → Publishable key                       | public; RLS protects data             |
| `NEXT_PUBLIC_SITE_URL`                 | `https://erp.darsbrothers.com`                              | used in email links                   |
| `SUPABASE_SERVICE_ROLE_KEY`            | Supabase → API Keys → Secret key                            | **server only**; never `NEXT_PUBLIC_` |
| `RESEND_API_KEY`                       | Resend → API Keys (sending access, `mail.darsbrothers.com`) | server only                           |
| `EMAIL_FROM`                           | e.g. `Al-Noor Invoices <invoices@mail.darsbrothers.com>`    | domain must be verified in Resend     |

Never set `RESEND_API_URL`, `FBR_API_BASE_URL` or `AUTH_RATE_LIMIT_MULTIPLIER` in production — they exist for tests.

## Monitoring

All free:

1. **Uptime** — create a free [UptimeRobot](https://uptimerobot.com) HTTP monitor on
   `https://erp.darsbrothers.com/api/health` (every 5 min, alert by email). It returns `200 {"status":"ok"}` when the app
   and Supabase answer, `503` otherwise.
2. **Errors** — Vercel → Project → Logs. Useful searches:
   - `client.error` — crashes in users' browsers (message, stack, page, reference number)
   - `"level":"error"` — server errors; the "Reference: 123…" a user sees is the `digest` in the log
   - `csp.violation` — the browser blocked a script; investigate any that isn't from a browser extension
   - `rate_limited` — repeated sign-in attempts
     Hobby keeps logs for a short time; check after any user report.
3. **Database** — Supabase → Reports (CPU, disk, connections) and Advisors (security/performance lints). Free tier pauses
   a project after 7 days without activity; the nightly backup job keeps it active.

## Backups

`.github/workflows/backup.yml` runs nightly (01:17 UTC) and on demand (Actions → Database backup → Run workflow). It saves
`roles.sql`, `schema.sql` and `data.sql` as a `.tar.gz` artifact kept for **30 days**.

Setup (once): GitHub → repo → Settings → Secrets and variables → Actions → New secret `SUPABASE_DB_URL` = Supabase →
Connect → **Session pooler** URI (with the database password).

Keep an off-site copy monthly: download the latest artifact and store it somewhere private (e.g. an encrypted drive).
Storage files (logos) are not in the dump; they are small and can be re-uploaded.

## Restore a backup

**Rehearse this** — `scripts/restore-drill.sh` proves the procedure end to end (dump → fresh database → every table's row
count, money totals, policies, functions, triggers and tenant isolation compared). Last drill: Phase 8, 60k invoices,
577 MB, all 31 tables matched, 35 s.

To restore production into a **new** Supabase project (never over a live one):

1. Create a new Supabase project (same region). Enable the same extensions it needs: `citext`, `pgcrypto`, `btree_gist`
   (Database → Extensions).
2. Download and unpack the backup artifact.
3. Restore (connection string from the new project → Connect → Session pooler):

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --dbname "postgresql://postgres.<new-ref>:<password>@<host>:5432/postgres"
   ```

4. Check: `npx supabase migration list --db-url <new url>` lists all migrations as applied; sign in with a known
   account; open Monthly records and compare a closed month's figures with its snapshot.
5. Point Vercel's `NEXT_PUBLIC_SUPABASE_URL`, publishable key and secret key at the new project; re-add Auth settings
   (Site URL, redirect URLs, SMTP via Resend, email templates); redeploy.

## Rotating secrets

| Secret              | How                                                                                     | Impact                               |
| ------------------- | --------------------------------------------------------------------------------------- | ------------------------------------ |
| Supabase secret key | Supabase → API Keys → create new secret key → update Vercel → redeploy → delete old key | none if done in that order           |
| Resend API key      | Resend → API Keys → create → update Vercel → redeploy → revoke old                      | invoice emails pause during redeploy |
| FBR token           | App → Settings → FBR e-invoicing → paste new token (old one is overwritten)             | none                                 |
| Database password   | Supabase → Database → Reset password → update `SUPABASE_DB_URL` GitHub secret           | backups fail until updated           |

If a secret leaked: rotate first, then check Activity (who changed what) and Vercel logs for the period.

## Common admin tasks

- **Make someone a platform admin** (Supabase → SQL editor):
  `insert into public.platform_admins (user_id) select id from auth.users where email = 'you@example.com';`
- **Create an organization for a customer** — they sign up first; then `/admin` → Create an organization.
- **Suspend / reactivate a tenant** — `/admin` → Organizations → Suspend. Members see a "suspended" page; nothing is deleted.
- **Change limits** — `/admin` → Plans. Exactly one plan is the default for new sign-ups.
- **Close a month** — Monthly records → Close (owner/admin, after the month ends). Reopen needs a reason (logged).
- **Enable FBR e-invoicing** — follow the go-live checklist in `super.md` §12 and the readiness list in
  Settings → FBR e-invoicing. Currently **off by owner's decision**.

## Incidents

1. **Site down** — check `/api/health`. `supabase: down` → Supabase status page / project paused (Free tier: resume from
   the dashboard). App 5xx → Vercel → Deployments → _Promote_ the previous good deployment (instant rollback).
2. **Bad migration** — migrations are forward-only. Write a new migration that fixes it; if data was damaged, restore the
   last backup into a new project and copy the affected rows back.
3. **Suspected data leak between tenants** — suspend the affected organizations from `/admin`, rotate keys, run
   `pnpm db:test` (the security sweep `170_security` and isolation tests), check Activity and Vercel logs.
4. **User locked out** — Supabase → Authentication → Users → send a password reset (or confirm their email).
