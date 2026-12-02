# super.md — Living Project Context

> Single source of truth for anyone (human or AI) picking up this project.
> Update at the end of every phase and after every significant change.

**Last updated:** 2026-12-02 · **Current phase:** 1 — Foundation ✅ (awaiting approval for Phase 2)

---

## 1. Project overview and goals

A production-grade, **multi-tenant Digital Invoicing & Inventory ERP** that can be sold to many
businesses (tenants). Each tenant manages its own products and inventory (HS codes, rates,
packaging units), customers and suppliers, sales and purchase invoices with automatic sales tax,
further tax and other taxes, vehicles and fuel/liquid deliveries with per-liter tax, tax reports,
analytics dashboards and month-wise closable ledgers.

Non-negotiables:

- **Tenant isolation** enforced by Postgres Row Level Security (RLS) and proven by tests.
- **Money correctness:** `numeric` in the DB, `decimal.js` in TypeScript, never JS floats.
- **Atomic business operations** (posting, numbering, stock) live in Postgres functions.
- **Free-tier hosting only:** Vercel Hobby + Supabase Free.

## 2. Tech stack and why

| Layer        | Choice                                                                                     | Why                                                                  |
| ------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Frontend     | Next.js 15.5 (App Router), React 19, TypeScript 5.9 strict                                 | RSC + Server Actions keep secrets server-side; Vercel free hosting   |
| UI           | Tailwind CSS v4, shadcn/ui-style components on `radix-ui`, lucide                          | Accessible primitives, owned code (no runtime UI dependency lock-in) |
| Forms        | React Hook Form + Zod 4 (schemas in `packages/shared`)                                     | Same schema validates on client and server                           |
| Data         | Server Components + Server Actions; TanStack Query/Table (lists)                           | Server-first; client cache only where interactivity needs it         |
| Backend / DB | Supabase: Postgres 17, Auth, RLS, Storage, Edge Functions                                  | Free tier, RLS as the primary security boundary                      |
| DB access    | `@supabase/ssr` + `supabase-js` with generated types                                       | Typed queries; user JWT forwarded so RLS always applies              |
| Money        | `decimal.js` (TS), `numeric(18,4)` (DB)                                                    | Exact decimal arithmetic                                             |
| Testing      | Vitest + Testing Library, Playwright, pgTAP                                                | Unit, e2e and database-level (RLS) coverage                          |
| Quality      | ESLint 9 (typescript-eslint strict-type-checked), Prettier, Husky, lint-staged, commitlint | Consistent code, conventional commits                                |
| CI           | GitHub Actions: quality → database (pgTAP) → e2e; nightly backup                           | Every push verified; free backups                                    |
| Package mgr  | pnpm 10 workspaces                                                                         | Fast, strict, monorepo-native                                        |

Version pins (deliberate): TypeScript `~5.9` (typescript-eslint does not yet support TS 7),
ESLint `^9` (eslint-config-next 15 requires ≤9), Next `~15.5` (as specified; 16 is available).

## 3. Folder structure

```
/
├── super.md · README.md · package.json · pnpm-workspace.yaml · tsconfig.base.json
├── .github/workflows/{ci.yml, backup.yml}
├── .husky/{pre-commit, commit-msg} · commitlint.config.cjs · .prettierrc.json
├── scripts/db-test-local.sh          # migrations + pgTAP on plain Postgres (no Docker)
├── packages/shared/                  # @erp/shared — used by frontend (and Edge Functions later)
│   ├── src/{result,errors,roles,money,constants,fiscal}.ts
│   ├── src/schemas/{common,auth,organization,invitation}.ts
│   └── tests/                        # vitest
├── backend/                          # Supabase project (run CLI from here)
│   ├── supabase/config.jsonc         # CLI v3 format (replaces config.toml)
│   ├── supabase/migrations/          # 2026120200000N_*.sql
│   ├── supabase/templates/           # auth email templates (token-hash links)
│   ├── supabase/tests/               # pgTAP (*.test.sql) — run by `supabase test db`
│   ├── supabase/functions/           # Edge Functions (Phase 4+)
│   ├── supabase/seed.sql
│   └── tests/support/supabase_stub.sql  # auth/storage stub for Docker-less test runs only
└── frontend/                         # Next.js app (Vercel root directory)
    ├── src/middleware.ts             # session refresh + route gating
    ├── src/app/                      # (auth)/…, (dashboard)/[orgSlug]/…, auth/*, onboarding, admin
    ├── src/components/{ui,shared}/   # primitives / app shell, org context, forms
    ├── src/features/<module>/        # actions.ts · queries.ts · schemas.ts · components/
    ├── src/lib/                      # supabase clients, env, auth guards, safe-action, routes, modules
    ├── src/types/database.ts         # generated — do not edit
    └── tests/{unit,e2e}/
```

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React Client Components<br/>RHF + Zod · TanStack Query]
  end
  subgraph Vercel["Vercel (Next.js 15)"]
    MW[middleware.ts<br/>session refresh · route gate]
    RSC[Server Components<br/>requireOrg()]
    SA[Server Actions<br/>Zod → Result&lt;T, AppError&gt;]
  end
  subgraph Supabase
    AUTH[Auth<br/>email+password · magic link]
    PG[(Postgres<br/>RLS · RPC · triggers · audit)]
    ST[Storage<br/>org-assets bucket]
    EF[Edge Functions<br/>PDF email · month close]
  end
  UI -- fetch / actions --> MW --> RSC & SA
  RSC -- user JWT --> PG
  SA -- user JWT --> PG
  SA -- user JWT --> ST
  SA -. service role (invite email only) .-> AUTH
  UI -- signed URLs --> ST
  AUTH -- token-hash emails --> UI
  EF --> PG
```

Request rules:

1. Middleware refreshes the session cookie and redirects anonymous users to `/login?next=…`.
   It is **not** the security boundary.
2. Every Server Action re-validates the JWT (`supabase.auth.getUser()`) and re-validates input
   with Zod (`lib/safe-action.ts`: `publicAction` / `authedAction` / `orgAction`).
3. All tenant data access uses the **user's** JWT, so RLS applies. The service-role client
   (`lib/supabase/admin.ts`) is server-only and used solely for `auth.admin.inviteUserByEmail`.
4. Org pages live under `/[orgSlug]/…`; `requireOrg()` 404s for non-members, so a guessed slug
   never reveals that another tenant exists.

## 5. Database schema and RLS

### Phase 1 (built)

```mermaid
erDiagram
    auth_users ||--|| profiles : "1:1 (trigger)"
    auth_users ||--o| platform_admins : "super-admin"
    plans ||--o{ organizations : limits
    organizations ||--o{ organization_members : has
    auth_users ||--o{ organization_members : joins
    organizations ||--o{ invitations : issues
    organizations ||--o{ document_sequences : numbering
    organizations ||--o{ audit_logs : "records (no FK)"
```

| Table                  | Purpose                                                    | Client writes                          |
| ---------------------- | ---------------------------------------------------------- | -------------------------------------- |
| `plans`                | Plan limits (free/standard/unlimited)                      | platform admin only                    |
| `organizations`        | Tenant root: profile, tax IDs, locale, fiscal year, prefix | UPDATE of whitelisted columns (admin+) |
| `profiles`             | Name/avatar per user; `last_active_org_id`                 | UPDATE own name/avatar                 |
| `platform_admins`      | SaaS operators                                             | none (SQL / service role)              |
| `organization_members` | user ↔ org with `org_role`, `member_status`                | none — RPCs only                       |
| `invitations`          | email + role + **SHA-256 of token**, 7-day expiry          | none — RPCs only                       |
| `document_sequences`   | gap-free counters per org/doc type/fiscal year             | none — internal function only          |
| `audit_logs`           | append-only before/after JSONB, changed columns, actor     | none — trigger only                    |

RPCs (all `SECURITY DEFINER`, `search_path=''`, own authorization):
`create_organization`, `my_organizations`, `set_active_organization`, `create_invitation`,
`get_invitation_preview` (anon), `accept_invitation`, `revoke_invitation`, `change_member_role`,
`remove_member`, `org_member_directory`, `next_document_number` (internal; not executable by clients).

### RLS approach

- RLS **enabled on every table** in `public` (pgTAP asserts this; the test fails if any table is added without it).
- Helpers (`SECURITY DEFINER`, `STABLE`):
  - `is_org_member(org_id, min_role default 'viewer')` — hierarchical rank check
    (owner 100 > admin 80 > accountant 60 > sales = inventory 40 > viewer 10).
  - `has_org_role(org_id, roles[])` — for **lateral** roles (sales vs inventory); owner/admin always pass.
  - `current_org_role(org_id)`, `is_platform_admin()`, `shares_org_with(user_id)`.
  - All return false for suspended/deleted orgs and disabled memberships.
- Policies target `authenticated` only; `anon` has no table privileges.
- Column-level `GRANT UPDATE (…)` stops tenants changing `plan_id`, `status`, `slug`, `deleted_at`.
- Storage: bucket `org-assets` (private, 1 MB, png/jpeg/webp). Object paths **must** start with
  `<organization_id>/`; read = member, write = admin+.

### Full domain (later phases, planned)

```mermaid
erDiagram
    organizations ||--o{ warehouses : ""
    products }o--|| hs_codes : ""
    products ||--o{ product_units : "base + alt UoM"
    products ||--o{ stock_movements : ledger
    products ||--o{ stock_levels : "trigger cache"
    organizations ||--o{ parties : "customers + suppliers"
    tax_types ||--o{ tax_rules : "rate% / fixed per unit, scope, dates"
    parties ||--o{ invoices : "kind: sale|purchase|quote|CN|DN"
    invoices ||--o{ invoice_lines : ""
    invoice_lines ||--o{ invoice_line_taxes : "rate snapshot"
    payments ||--o{ payment_allocations : ""
    invoices ||--o{ einvoice_submissions : "FBR adapter"
    vehicles ||--o{ trips : ""
    trips }o--o{ invoices : "trip_invoices"
    organizations ||--o{ accounting_periods : "open/closed"
    accounting_periods ||--o| period_snapshots : "on close"
```

From Phase 2 on, every child table carries `organization_id` and uses **composite foreign keys**
`(organization_id, parent_id) → parent(organization_id, id)` so cross-tenant references are impossible.

## 6. Tax engine rules, formulas and rounding policy

Planned for Phase 3 (pure TS engine in `packages/shared` + identical Postgres functions, parity-tested).

- Per line: `value_excl_tax = qty × rate − discount`; `sales_tax = value × rate%` or `fixed × qty`;
  further tax only where a rule applies (e.g. unregistered buyer); tax-inclusive and exclusive pricing.
- Rates are **snapshotted** onto each invoice line; old invoices never change.
- **Rounding policy (in force now):** storage `numeric(18,4)` money / `numeric(18,6)` quantities;
  compute at full precision; round **per line, HALF-UP, to 2 decimals** (`roundMoney()` in
  `packages/shared/src/money.ts`). Totals are sums of rounded lines. Display via `Intl` after
  decimal rounding (`formatMoney()`).
- Onboarding stores default rates in `organizations.settings` (`default_sales_tax_rate`,
  `default_further_tax_rate`); Phase 3 converts them into the first `tax_rules`.

## 7. Modules and status

| #   | Module                                                                                | Status |
| --- | ------------------------------------------------------------------------------------- | ------ |
| 1   | Foundation: monorepo, tooling, CI, auth, orgs, roles, RLS, shell                      | ✅     |
| 2   | Master data: products, HS codes, UoM, categories, warehouses, parties, import/export  | ⏳     |
| 3   | Tax engine: shared package + DB functions + rules + tests                             | ⏳     |
| 4   | Sales & purchases: invoices, numbering, posting, stock ledger, returns, payments, PDF | ⏳     |
| 5   | Vehicles: master, trips/deliveries, per-liter tax                                     | ⏳     |
| 6   | Reports & dashboard                                                                   | ⏳     |
| 7   | Monthly closing, audit UI, settings, super-admin panel                                | ⏳     |
| 8   | Hardening: e2e, performance, security review, seed, docs                              | ⏳     |

Phase 1 features in detail: email+password sign-up with confirmation, sign-in, magic link,
password reset, invite acceptance, onboarding wizard (business → tax/address → preferences → logo),
org switcher, ⌘K palette, collapsible/responsive sidebar from a module registry, breadcrumbs,
light/dark mode, organization settings + logo upload, users & roles (invite, change role,
remove, leave, revoke invitation), profile + password change, platform-admin gate, suspended-org page.

## 8. Conventions

- **Naming:** DB snake_case plural tables; TS camelCase; React components PascalCase; files kebab-case.
- **Feature folders:** `src/features/<module>/{actions.ts, queries.ts, schemas.ts, components/, hooks/}`.
  No business logic in components; components call actions/queries.
- **Server Actions** are built with `publicAction` / `authedAction` / `orgAction` and return
  `Result<T, AppError>`. Throw `ActionError` for expected failures; anything else is logged and
  returned as `INTERNAL`. Use `unwrap()` on supabase-js responses.
- **Errors:** Postgres functions raise SQLSTATEs (`42501` forbidden, `P0002` not found, `22023`
  invalid, `23505` conflict, `P0010` period closed, `P0011` plan limit) mapped by `fromPostgresError`.
- **Migrations:** `backend/supabase/migrations/YYYYMMDDHHMMSS_name.sql`; every function sets
  `search_path = ''` and schema-qualifies; new tables get `tg_set_audit_columns` and `tg_audit` triggers
  and RLS in the same migration, plus a pgTAP test.
- **Roles:** `packages/shared/src/roles.ts` mirrors the `org_role` enum and `org_role_rank()`
  (pgTAP checks the ranks). UI uses `can(role, capability)` / `<Can>`; DB is authoritative.
- **Commits:** Conventional Commits, enforced by commitlint (`feat(sales): …`, `fix(db): …`).
- **Accessibility:** label every control (`FormField` + `fieldAria`), visible focus, skip link,
  `aria-current` in nav, WCAG AA token contrast.

## 9. Environment variables (names only)

| Name                                   | Where                  | Notes                                               |
| -------------------------------------- | ---------------------- | --------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | frontend               | Supabase API URL                                    |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | frontend               | publishable (`sb_publishable_…`) or legacy anon key |
| `NEXT_PUBLIC_SITE_URL`                 | frontend               | public app URL for email redirects                  |
| `SUPABASE_SERVICE_ROLE_KEY`            | frontend (server only) | optional; enables invitation emails                 |
| `SKIP_ENV_VALIDATION`                  | CI only                | build without secrets                               |
| `SUPABASE_DB_URL`                      | GitHub secret          | nightly backup workflow                             |

## 10. Commands

| Task                         | Command                                                                     |
| ---------------------------- | --------------------------------------------------------------------------- |
| Install                      | `pnpm install`                                                              |
| Dev server                   | `pnpm dev`                                                                  |
| Lint / types / unit tests    | `pnpm lint` · `pnpm typecheck` · `pnpm test`                                |
| E2E                          | `pnpm test:e2e` (needs local Supabase)                                      |
| Local Supabase               | `pnpm db:start` · `pnpm db:stop`                                            |
| Reset DB (migrations + seed) | `pnpm db:reset`                                                             |
| DB tests (pgTAP)             | `pnpm db:test` (Docker) · `pnpm --filter backend db:test:local` (no Docker) |
| Generate types               | `pnpm db:types`                                                             |
| Deploy migrations            | `pnpm --filter backend db:push` (`supabase db push --remote`)               |
| Deploy Edge Functions        | `pnpm --filter backend functions:deploy`                                    |

## 11. Decisions log

| Date       | Decision                                                                                                               | Reason                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 2026-12-02 | `sales` and `inventory` are lateral roles; added `has_org_role(org, roles[])` alongside `is_org_member(org, min_role)` | A linear rank cannot express "inventory may adjust stock, sales may not"                      |
| 2026-12-02 | Audit log and `tg_audit` trigger built in Phase 1                                                                      | Every table is audited from creation; Phase 7 only adds the UI                                |
| 2026-12-02 | `audit_logs` has no FKs                                                                                                | Audit rows must outlive deleted orgs/users/rows; avoids cascade failures                      |
| 2026-12-02 | Membership and invitation writes only through `SECURITY DEFINER` RPCs                                                  | Rules like "keep ≥1 owner" and "only owners grant ownership" can't be expressed safely as RLS |
| 2026-12-02 | Invitation tokens: 256-bit random, only SHA-256 stored, hash redacted from audit                                       | A DB leak must not yield usable invite links                                                  |
| 2026-12-02 | Gap-free numbering via `INSERT … ON CONFLICT DO UPDATE` on `document_sequences` inside the posting transaction         | Row lock serialises posts; rollback releases the number (tested)                              |
| 2026-12-02 | Fiscal year labelled by the year it **ends** (Jul-25…Jun-26 = FY2026)                                                  | FBR convention; same logic in TS and SQL, tested on both sides                                |
| 2026-12-02 | Org-scoped URLs `/[orgSlug]/…` + reserved-slug list (TS + DB CHECK)                                                    | Shareable links always target the right tenant; slugs cannot shadow app routes                |
| 2026-12-02 | Single `invoices` table with `kind`; single `parties` table                                                            | Shared posting/numbering/tax/period logic; one business can be customer and supplier          |
| 2026-12-02 | Supabase CLI v3 → `config.jsonc` (not `config.toml`); `db push`/`gen types` need `--remote` for hosted                 | The CLI's current format and defaults                                                         |
| 2026-12-02 | pgTAP tests in `backend/supabase/tests/` (not `backend/tests/`)                                                        | `supabase test db` convention; `backend/tests/support` keeps the Docker-less stub             |
| 2026-12-02 | Auth emails use token-hash links → `/auth/confirm` (custom templates)                                                  | Works when the link is opened in another browser/device (PKCE `?code=` does not)              |
| 2026-12-02 | Pinned TS 5.9, ESLint 9, pnpm 10, Next 15.5                                                                            | Compatibility of typescript-eslint and eslint-config-next 15                                  |
| 2026-12-02 | System font stack (no `next/font/google`)                                                                              | Builds don't depend on Google Fonts; zero external requests                                   |
| 2026-12-02 | In-memory rate limiter on auth actions + Supabase Auth rate limits                                                     | Free tier has no shared store; Supabase limits are authoritative                              |
| 2026-12-02 | Max 5 owned orgs per user (`create_organization`)                                                                      | Abuse guard on a free multi-tenant deployment                                                 |

## 12. Known issues / TODO / next steps

- **Verification environment (Phase 1):** no Docker was available, so `supabase start` was not used.
  Instead: migrations, seed and the 75 pgTAP assertions ran on Postgres 16 — both with the Docker-less
  stub and on top of the **real Supabase Auth (GoTrue v2.199) schema**; the 6 Playwright specs ran
  against the production build talking to real GoTrue + PostgREST 13 through a minimal gateway.
  Not exercised end-to-end: Supabase Storage (logo upload) and real email delivery. Run
  `pnpm db:start && pnpm db:test && pnpm test:e2e` locally once; CI runs the same on the real stack.
- `frontend/src/types/database.ts` was generated from that plain Postgres; regenerate with
  `pnpm db:types` after `pnpm db:start` (CI warns on drift).
- **Hosted email:** Supabase's built-in SMTP only delivers to project team members and is heavily
  rate-limited. Configure free custom SMTP (e.g. Resend or Brevo free tier) before inviting real users.
- CSP still allows `'unsafe-inline'` scripts (Next bootstrap). Move to nonce-based CSP in Phase 8.
- The rate limiter is per serverless instance (documented above).
- Plan limits: only `max_users` is enforced so far; products/invoices/storage limits arrive with those modules.
- Command palette searches modules only; record search (products, customers, invoices) lands in Phase 2+.
- Not yet built: org deletion UI, platform-admin panel (Phase 7), notifications content.
- **Next:** Phase 2 — master data.

## 13. Changelog

### Phase 1 — Foundation (2026-12-02)

- Monorepo (pnpm workspaces): `frontend`, `backend`, `packages/shared`; strict TS; ESLint strict-type-checked;
  Prettier; Husky + lint-staged + commitlint; GitHub Actions CI (quality, pgTAP, e2e) and nightly backup.
- `@erp/shared`: `Result`/`AppError`, Postgres error mapping, roles + capability matrix, decimal money
  helpers + rounding policy, fiscal-year + document-number helpers, Zod schemas (auth, onboarding,
  invitations); 20 unit tests.
- Database (8 migrations): enums, tenancy tables, access helpers, audit log, RLS on all tables,
  tenancy RPCs, gap-free numbering, storage bucket + policies, member directory; seed with a demo
  org, users for every role, a second tenant and a platform admin; 75 pgTAP assertions across 8 files.
- Frontend: Supabase SSR clients, validated env, middleware gating, typed Server Action wrappers with
  rate limiting, auth flows (password, magic link, confirm, reset, invite), onboarding wizard with
  logo upload (size, type and magic-byte checks), app shell (collapsible sidebar, org switcher, ⌘K,
  breadcrumbs, notifications, theme toggle, user menu), dashboard shell, organization settings,
  users & roles, profile, platform-admin gate, error/loading/404 states, security headers; 20 unit
  tests and 6 Playwright specs (redirects, tenant isolation by URL, org switching, viewer read-only,
  invitation accept, onboarding).
