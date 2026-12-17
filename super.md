# super.md — Living Project Context

> Single source of truth for anyone (human or AI) picking up this project.
> Update at the end of every phase and after every significant change.

**Last updated:** 2026-12-03 · **Current phase:** 8 — Hardening ✅ · all planned phases complete (Phase 5 deferred by owner)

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

### Phase 2 (built) — master data & stock ledger

```mermaid
erDiagram
    organizations ||--o{ units : "15 seeded per org"
    organizations ||--o{ categories : ""
    categories ||--o{ categories : parent
    organizations ||--o{ brands : ""
    organizations ||--o{ hs_codes : ""
    organizations ||--o{ warehouses : "MAIN seeded"
    products }o--|| units : "base unit"
    products }o--o| categories : ""
    products }o--o| brands : ""
    products }o--o| hs_codes : ""
    products ||--|{ product_units : "base row auto + packaging"
    products ||--o{ stock_movements : "insert-only ledger"
    warehouses ||--o{ stock_movements : ""
    products ||--o{ stock_levels : "qty per warehouse (trigger)"
    products ||--|| product_costs : "WAC (trigger)"
    organizations ||--o{ parties : "customers + suppliers"
```

| Table                                  | Notes                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `units`                                | code, name, dimension (count/mass/volume/length/area), factor to reference unit. 15 standard units seeded per org (`is_system`, not deletable).                                       |
| `categories` / `brands` / `warehouses` | Lookups; deletable while unused (FK `restrict`), otherwise archived. One default warehouse per org.                                                                                   |
| `hs_codes`                             | code, description, default tax category + rate, FBR UoM label. Never seeded with rates in production.                                                                                 |
| `products`                             | SKU (unique, case-insensitive), barcode, base unit, tax_category, sale/purchase/retail **per base unit**, reorder level, track_inventory, image. Archive only (no delete).            |
| `product_units`                        | Packaging: factor = base units per unit (drum = 200 L). Base row is created and maintained by trigger and protected. Optional per-unit price override.                                |
| `parties`                              | One table for customers and suppliers (`is_customer` / `is_supplier`), tax status, NTN/STRN/CNIC, credit limit, opening balance (+ direction/date). Registered ⇒ NTN or STRN (CHECK). |
| `stock_movements`                      | Insert-only (UPDATE/DELETE raise). Signed qty in base units; sign checked per type. Writes only through RPCs.                                                                         |
| `stock_levels`, `product_costs`        | Caches maintained by the `BEFORE INSERT` trigger on `stock_movements` (row lock on `product_costs` serialises a product).                                                             |
| Views (`security_invoker`)             | `product_list`, `stock_overview`, `stock_movement_list` — run with the caller's rights, so RLS applies.                                                                               |

RPCs: `record_opening_stock`, `adjust_stock`, `transfer_stock`, `import_products` (atomic, ≤5,000 rows, names the failing row).
Triggers: `seed_organization_defaults` on org insert; `products_plan_limit` (max_products); `tg_lock_organization_id` on every tenant table.

**Tenant-table pattern (mandatory for every new table):** `organization_id` + `UNIQUE (organization_id, id)`; composite FKs
`(organization_id, x_id) → x(organization_id, id)`; `select public.attach_tenant_triggers('public.<t>')` (audit columns, audit log,
org-id lock); RLS select = `is_org_member`, writes = `has_org_role(org, '{…}')`; pgTAP isolation test.

### Phase 4A (built) — documents, posting, numbering

- `invoices` (one table, `kind` sale | purchase | quotation | credit_note | debit_note; status draft → posted →
  partially_paid/paid, or cancelled / converted). Generated `balance = grand_total − amount_paid − credited_total`.
  Frozen `party_snapshot` on posting; per-party unique supplier reference for purchases.
- `invoice_lines` (qty in the chosen unit + `unit_factor`/`qty_base`, HS/UoM/product snapshots, `unit_cost` at posting,
  `original_line_id` for returns) and `invoice_line_taxes` (rate snapshot per tax, no FK to rules).
- Clients **cannot write** these tables: all writes go through SECURITY DEFINER RPCs that check roles —
  `save_invoice` (drafts), `post_invoice` (number + stock + snapshots, one transaction; a failed post burns no number),
  `create_return_note`, `cancel_invoice` (posts a credit/debit note for everything not yet returned),
  `convert_quotation`, `delete_invoice_draft`. Guard triggers make posted documents immutable.
- Stock from documents: sale −qty at average cost; purchase +qty at value excl. tax ÷ qty; credit note returns at the
  original line's cost; debit note leaves at average cost. `party_outstanding()` feeds the credit-limit warning.
- `parties.payment_terms_days` → due date = date + terms (editable).

### Phase 4B (built) — payments, statements, e-invoicing

- `payments` (direction receipt | payment, numbered RCT-/PMT- per fiscal year, method, reference, `amount` +
  `withheld_amount` = total settled, `allocated_total`, generated `unallocated`, status posted | void) and
  `payment_allocations`. RPC-only writes: `record_payment`, `allocate_payment`, `void_payment` (reverses allocations,
  keeps the number). Guard trigger: saved payments can't be edited or deleted.
- Invoice status follows the balance via trigger (posted → partially_paid → paid). A paid invoice can't be cancelled
  (void the payment or issue a credit note); a fully returned paid invoice stays `paid` with a negative balance (refund due).
- `party_statement(party, from, to)` (running balance, brought-forward row) and `party_aging(org, side, as_of)`
  (not due / 1–30 / 31–60 / 61–90 / 90+ / on account). Statement closing balance = `party_outstanding()` (tested).
- E-invoicing (0014): `einvoice_settings`, `einvoice_credentials` (token; RLS on, no policies, privileges revoked — only
  the service role reads it), `einvoice_submissions` (every attempt with request/response), `invoices.fbr_*` stamp.
  `record_einvoice_result` is **service-role only** and re-checks the user's role, so clients can't forge an FBR number.
  `invoice_emails` log. `org_today(org)` gives dates in the org time zone.

### Phase 6 (built) — reports & dashboard (0015)

- SECURITY DEFINER report functions, each checking membership (42501 otherwise): `report_trade` (sales or purchases by
  party / product / category / HS code / invoice, with cost, profit, margin), `report_sales_tax_summary` (output vs
  input by tax and rate), `report_sales_tax_detail` (line-wise annexure data), `report_stock_valuation` (as of a date,
  per warehouse), `report_stock_movement`, `report_slow_moving`, `report_withholding`, `dashboard_summary`,
  `dashboard_trend`.
- Rules: posted documents only; credit/debit notes count negative in the period they're dated; profit = value excl. tax −
  qty × `invoice_lines.unit_cost` (cost frozen at posting; returns at the original cost). Valuation = Σ qty × unit_cost
  from the ledger (moving average). **Cost/profit/stock value come back NULL unless the role can see cost**
  (owner/admin/accountant/inventory) — enforced in SQL, not just the UI.

### Phase 7 (built) — closing, activity, settings, admin (0016)

- `accounting_periods` (one row per month once closed; `status` closed|open, closed/reopened by+at, reason, notes,
  `snapshot` jsonb of the month's figures at closing). `close_period` (owner/admin; only after the month has ended),
  `reopen_period` (reason required), `period_overview` (live figures per month + status), `period_figures` (internal).
- **Lock** (`assert_period_open` → `P0010`, "<Month YYYY> is closed…"), enforced by triggers so every path is covered:
  invoices draft→posted (not quotations), every `stock_movements` insert (`a_` prefix → runs before the ledger trigger),
  payments insert and posted→void. Drafts can be edited/re-dated; credit notes are dated today so returns still work;
  allocations aren't dated and stay allowed.
- `org_activity` (owner/admin or platform admin): audit log with actor name/email, readable label, field diff, date
  filters in the org time zone, entity/user/action/search filters, paging. `stock_levels`/`product_costs` hidden (derived).
- `save_document_settings` → `organizations.settings.documents` (saleTerms, quotationTerms, saleNotes, bankDetails, footer).
- Platform admin RPCs (all re-check `is_platform_admin()`): `admin_tenants` (usage vs limits incl. storage MB from
  `storage.objects.metadata.size`), `admin_set_org_status`, `admin_set_org_plan`, `admin_save_plan` (exactly one
  default), `admin_create_organization` (owner must already have an account), `admin_list_plans`.

### Phase 8 (built) — hardening (0017)

- **Set-based RLS.** Every policy that called `is_org_member(organization_id…)` / `has_org_role(organization_id…)` per row
  now reads `organization_id = any((select public.member_org_ids(role))::uuid[])` or `…role_org_ids(roles)…`, evaluated
  once per query (InitPlan). Same rules (active membership, active org, role rank/list). 53 policies rewritten by a
  guarded migration; `170_security` fails if a per-row membership check ever comes back.
- `invoice_list.is_overdue` joins the organization's time zone instead of calling `org_today()` per row;
  `dashboard_summary` computes balances in one pass. `org_today` / `is_period_closed` are internal only now.
- Indexes: `product_costs(organization_id)`, `payment_allocations(organization_id, payment_id)`. `created_by/updated_by`
  FKs intentionally unindexed (only matter when an auth user is deleted).
- Security sweep test (`170_security`): RLS on every table, `security_invoker` on every view, no anon privileges,
  `search_path` pinned on every SECURITY DEFINER function, an allowlist of RPCs callable by anon (1) and signed-in
  users (60), no per-row membership policies, FBR tokens unreadable, audit log not writable.

### Phase 9 (built) — manufacturing (0018–0019)

- `0018` only adds `stock_movement_type` values `production_in` / `production_out` (a new enum value can't be used in
  the transaction that adds it). `0019` widens the ledger check (in > 0, out < 0) and lets `production_in` move the
  weighted average (made goods at production cost; materials put back at their original cost on reversal).
- `recipes` (product, version, output qty/unit/base qty, `is_active` — one active per product via partial unique index)
  and `recipe_lines` (material, unit, qty, base qty, wastage % 0–<100, one row per material). `save_recipe(p)` checks:
  tracked & non-archived products, not made from itself, no duplicates, **no loops** (recursive walk of active recipes).
  Editing a recipe already used by a completed order creates **version n+1** and deactivates the old one; unused
  recipes are edited in place. `set_recipe_active`.
- `production_orders` (draft → completed → reversed; PRD-FY-000001 numbers, gap-free, assigned on completion),
  `production_order_lines` (planned from the recipe, actual used — editable in draft, cost at completion),
  `production_order_costs` (extra costs: labour, power…; readable only by cost roles via RLS). Guards make completed
  orders immutable outside `erp.posting`.
- `save_production_order(p)` (no lines → taken from the recipe: qty × order base ÷ recipe base × (1 + wastage%),
  `recipe_scaled_qty`, parity with `scaleRecipeQty` in shared). `complete_production` = one transaction: materials out
  at the current average (`production_out`), finished product in (`production_in`) at (materials + extras) ÷ base qty;
  short stock (P0013) or a closed month (P0010) rolls everything back. `reverse_production(reason)` writes opposite
  movements dated today (or the order date if later). `delete_production_draft`.
- Read: `recipe_list`, `production_order_list` views; `product_where_used(product)`; reports `report_production`,
  `report_materials_consumed` (cost NULL for sales/viewer); `report_slow_moving` counts consumption as movement.
- Writers: owner, admin, inventory (`assert_stock_role`; capability `production.write`). Test `180_manufacturing`
  (42 assertions).

### Operations role + cost hiding (0020–0021)

- `org_role` gains `operations` (rank 50). `has_org_role` / `role_org_ids` let operations pass any role list that names
  `inventory` or `sales`, so it can do everything those two can (products, stock, purchases, sales documents,
  manufacturing, vehicles/trips) and sees cost; it fails lists without them (payments, tax rules, closing, members,
  settings). Mirrored by `hasAnyRole` / `CAPABILITIES` in shared.
- Cost is enforced in the database for sales & viewer (every client is the same Postgres role, so hiding is done
  with RLS, never column grants alone):
  - `product_costs` readable only by cost roles; `product_list` / `stock_overview` take quantities from
    `stock_levels` and return NULL cost/value otherwise.
  - `stock_movements.unit_cost` and `invoice_lines.unit_cost` are no longer granted (column grants via internal
    `grant_select_except`); movement cost is mirrored to `stock_movement_costs` (RLS, filled by trigger) for
    `stock_movement_list`.
  - Production cost columns are not granted; `production_order_list` joins `production_costs_visible()`, lines via
    `production_line_costs_visible(order)`.
  - Purchase invoices and debit notes (and their lines/taxes) are invisible to sales & viewer; the Purchases menu is
    hidden (`purchases.view`).
  - **Adding a column** to `stock_movements`, `invoice_lines`, `production_orders` or `production_order_lines` now
    needs `select public.grant_select_except(...)` again in that migration, or clients can't read it.
  - Still visible to all members: products' default `purchase_rate`, supplier payments and supplier balances.

### Owner delete (0026)

- `delete_record(org, kind, id)` — owner only (`canDeleteEntries` in shared). Kinds: invoice (any kind/status),
  payment, production, trip, stock_movement (opening/adjustment/transfer/import only; document movements go with their
  document), product, party, vehicle, recipe, warehouse (master data only while unreferenced → 23503 message).
- Undo first, then delete: document movements removed and `rebuild_product_stock` replays the product's ledger
  (created_at, id) to rebuild `product_costs` (qty, average) and `stock_levels`; costs already booked on past sales are
  not rewritten. Allocations released (payment stays as an unallocated advance); a credit/debit note gives back
  `credited_total` and un-cancels its original; an invoice's own notes are deleted with it.
- Refused: closed month (P0010), FBR-reported invoice, invoice on a planned/dispatched trip, stock left below zero
  without `allow_negative_stock` (P0013). Guards (`tg_invoices_guard`, `tg_payments_guard`,
  `tg_production_orders_guard`, `tg_stock_movements_immutable`) let deletes through only under `erp.deleting = on`,
  which only `delete_record` sets. Row deletes are in the audit log. UI: `OwnerDeleteButton` (renders for owners only)
  on invoice, payment, production, trip, product, customer/supplier, recipe pages, vehicles and stock-ledger rows.
  Test 230 (38), e2e `owner-delete.spec.ts`.

### Tax on the gross value (0028)

- `tax_types.on_gross` (percentage only): charged on value + ALL taxes before it, e.g. advance income tax
  (236G/H) a petroleum supplier collects at 0.5% of the value incl. sales tax. Changes no other tax's base.
  `compute_tax_line` / `computeTaxLine` track a gross accumulator (and G = ga×value+gb in the inclusive
  solver); specs carry `onGross`. Fixtures +3 (parity 27 cases), test 250 (6). Tax-type form: checkbox sets
  order 20; ticking in-base now sets order 5 (it must precede sales tax).

### Clear all records (0027)

- `reset_organization_data(org, confirmName, includeMaster)` — owner only, name typed to confirm (case-insensitive).
  Deletes trips, payments, invoices (notes first), production orders, stock movements/levels, zeroes product_costs,
  closed months and document_sequences (numbers restart). `includeMaster` also deletes recipes, vehicles, products,
  parties. Keeps org/settings/members/warehouses/units/categories/brands/HS codes/taxes/FBR settings/audit log.
  Refused once any invoice was reported to FBR. One audit row (`records_cleared`). UI: Settings → "Clear all
  records". Test 240 (14), e2e in `owner-delete.spec.ts`.

### Tax on tax (0024) and print formats (0025)

- `tax_types.in_base`: the tax is added to the taxable value of every later tax (by sort order). Used for FED:
  sales tax (and further tax) = rate × (value + FED). `compute_tax_line` / `computeTaxLine` solve inclusive prices as
  target = A × value + B along the chain; parity fixtures +5 cases. `write_invoice_line`, `invoice_line_tax_specs`
  and `preview_line_tax` pass `inBase`. Tax type form: "Charge the taxes after it on value + this tax". Test 220.
- Print: `/api/invoices/:id/pdf?format=a4|receipt|stickers[&per=unit]`. Receipt = thermal 80/58 mm roll (one page,
  height estimated), stickers = one label per page (50×25, 38×25, 60×40 mm) with item, tax-inclusive unit price
  (`stickersFor` in shared, ≤ 500 labels) and SKU. Width/size live in `settings.documents` (`receiptWidth`,
  `labelSize`, validated in `save_document_settings`). Invoice page: Print menu.

### Organization creation (0023)

- Only owners create organizations: `can_create_organization()` = platform admin, or owns an org, or has no active
  membership (a new customer signing up). Enforced by a BEFORE INSERT trigger on `organizations`, so every path obeys
  it; mirrored by `canCreateOrganization()` in shared (menu item, command palette, `/onboarding`). Test `210_org_creation`.

### Phase 5 (built) — vehicles & delivery trips (0022)

- `vehicles` (direct RLS writes for inventory/operations/admin; registration unique per org, citext; type, own/hired,
  capacity L/kg, compartments, default driver; archive instead of delete).
- `trips` (TRP-FY-000001 on creation; planned → dispatched → completed | cancelled; odometer start/end),
  `trip_stops` (one per posted sales invoice; pending → delivered | failed; `is_active` + partial unique index = an
  invoice is on at most one active trip; failed stops and cancelled trips release the invoice), `trip_expenses`
  (fuel/toll/driver/loading/repair/other; RLS cost roles only).
- RPCs: `save_trip` (stops only while planned), `save_trip_expenses` (until cancelled), `dispatch_trip`,
  `record_delivery`, `complete_trip` (no pending stops; odometer can't go back), `cancel_trip` (not after a delivery).
  Trigger `invoices_trip_guard`: an invoice on a planned/dispatched trip can't be cancelled. Trips never move stock.
- Views: `invoice_load` (litres = base qty × base-unit factor for volume units; kg for mass), `deliverable_invoice_list`,
  `trip_stop_list`, `trip_list` (load, value, expenses → NULL without cost rights), `vehicle_list`.
- `report_deliveries` per vehicle: trips, delivered/failed, litres, kg, invoice value, per-unit levy (taxes with
  `amount_per_unit`, e.g. petroleum levy), expenses & expense per litre (cost roles), km.
- `tripLoad()` in shared (load vs capacity). Tests `190_operations_cost` (26) and `200_vehicles_trips` (34).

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

**Configuration (per org, `/tax`):** `tax_types` (code, name, kind `percentage`|`per_unit`, treatment `added`|`withheld`,
applies to sales/purchases/both, order, active) and dated `tax_rules` (rate % — or amount per unit + unit — or _exempt_;
scope: product, HS code, tax category, buyer status; `effective_from`/`effective_to`). An exclusion constraint forbids two
rules of the same type and scope overlapping in time. Rate changes use `change_tax_rate()` (ends the old rule the day
before, starts the new one; atomic), so history is kept and old documents never change.

**Seeded per org** (from onboarding rates; backfilled): ST default rate, ST 0% for `zero_rated`, ST exempt for `exempt`;
FT for `standard` items sold to `unregistered` buyers (sales only); PL per-liter levy type with no rate (business enters it).

**Resolution (`resolve_tax_rules`)**, per tax type, for a product, buyer status, document kind and date: among active types
applicable to the document kind, rules in force on the date whose scope matches → highest specificity wins
(product 8, HS code 4, category 2, buyer status 1), then the latest `effective_from`. An exempt/0% rule deliberately blocks
less specific rules. Per-unit rules convert the product's base quantity into the rule's unit (same unit → 1; same dimension
→ unit factors, e.g. L→gal; a packaging unit of the product → 1/factor); an unconvertible unit is an error, never a silent 0.

**Line formula** — `computeTaxLine()` (`packages/shared/src/tax.ts`) ≡ `public.compute_tax_line(jsonb)`:

```
qtyBase  = qty × factor                                 (6 dp)
target   = round2(qty × rate − discount)                 (rate per selling unit; discount = line amount)
exclusive: value = target
inclusive: value = round2((target − Σ fixed added) ÷ (1 + Σ% added / 100))
% tax    = round2(value × rate / 100)
per-unit = round2(round6(qtyBase × ruleQtyFactor) × amountPerUnit)
inclusive: residual = target − (value + Σ added) is moved into value  ⇒ line total = price entered, exactly
withheld taxes: computed on value, reported, NOT added to the line total
lineTotal = value + Σ added;   document totals = Σ of rounded lines (`sumTaxLines`)
```

No compound taxes: every % tax is on the value excluding tax.

**Parity:** `packages/shared/tests/fixtures/tax-cases.json` (hand-computed cases) is run by Vitest and, via
`pnpm gen:tax-parity` → `backend/supabase/tests/110_tax_parity.test.sql`, by pgTAP. CI fails if either engine disagrees
with the fixtures or the generated test is stale.

- **Inventory costing (in force):** weighted average cost per product across all warehouses
  (`public.weighted_average_cost` ≡ `weightedAverageCost`, parity-tested, 6 dp). Inflows with a cost move the average;
  outflows and transfers are valued at the current average, stored on the movement as its COGS basis.
- **Rounding policy (in force):** storage `numeric(18,4)` money / `numeric(18,6)` quantities; compute at full precision;
  round **per line, per tax, HALF-UP (away from zero), to 2 decimals**. Totals are sums of rounded lines. Display via `Intl`
  after decimal rounding (`formatMoney()`).

## 7. Modules and status

| #   | Module                                                                                             | Status |
| --- | -------------------------------------------------------------------------------------------------- | ------ |
| 1   | Foundation: monorepo, tooling, CI, auth, orgs, roles, RLS, shell                                   | ✅     |
| 2   | Master data: products, HS codes, UoM, categories, warehouses, parties, stock ledger, import/export | ✅     |
| 3   | Tax engine: shared package + DB functions + configurable rules + parity tests                      | ✅     |
| 4A  | Sales & purchases: invoices, quotations, numbering, posting, stock, credit/debit notes, cancel     | ✅     |
| 4B  | Payments & allocations, statements & aging, PDF, email, FBR sandbox adapter                        | ✅     |
| 5   | Vehicles: master, trips/deliveries, per-liter tax (built after 9, on request)                      | ✅     |
| 6   | Reports & dashboard                                                                                | ✅     |
| 7   | Monthly closing, audit UI, settings, super-admin panel                                             | ✅     |
| 8   | Hardening: e2e, performance, security review, seed, docs                                           | ✅     |
| 9   | Manufacturing: recipes (versions), production orders, costing, where-used, reports                 | ✅     |

Phase 8 features: nonce-based CSP (`'strict-dynamic'`, no inline scripts; violations reported to `/api/csp-report`),
browser error reporting (`/api/client-errors`, window errors + error boundaries + `global-error.tsx`), `/api/health` for an
uptime monitor, Zod JIT disabled (no eval), accessibility fixes from an axe scan (accessible names include visible text,
contrast of success/warning raised to ≥4.5:1, keyboard-scrollable report tables, no links inside `<summary>`), restore
drill script, operations runbook (`docs/runbook.md`).

Phase 7 features: Monthly records (every month since first activity: live figures, status, who closed/reopened and why,
"figures differ from snapshot" warning, close/reopen dialogs for owner/admin with a drafts warning, Excel pack per month:
summary, sales-tax detail for sales and purchases, sales by customer, purchases by supplier, receipts & payments, stock at
month end); Activity (owners/admins: who changed what with before/after, people and times shown readably, links to the
record); Settings → Documents (terms, notes, bank details, footer → pre-filled on new invoices/quotations and printed on
PDFs); Platform admin `/admin` (tenants with usage bars, change plan, suspend/reactivate with confirmation, create a tenant
for an existing user, edit plans).

Phase 6 features: dashboard (period presets; KPIs: sales, gross profit*, purchases, cash received, receivables with
overdue, payables, stock value*, low stock; 12-month sales vs purchases chart with hover tooltip and table view; recent
invoices; top customers/products). Reports hub → Sales (customers, products, categories, HS codes, invoices; cost,
profit, margin*), Purchases, Sales tax (output/input/net cards, summary by rate, sales and purchases detail), Stock
(valuation as of date and warehouse, movement, slow-moving 30–365 days), Tax withheld. Every report: period presets or
custom dates, Excel/CSV export (`/api/export/report`), print layout (sidebar/header hidden, org + period header).
(* hidden from sales/viewer roles.)

Phase 4B features: Payments (receipts | supplier payments | aging tabs; list with status/method filters and export),
record receipt/payment with open-invoice grid, "oldest first" auto-allocation, tax withheld at source, on-account amounts
allocated later, void with reason; "Record receipt" from an invoice (pre-filled); invoice page shows payments, FBR
submissions and email history; customer/supplier pages have Details | Statement tabs (date range, running balance,
Excel export) and a balance card; aging report (receivables/payables, as-of date, Excel). Invoice PDF (A4, logo, NTN/STRN,
HS codes, tax summary, amount in words in lakh/crore, QR, DRAFT/CANCELLED watermark), email with the PDF attached (Resend),
FBR Digital Invoicing (Settings → FBR: enable, sandbox/production, write-only tokens, readiness checklist; Validate /
Submit from the document; FBR number + QR printed). Province on organizations and parties.

Phase 4A features: Sales (invoices | credit notes), Purchases (purchase invoices | debit notes) and Quotations — lists
with search/status/overdue filters and CSV/XLSX export; keyboard-friendly editor (Tab between cells, Enter adds a line,
product/unit/qty/rate/discount, packaging units priced from the base rate) with live taxes computed by the shared engine
from the same rules the server uses; credit-limit warning; save draft / save & post with confirmation; document view
with HS codes, per-line tax rates, tax summary, related documents; return dialog (partial quantities), cancel with reason,
quotation issue → convert. Payment terms on customers/suppliers.

Phase 3 features: tax rules screen (tax types, dated rules with scope chips and In force / Upcoming / Ended status,
history toggle, add/edit, "New rate from…", end, delete), tax calculator (product, unit, qty, price auto-filled per unit,
discount, inclusive, buyer status, sale/purchase, date → full breakdown) using the same database engine invoices will use.

Phase 2 features: products (list with server-side search/sort/filter/paging, column visibility, CSV/XLSX export; form;
packaging units with conversion preview and derived prices; image; archive/restore; per-product stock, movements and audit
history), master data tabs (categories, brands, HS codes, units, warehouses), customers and suppliers (list, form, archive,
export), stock page (levels per warehouse, valuation, low-stock count, opening/adjust/transfer dialogs accepting any unit),
stock ledger with type/warehouse/date filters, product import from CSV/XLSX (header aliases, row-level preview, all-or-nothing
commit, optional packaging + opening stock), ⌘K search over products and parties.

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
  invalid, `23505` conflict, `23503` referenced, `23514` check failed, `P0010` period closed, `P0011` plan limit,
  `P0013` insufficient stock) mapped by `fromPostgresError`.
- **Migrations:** `backend/supabase/migrations/YYYYMMDDHHMMSS_name.sql`; every function sets
  `search_path = ''` and schema-qualifies; new tables get `tg_set_audit_columns` and `tg_audit` triggers
  and RLS in the same migration, plus a pgTAP test.
- **Roles:** `packages/shared/src/roles.ts` mirrors the `org_role` enum and `org_role_rank()`
  (pgTAP checks the ranks). UI uses `can(role, capability)` / `<Can>`; DB is authoritative.
- **Lists:** Server Component parses URL state with `parseListQuery` (sort allow-list), fetches one page via PostgREST
  `.range()` with `count: 'exact'`, and renders `<DataTable>` (client). Free text goes through `ilikeTerm()`. The same query
  function backs `/api/export/<entity>` (CSV/XLSX, ≤10k rows, formula-injection safe).
- **Decimals:** money/quantities are sent to PostgREST as decimal strings (`decimalRow()` / Zod `decimalString`), never floats.
- **Client modules:** Server Components must not import _values_ from `'use client'` files (they arrive as client references);
  shared constants live in plain modules (e.g. `features/master-data/tabs.ts`).
- **Commits:** Conventional Commits, enforced by commitlint (`feat(sales): …`, `fix(db): …`).
- **Accessibility:** label every control (`FormField` + `fieldAria`), visible focus, skip link,
  `aria-current` in nav, WCAG AA token contrast.

## 9. Environment variables (names only)

| Name                                   | Where                  | Notes                                                                             |
| -------------------------------------- | ---------------------- | --------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | frontend               | Supabase API URL                                                                  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | frontend               | publishable (`sb_publishable_…`) or legacy anon key                               |
| `NEXT_PUBLIC_SITE_URL`                 | frontend               | public app URL for email redirects                                                |
| `SUPABASE_SERVICE_ROLE_KEY`            | frontend (server only) | invitation emails; FBR token read + FBR result log                                |
| `RESEND_API_KEY`                       | frontend (server only) | invoice emails (Resend free tier)                                                 |
| `EMAIL_FROM`                           | frontend (server only) | sender, domain verified in Resend                                                 |
| `FIXIE_URL`                            | frontend (server only) | static-IP proxy for FBR calls (Fixie Vercel integration); PRAL whitelists its IPs |
| `RESEND_API_URL`, `FBR_API_BASE_URL`   | tests only             | point at `tests/e2e/mock-services.mjs`                                            |
| `SKIP_ENV_VALIDATION`                  | CI only                | build without secrets                                                             |
| `SUPABASE_DB_URL`                      | GitHub secret          | nightly backup workflow                                                           |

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
| Regenerate tax parity test   | `pnpm gen:tax-parity` (after editing `tax-cases.json`)                      |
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
| 2026-12-02 | Weighted average cost per product (not per warehouse); transfers move quantity only                                    | Common practice; simple, consistent valuation                                                 |
| 2026-12-02 | Negative stock blocked by default (`organizations.allow_negative_stock`)                                               | Prevents silent data errors; opt-in for businesses that invoice before receipt                |
| 2026-12-02 | Prices stored per base unit; packaging price = base × factor unless overridden                                         | One source of truth; drum/bag prices stay consistent                                          |
| 2026-12-02 | Stock caches maintained in a BEFORE INSERT trigger with a row lock on `product_costs`                                  | Atomic; concurrent movements can't corrupt averages                                           |
| 2026-12-02 | List views use `security_invoker = true`                                                                               | Views would otherwise bypass RLS (they run as owner by default)                               |
| 2026-12-02 | citext comparisons in `search_path=''` functions use `operator(extensions.=)`                                          | A bare `=` silently resolves to the case-sensitive text operator (found by pgTAP)             |
| 2026-12-02 | Import validated twice: TS preview (UX) and `import_products` (authoritative, all-or-nothing)                          | Fast feedback without trusting the client                                                     |
| 2026-12-02 | Sign-in soft limit raised to 20/min/IP                                                                                 | Supabase Auth enforces its own limits; 10 was hit by legitimate test bursts                   |
| 2026-12-02 | Default PKCE `?code=` links are forwarded to `/auth/callback` by middleware                                            | Auth emails work before custom templates are configured                                       |
| 2026-12-02 | Tax rates are dated rules; changes create new rules (`change_tax_rate`), overlaps blocked by an exclusion constraint   | Historical correctness; no ambiguous "which rate applied?"                                    |
| 2026-12-02 | Rule specificity product > HS > category > buyer status; exempt/0% rules block less specific ones                      | Predictable overrides that match how rates are scoped                                         |
| 2026-12-02 | No compound taxes; % taxes on value excl. tax; per-unit levies on base quantity                                        | Confirmed requirement; keeps inclusive back-calculation exact                                 |
| 2026-12-02 | Inclusive pricing: rounding residual absorbed into the value                                                           | The customer pays exactly the price entered; taxes stay rate-exact                            |
| 2026-12-02 | Withheld taxes computed and shown but not added to totals                                                              | Deducted at payment time (Phase 4)                                                            |
| 2026-12-02 | One fixture file drives both TS and SQL engine tests (generated pgTAP)                                                 | Proves the two engines agree, as the brief requires                                           |
| 2026-12-02 | Cancel = post a full credit/debit note, then mark cancelled                                                            | Numbers stay gap-free and the stock/tax trail is complete                                     |
| 2026-12-02 | Purchase stock cost excludes sales tax                                                                                 | Input tax is reclaimable; cost reflects the true product cost                                 |
| 2026-12-02 | Credit limit is a warning, not a block                                                                                 | Owner's choice; avoids blocking urgent sales                                                  |
| 2026-12-02 | Invoice tables are RPC-write-only; editor totals are a preview, the server recomputes on save                          | One place for posting rules; the client cannot forge totals                                   |
| 2026-12-02 | Credit/debit notes reuse the original's tax date and buyer status                                                      | A return reverses exactly what was charged, even after a rate change                          |
| 2026-12-02 | Tax withheld by the payer is part of the payment and settles invoices like cash                                        | Matches how WHT certificates are reconciled against receivables                               |
| 2026-12-02 | Voided payments keep their number and allocations (inactive)                                                           | Gap-free receipts and a full audit trail                                                      |
| 2026-12-02 | FBR: sales credit note → FBR "Debit Note" with the original FBR number; purchases not reported                         | DI API v1.12 has only Sale Invoice / Debit Note; buyers don't report purchases                |
| 2026-12-02 | FBR token readable only with the service role; results recorded only by the server                                     | Tokens never reach the browser; FBR stamps can't be forged                                    |
| 2026-12-02 | Levies (e.g. petroleum levy) not sent to FBR; ST/FT/FED/ET mapped by tax code                                          | DI payload covers sales tax fields only                                                       |
| 2026-12-03 | RLS via `member_org_ids()` / `role_org_ids()` arrays instead of per-row helper calls                                   | 100× faster lists at 50k+ rows (10 s → 0.1 s) with identical rules; Supabase-recommended      |
| 2026-12-03 | Nonce CSP with `'strict-dynamic'`; every page dynamic (root layout reads headers)                                      | Blocks injected scripts; pages were already dynamic because of auth                           |
| 2026-12-03 | Error monitoring via structured logs + `/api/client-errors` + `/api/health` (no third-party SaaS)                      | Free, no extra data processor; Sentry's free tier can be added later via the same hook        |
| 2026-12-03 | Period lock via triggers on invoices / stock_movements / payments (P0010)                                              | Covers every write path (RPCs, imports, future code) without editing each function            |
| 2026-12-03 | Closing allowed only after the month ends; reopening needs a reason; snapshot kept                                     | Matches return filing; audit trail of why the books changed                                   |
| 2026-12-03 | Platform admin creates tenants only for existing accounts                                                              | No orphan orgs; owner signs up first, then gets the org                                       |
| 2026-12-03 | Report SQL hides cost/profit for sales & viewer roles                                                                  | Owner-approved default; enforced in the database, not only the UI                             |
| 2026-12-03 | Report filters navigate with a full page load                                                                          | Soft navigation occasionally dropped a filter change under load; reports are server-rendered  |
| 2026-12-03 | Chart colours = validated categorical slots 1–2 (`--series-1/2`), table view always available                          | CVD-safe in light and dark; orange is <3:1 in light, so a table view is required              |
| 2026-12-03 | Manufacturing cost = materials at weighted average + extra costs; recipe edits after use make a new version            | Matches the existing stock costing; history of orders stays explainable                       |
| 2026-12-03 | Production uses one warehouse for materials and output; shortages warn in the editor and block completion              | Owner-approved defaults; transfer stock first when materials sit elsewhere                    |
| 2026-12-09 | FED via a FED tax type with product rules; later taxes on value + FED via `in_base`                                    | Owner: sales tax applies to value incl. FED; FED on two products only                         |
| 2026-12-09 | Three print formats (A4, thermal receipt, price stickers) from one data loader, sizes in document settings             | Retail counter + labelling needs without a separate POS                                       |
| 2026-12-03 | Only owners (and brand-new sign-ups) can create organizations; admins and other staff cannot                           | Owner's call: staff must not spin up companies                                                |
| 2026-12-03 | Operations role = inventory ∪ sales, sees cost; no payments/tax/closing/users/settings                                 | Owner wanted one role for day-to-day operations without admin powers                          |
| 2026-12-03 | Cost (avg cost, movement cost, COGS, production cost, purchase documents) hidden from sales & viewer by RLS            | "Hidden on screen" was not enough; one Postgres role for all users rules out column grants    |
| 2026-12-03 | Trips don't move stock; an invoice is on at most one active trip; failed deliveries are released                       | Stock already left on posting; keeps delivery tracking separate from accounting               |
| 2026-12-03 | FBR e-invoicing left disabled; Phase 5 (vehicles/trips) deferred                                                       | Owner's call; revisit when needed                                                             |
| 2026-12-02 | Enum-scoped exclusion constraint uses an IMMUTABLE `tax_scope_key()` wrapper                                           | Enum→text casts are only STABLE; labels are never renamed                                     |

## 12. Known issues / TODO / next steps

> **Owner decisions (2026-12-03) — read before planning:**
>
> - **FBR e-invoicing stays OFF for now.** The code is built and tested (Phase 4B) but the owner will enable it later.
>   Do not enable it, prompt for tokens, or make FBR a dependency of other work. When asked: follow the FBR go-live
>   checklist below (Settings → FBR e-invoicing).
> - Phase 5 (vehicles, trips & deliveries) was deferred, then built on the owner's request (2026-12-03).
> - **Still deferred until FBR go-live:** opening-balance import, WHT certificates, manufacturing extras.
> - Resend is set up on `mail.darsbrothers.com` (RESEND_API_KEY / EMAIL_FROM on Vercel). Supabase Auth SMTP via Resend
>   and the auth email templates are still to do.

- **Deploying a phase:** run `supabase db push --remote` (from `backend/`) **before** the new frontend goes live.
  Phase 4A adds migration 0012 (invoices); 4B adds 0013 (payments) and 0014 (FBR + email log). Older frontends keep working.
- **Verification environment:** no Docker here, so `supabase start` was not used. Migrations, seed and **544 pgTAP
  assertions** ran on Postgres 16 with the Docker-less stub and on top of the real Supabase Auth (GoTrue v2.199) schema;
  **49 Playwright specs** ran against the production build talking to real GoTrue + PostgREST 13. Not exercised end-to-end:
  Supabase Storage (logo/product images), real email delivery. CI runs everything on the real stack.
- `frontend/src/types/database.ts` was generated from that stack; regenerate with `pnpm db:types` (now Prettier-formatted).
- PostgREST returns `numeric` as JSON numbers: reads beyond ~15 significant digits lose precision. All money math happens in
  SQL or decimal.js from strings; reads are for display. Revisit with `::text` view columns if very large values appear.
- Local test Postgres uses C collation (e.g. "n-Hexane" sorts after "Xylene"); Supabase uses a UTF-8 locale.
- Supabase's built-in SMTP only reaches project team members → set up Resend on `mail.darsbrothers.com`, paste the 5
  templates, then add `SUPABASE_SERVICE_ROLE_KEY` on Vercel for invitation emails.
- ~~CSP allowed `'unsafe-inline'` scripts~~ → nonce-based CSP since Phase 8.
- Rate limiter is per serverless instance (Supabase Auth limits are authoritative).
- Plan limits enforced: users, products, sales invoices per month (on posting). Storage limits later.
- **FBR go-live checklist:** register as a DI user in IRIS, get the sandbox token, set org NTN/province/address, give every
  product an HS code (with the FBR UoM on the HS code if it isn't KG/Litre/units), set customer provinces, pass the sandbox
  scenarios FBR assigns, then save the production token and switch Environment to Production. PRAL may require the
  server IP to be whitelisted: FBR calls go through Fixie (`FIXIE_URL`, undici ProxyAgent in `lib/einvoice/egress.ts`);
  register Fixie's two IPs in IRIS → Digital Invoicing → API Integration → IP Whitelisting. Settings → FBR has
  "Check outgoing IP". Integration mode chosen: API Integration with PRAL as (free) licensed integrator.
- The FBR DI logo must be the official image from FBR's technical document: save it as `frontend/public/fbr-di-logo.png`
  and it prints next to the QR. QR encodes the FBR invoice number (version 2, 1 inch).
- Existing organizations entered "Province" as free text before 4B: re-select it in Settings → Organization.
- Withholding is recorded as an amount on the receipt; WHT certificates and a tax-withheld report come with Reports (Phase 6).
- Party statements are receivable-style (Dr = owed to us); suppliers show Cr balances for what we owe.
- Converting a quotation re-prices taxes at the invoice date (rules in force then), by design.
- Seeded rates are the onboarding defaults: **enter real HS-code/product-specific rates and current per-liter levies** in
  Tax rules before invoicing. Demo-seed levies are illustrative.
- Further tax is seeded for `standard` items only; add rules if other categories attract it.
- Sign-in limiter: `AUTH_RATE_LIMIT_MULTIPLIER` (server env, default 1) relaxes it for e2e runs; never set it in production.
- Watch: `use-url-state` (data-table filters) still uses soft navigation; report filters were switched to full loads after
  an intermittent dropped navigation. If a list filter ever "doesn't apply", apply the same change there.
- Platform admins see tenants but can't open a tenant's data unless they are a member (by design); support access would be
  a separate, audited feature.
- Performance baseline (Phase 8, 60k invoices / 180k lines / 290k audit rows, local Postgres): invoice list 0.1 s,
  dashboard 0.25 s, reports 0.2–0.45 s, monthly records 0.8 s, activity 0.9 s. Reproduce with `scripts/perf/load.sql` then `scripts/perf/bench.sql` on a local database before big changes.
- Rate limits are in-memory per server instance (fine on Vercel Hobby); move to a shared store (e.g. Upstash free tier)
  if the app is ever scaled to many instances.
- Cost columns are hidden from sales/viewer in reports (SQL) and screens, but members can still read raw cost fields
  (`product_costs.avg_cost`, `stock_movements.unit_cost`, `invoice_lines.unit_cost`, production costs on orders) through
  the API. Production _extra cost lines_ are RLS-restricted. Tighten with column-restricted views if staff could misuse it.
- Manufacturing: by-products / multiple outputs, scrap returns and multi-warehouse orders are not supported yet.
- **Next:** nothing scheduled. Candidates when needed: Phase 5 (vehicles/trips), FBR go-live, auth email templates via
  Resend SMTP, data import for opening balances, WHT certificates report.

## 13. Changelog

### Owner delete + PDF fix (2026-12-11)

- 0028 tax on the gross value (`on_gross`) for advance income tax collected by suppliers. Test 250 (6).
- 0027 owner "Clear all records" (fresh start; optional master data). Test 240 (14).
- 0026 owner delete of any entry with stock/payment/return undo. Tests: 230 (38), shared +2, e2e +2.
- PDFs on Vercel: `outputFileTracingIncludes` adds pdfkit's standard fonts (missed by file tracing → "Cannot load
  the standard font Helvetica"); `outputFileTracingRoot` set to the monorepo root.

### FED tax on tax + print formats (2026-12-09)

- 0024 `in_base` + compounding engine (SQL + shared, parity), 0025 receipt/sticker settings. Receipt and sticker PDFs,
  Print menu, settings fields. Tests: 220 (6), parity +5 cases, shared +3 print/+5 tax, e2e `printing.spec.ts`.

### Owners-only organization creation (2026-12-03)

- 0023 trigger + `can_create_organization()`; UI hides "New organization" for staff and `/onboarding` explains why.
  Test 210 (7), e2e +1. Fix: production editor no longer sets the quantity after the recipe loads (raced with typing).

### Phase 5 + Operations role + cost hiding (2026-12-03)

- Database: 0020 (`operations` enum value), 0021 (operations in role checks; cost hidden from sales/viewer via RLS,
  side table and column grants; purchases hidden), 0022 (vehicles, trips, stops, expenses, views, RPCs, delivery
  report, invoice guard). Tests 190 (26) and 200 (34); 001/080/120/170/180 adjusted (cost reads, allowlist +9).
- Shared: `operations` role + descriptions, `purchases.view`, logistics constants, `tripLoad`, vehicle/trip/delivery
  schemas (+15 unit tests).
- App: Logistics → Delivery trips (list/filter/export, planner with invoice search, ordering, load vs capacity,
  expenses; detail with dispatch, per-stop delivered/not delivered, complete with km, cancel, expenses, printable trip
  sheet with signature lines) and Vehicles (add/edit/archive); invoice page shows its delivery; Reports → Deliveries;
  invite dialog explains each role; Purchases hidden from sales/viewer. Seed: `ops@demo.test`, two vehicles, two
  unused customers. e2e `logistics.spec.ts` (2), a11y +4 screens.

### Phase 9 — Manufacturing (2026-12-03)

- Database: 0018 (movement types), 0019 recipes, production orders, costing, where-used, two reports; `170_security`
  allowlist +9 RPCs. Test `180_manufacturing` (42 assertions): scaling parity, loops, versions, costing, short stock,
  closed month, roles, tenant isolation, reversal.
- Shared: `scaleRecipeQty`, `productionCost`, recipe/production schemas, `production.write`, movement & status labels
  (10 new unit tests).
- App: Manufacturing → Production (list, new/edit with planned vs used, stock check, extra costs, live cost estimate;
  detail with complete / reverse / delete) and Recipes (list, editor, versions, activate); product tab
  "Manufacturing" (its recipe + where it is used); Reports → Production (products made, materials consumed); Excel
  export of production orders and both reports; activity labels. e2e `manufacturing.spec.ts`; a11y scan +5 screens.

### Phase 8 — Hardening (2026-12-03)

- Security: catalog sweep (no gaps found beyond `org_today`/`is_period_closed` being callable → revoked), nonce CSP +
  violation reporting, secret scan (clean), API routes checked (all authenticate). Test `170_security` (9 assertions).
- Performance: bulk-loaded 60k invoices; invoice list 10 s → 0.1 s, payments list 3.6 s → 0.02 s, dashboard 14 s →
  0.25 s via set-based RLS (0017), view and dashboard rewrites, two indexes.
- Accessibility: axe WCAG 2.1 AA scan of 25 screens (light + dark) now clean and kept as an e2e test.
- Operations: restore drill (`scripts/restore-drill.sh`, passed on 577 MB in 35 s), `/api/health`, client error and CSP
  reporting, `global-error.tsx`, `docs/runbook.md`.

### Phase 7 — Monthly closing, activity, document settings, platform admin (2026-12-03)

- Database: 0016 periods + lock triggers + snapshot, `org_activity`, document settings, platform-admin RPCs. 36 new
  assertions. Test stub `storage.objects.metadata`.
- Frontend: `/periods` (+ Excel pack `/api/periods/pack`), `/activity`, `/settings/documents`, `/admin`; invoice editor
  defaults and PDF bank details/footer from document settings; `workbookResponse` (multi-sheet xlsx). 4 new Playwright specs.

### Phase 6 — Reports & dashboard (2026-12-03)

- Database: 0015 report and dashboard functions with SQL-level cost hiding. 24 new assertions.
- Frontend: live dashboard, `/reports` hub + sales, purchases, sales tax, stock, tax withheld pages; generic report
  table/filters, report export endpoint, print layout, breadcrumb labels. 6 new Playwright specs.
- Tooling: `AUTH_RATE_LIMIT_MULTIPLIER` for e2e; CI sets it.

### Phase 4B — Payments, statements, PDF, email, FBR (2026-12-02)

- Database: 0013 payments/allocations, settlement-status triggers, `party_statement`, `party_aging`, `payment_list`,
  updated `party_outstanding`/`cancel_invoice`; 0014 e-invoice settings/credentials/submissions, FBR stamp, email log.
  33 + 17 new assertions.
- Shared: payment schemas + `autoAllocate`, `amountInWords` (lakh/crore/arab), FBR payload builder + response parser,
  provinces. 20 new unit tests.
- Frontend: `/payments` (+ new, detail, aging), statements on parties, invoice PDF route, email dialog, FBR dialog and
  `/settings/fbr`, exports (payments, aging, statement). Mock FBR/Resend server for e2e. 7 new Playwright specs.

### Phase 4A — Invoices, quotations, returns (2026-12-02)

- Database: migration 0012 — invoice enums, `invoices`, `invoice_lines`, `invoice_line_taxes`, guard triggers, RPCs
  (`save_invoice`, `post_invoice`, `create_return_note`, `cancel_invoice`, `convert_quotation`, `delete_invoice_draft`,
  `invoice_line_tax_specs`, `party_outstanding`), `invoice_list` view, `parties.payment_terms_days`. 38 new assertions.
- Shared: invoice schemas and constants (kinds, statuses, labels, capability per kind). 6 unit tests.
- Frontend: `/sales`, `/purchases`, `/quotations` (list, new, view, edit), invoice editor, party picker, return and
  cancel dialogs, invoice export, payment terms on parties. 5 new Playwright specs.

### Phase 3 — Tax engine (2026-12-02)

- Database: migration 0011 — `tax_types`, `tax_rules` (exclusion constraint on overlapping scope/dates, shape validated
  against the type), RLS (accountant+ write), default taxes seeded per org and backfilled, `resolve_tax_rules`,
  `compute_tax_line`, `preview_line_tax`, `change_tax_rate`. 27 rule/resolution assertions + 97 generated parity assertions.
- Shared: `computeTaxLine` / `sumTaxLines`, tax schemas and enums, 19 hand-computed fixture cases (inclusive/exclusive,
  exempt, zero-rated, per-liter in drums and per gallon, further tax, withholding, discounts, returns, rounding).
- Frontend: `/tax` rules screen and calculator; product search returns rates. 4 new Playwright specs.
- Tooling: `pnpm gen:tax-parity`; CI checks the generated parity test is current.

### Phase 2 — Master data & stock ledger (2026-12-02)

- Database: migrations 0009 (units, categories, brands, HS codes, warehouses, products, packaging, parties, RLS, tenant
  trigger helper) and 0010 (insert-only stock ledger, WAC + level caches, per-org defaults with backfill, product plan
  limit, stock RPCs, `security_invoker` list views, atomic bulk import). 45 new pgTAP assertions.
- Shared: master-data Zod schemas, unit conversion, weighted-average cost (SQL parity cases), import header aliases and row
  validation, CSV writer with formula-injection guard; capabilities for master data, HS codes, cost visibility.
- Frontend: reusable URL-driven `DataTable`, products (list, form, packaging editor, stock tab, history, image), master
  data, customers/suppliers, stock page + ledger, opening/adjust/transfer dialogs with unit-conversion preview, CSV/XLSX
  import wizard, `/api/export/*`, ⌘K record search, mobile table fixes. 5 new unit tests, 6 new Playwright specs.
- Fixes: default-template auth links (`?code=`) now sign in; server/client module-boundary bug on master data caught by e2e.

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
