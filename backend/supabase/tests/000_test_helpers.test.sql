-- Test helpers (schema `tests`). Runs first and COMMITS so later files can use them.
-- Only ever created in local/CI test databases.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Create an auth user (profile is created by the on_auth_user_created trigger).
create or replace function tests.create_user(p_email text, p_full_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_id, p_email, jsonb_build_object('full_name', coalesce(p_full_name, split_part(p_email, '@', 1))));
  return v_id;
end $$;

-- Impersonate a signed-in user for the rest of the transaction.
create or replace function tests.authenticate_as(p_user_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
end $$;

create or replace function tests.authenticate_as_anon()
returns void language plpgsql set search_path = '' as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end $$;

create or replace function tests.clear_authentication()
returns void language plpgsql set search_path = '' as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Create an org owned by p_owner (runs as that user, via the real RPC).
create or replace function tests.create_org(p_owner uuid, p_slug text)
returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid;
begin
  perform tests.authenticate_as(p_owner);
  select (public.create_organization(initcap(replace(p_slug, '-', ' ')), p_slug)).id into v_id;
  perform tests.clear_authentication();
  return v_id;
end $$;

-- Add a member directly (as superuser) — for arranging test state.
create or replace function tests.add_member(p_org uuid, p_user uuid, p_role public.org_role)
returns uuid language sql set search_path = '' as $$
  insert into public.organization_members (organization_id, user_id, role)
  values (p_org, p_user, p_role) returning id;
$$;

-- Read a value clients can no longer see (cost columns), as superuser.
create or replace function tests.line_cost(p_invoice_id uuid)
returns numeric language sql security definer set search_path = '' as $$
  select unit_cost from public.invoice_lines where invoice_id = p_invoice_id order by line_no limit 1;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select pass('test helpers installed');
select * from finish();
commit;
