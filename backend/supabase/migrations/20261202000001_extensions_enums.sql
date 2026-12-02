-- =============================================================================
-- 0001 · Extensions, enums and pure helper functions
-- =============================================================================
-- Conventions (see super.md → Conventions):
--   * snake_case, plural table names, uuid PKs (gen_random_uuid()), timestamptz.
--   * Money numeric(18,4); quantities numeric(18,6). Never float.
--   * Every function sets `search_path = ''` and fully qualifies references.
-- =============================================================================

create schema if not exists extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
-- MUST stay in sync with packages/shared/src/roles.ts (ORG_ROLES / ROLE_RANK).
create type public.org_role as enum ('owner', 'admin', 'accountant', 'sales', 'inventory', 'viewer');
create type public.member_status as enum ('active', 'disabled');
create type public.org_status as enum ('active', 'suspended');
create type public.audit_action as enum ('insert', 'update', 'delete');

comment on type public.org_role is
  'owner > admin > accountant > viewer are hierarchical; sales and inventory are lateral (rank 40).';

-- -----------------------------------------------------------------------------
-- Pure helpers
-- -----------------------------------------------------------------------------

-- Numeric rank of a role. sales/inventory share a rank but are NOT interchangeable:
-- use has_org_role() for lateral checks.
create or replace function public.org_role_rank(p_role public.org_role)
returns smallint
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case p_role
    when 'owner' then 100
    when 'admin' then 80
    when 'accountant' then 60
    when 'sales' then 40
    when 'inventory' then 40
    when 'viewer' then 10
  end::smallint;
$$;

-- Fiscal year label = calendar year in which the fiscal year ENDS (FBR convention).
-- Mirrors packages/shared/src/fiscal.ts → fiscalYearOf().
create or replace function public.fiscal_year_of(p_date date, p_start_month smallint)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case
    when p_start_month = 1 then extract(year from p_date)::int
    when extract(month from p_date)::int >= p_start_month then extract(year from p_date)::int + 1
    else extract(year from p_date)::int
  end;
$$;

-- Generic trigger: maintains created_at/created_by/updated_at/updated_by.
-- created_* are immutable after insert. auth.uid() is null for service-role/system writes.
create or replace function public.tg_set_audit_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), new.updated_by);
  end if;
  return new;
end;
$$;

comment on function public.tg_set_audit_columns() is
  'BEFORE INSERT OR UPDATE trigger for tables with created_at/created_by/updated_at/updated_by.';
