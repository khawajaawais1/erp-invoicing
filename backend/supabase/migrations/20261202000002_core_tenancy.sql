-- =============================================================================
-- 0002 · Core tenancy: plans, organizations, profiles, members, invitations,
--        platform admins, document sequences
-- =============================================================================

-- -----------------------------------------------------------------------------
-- plans — set by the platform super-admin; limits checked in RPCs.
-- -----------------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  max_users integer not null check (max_users > 0),
  max_products integer not null check (max_products > 0),
  max_invoices_per_month integer not null check (max_invoices_per_month > 0),
  max_storage_mb integer not null check (max_storage_mb > 0),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create unique index plans_single_default on public.plans (is_default) where is_default;

create trigger plans_audit_columns before insert or update on public.plans
  for each row execute function public.tg_set_audit_columns();

insert into public.plans (code, name, max_users, max_products, max_invoices_per_month, max_storage_mb, is_default)
values
  ('free', 'Free', 3, 200, 300, 100, true),
  ('standard', 'Standard', 10, 5000, 5000, 1000, false),
  ('unlimited', 'Unlimited', 1000, 1000000, 1000000, 100000, false);

-- -----------------------------------------------------------------------------
-- organizations — the tenant root. Every business table references it.
-- -----------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug extensions.citext not null unique
    check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$')
    -- Mirrors RESERVED_SLUGS in packages/shared/src/constants.ts (top-level app routes).
    check (slug::text not in ('admin', 'api', 'app', 'auth', 'login', 'logout', 'signup', 'onboarding', 'settings', 'accept-invite', 'verify', 'magic-link', 'forgot-password', 'reset-password', 'suspended', 'static', 'public', 'www', 'help', 'support', 'billing')),
  legal_name text check (char_length(legal_name) <= 200),
  ntn text check (ntn ~ '^[A-Za-z0-9-]{3,30}$'),
  strn text check (strn ~ '^[A-Za-z0-9-]{3,30}$'),
  address jsonb not null default '{}'::jsonb check (jsonb_typeof(address) = 'object'),
  logo_path text,
  currency_code char(3) not null default 'PKR' check (currency_code ~ '^[A-Z]{3}$'),
  locale text not null default 'en-PK',
  timezone text not null default 'Asia/Karachi',
  fiscal_year_start_month smallint not null default 7 check (fiscal_year_start_month between 1 and 12),
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Z0-9-]{1,10}$'),
  -- Free-form org preferences (default tax rates until Phase 3 tax rules, number formats…).
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  plan_id uuid not null references public.plans (id) on delete restrict,
  status public.org_status not null default 'active',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  deleted_at timestamptz
);
create index organizations_plan_id_idx on public.organizations (plan_id);
create index organizations_status_idx on public.organizations (status) where deleted_at is null;

create trigger organizations_audit_columns before insert or update on public.organizations
  for each row execute function public.tg_set_audit_columns();

comment on table public.organizations is 'Tenant root. All business tables carry organization_id → organizations.id.';

-- -----------------------------------------------------------------------------
-- profiles — 1:1 with auth.users, created by trigger on sign-up.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  avatar_path text,
  last_active_org_id uuid references public.organizations (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create index profiles_last_active_org_idx on public.profiles (last_active_org_id);

create trigger profiles_audit_columns before insert or update on public.profiles
  for each row execute function public.tg_set_audit_columns();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, created_by, updated_by)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120), ''),
    new.id,
    new.id
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- platform_admins — the SaaS operator(s). Managed with SQL / service role only.
-- -----------------------------------------------------------------------------
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- organization_members — user ↔ org with role. Mutated only via RPCs.
-- -----------------------------------------------------------------------------
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.org_role not null,
  status public.member_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, user_id)
);
-- Hot path for every RLS check: (user_id, organization_id) with role & status.
create index organization_members_user_org_idx
  on public.organization_members (user_id, organization_id) include (role, status);

create trigger organization_members_audit_columns before insert or update on public.organization_members
  for each row execute function public.tg_set_audit_columns();

-- -----------------------------------------------------------------------------
-- invitations — only the SHA-256 of the token is stored.
-- -----------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email extensions.citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.org_role not null check (role <> 'owner'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);
create unique index invitations_one_pending_per_email
  on public.invitations (organization_id, email)
  where accepted_at is null and revoked_at is null;
create index invitations_org_idx on public.invitations (organization_id, created_at desc);

create trigger invitations_audit_columns before insert or update on public.invitations
  for each row execute function public.tg_set_audit_columns();

-- -----------------------------------------------------------------------------
-- document_sequences — gap-free counters per org / document type / fiscal year.
-- Only touched by public.next_document_number() inside the posting transaction:
-- the row lock serialises concurrent posts and a rollback releases the number.
-- -----------------------------------------------------------------------------
create table public.document_sequences (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  doc_type text not null check (doc_type ~ '^[A-Z]{2,5}$'),
  fiscal_year integer not null check (fiscal_year between 2000 and 2200),
  last_value bigint not null default 0 check (last_value >= 0),
  updated_at timestamptz not null default now(),
  primary key (organization_id, doc_type, fiscal_year)
);
