-- =============================================================================
-- 0006 · Tenancy RPCs (SECURITY DEFINER, each performs its own authorization)
-- =============================================================================
-- Error codes raised (mapped in packages/shared/src/errors.ts → fromPostgresError):
--   42501 forbidden · P0002 not found · 22023 invalid parameter · 23505 conflict
--   P0011 plan limit reached
-- =============================================================================

-- ---------------------------------------------------------------- create_organization
create or replace function public.create_organization(
  p_name text,
  p_slug text,
  p_legal_name text default null,
  p_ntn text default null,
  p_strn text default null,
  p_address jsonb default '{}'::jsonb,
  p_currency_code text default 'PKR',
  p_locale text default 'en-PK',
  p_timezone text default 'Asia/Karachi',
  p_fiscal_year_start_month smallint default 7,
  p_invoice_prefix text default 'INV',
  p_default_sales_tax_rate numeric default 18,
  p_default_further_tax_rate numeric default 4
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_plan uuid;
  v_org public.organizations;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  if p_default_sales_tax_rate not between 0 and 100 or p_default_further_tax_rate not between 0 and 100 then
    raise exception 'Tax rates must be between 0 and 100' using errcode = '22023';
  end if;
  -- Abuse guard on the free tier: a user may own at most 5 organizations.
  if (select count(*) from public.organization_members
      where user_id = v_uid and role = 'owner') >= 5 then
    raise exception 'You already own the maximum number of organizations' using errcode = 'P0011';
  end if;

  select id into v_plan from public.plans where is_default limit 1;

  insert into public.organizations (
    name, slug, legal_name, ntn, strn, address, currency_code, locale, timezone,
    fiscal_year_start_month, invoice_prefix, plan_id, settings, onboarding_completed
  ) values (
    trim(p_name), lower(trim(p_slug)), nullif(trim(p_legal_name), ''), nullif(trim(p_ntn), ''),
    nullif(trim(p_strn), ''), coalesce(p_address, '{}'::jsonb), upper(p_currency_code),
    p_locale, p_timezone, p_fiscal_year_start_month, upper(p_invoice_prefix), v_plan,
    jsonb_build_object(
      'default_sales_tax_rate', p_default_sales_tax_rate,
      'default_further_tax_rate', p_default_further_tax_rate
    ),
    true
  )
  returning * into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org.id, v_uid, 'owner');

  update public.profiles set last_active_org_id = v_org.id where id = v_uid;

  return v_org;
end;
$$;

-- ---------------------------------------------------------------- my_organizations
-- Lists every org the user belongs to, including suspended ones (so the UI can say why
-- access is blocked). RLS on organizations would hide suspended orgs.
create or replace function public.my_organizations()
returns table (
  id uuid,
  name text,
  slug text,
  logo_path text,
  role public.org_role,
  member_status public.member_status,
  org_status public.org_status,
  currency_code text,
  locale text,
  timezone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.name, o.slug::text, o.logo_path, m.role, m.status, o.status,
         o.currency_code::text, o.locale, o.timezone
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.user_id = (select auth.uid())
    and o.deleted_at is null
  order by o.name;
$$;

-- ---------------------------------------------------------------- set_active_organization
create or replace function public.set_active_organization(p_org_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;
  update public.profiles set last_active_org_id = p_org_id where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------- invitations
-- Returns the RAW token exactly once; only its SHA-256 is stored.
create or replace function public.create_invitation(
  p_org_id uuid,
  p_email text,
  p_role public.org_role
)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email extensions.citext := lower(trim(p_email));
  v_max_users int;
  v_used int;
  v_inv public.invitations;
begin
  if not public.is_org_member(p_org_id, 'admin') then
    raise exception 'Only owners and admins can invite members' using errcode = '42501';
  end if;
  if p_role = 'owner' then
    raise exception 'Ownership cannot be granted by invitation' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.organization_members m
    join auth.users u on u.id = m.user_id
    where m.organization_id = p_org_id and lower(u.email) = v_email
  ) then
    raise exception 'This person is already a member' using errcode = '23505';
  end if;

  select p.max_users into v_max_users
  from public.organizations o join public.plans p on p.id = o.plan_id
  where o.id = p_org_id;
  select
    (select count(*) from public.organization_members where organization_id = p_org_id and status = 'active')
    + (select count(*) from public.invitations i where i.organization_id = p_org_id
         and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
         and i.email <> v_email)
    into v_used;
  if v_used >= v_max_users then
    raise exception 'Your plan allows % users' , v_max_users using errcode = 'P0011';
  end if;

  -- Replace any pending invitation for the same email.
  update public.invitations i set revoked_at = now()
  where i.organization_id = p_org_id and i.email = v_email
    and i.accepted_at is null and i.revoked_at is null;

  insert into public.invitations (organization_id, email, role, token_hash, invited_by)
  values (p_org_id, v_email, p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid())
  returning * into v_inv;

  return query select v_inv.id, v_token, v_inv.expires_at;
end;
$$;

-- Public preview for the accept-invite page (token holder only; reveals no secrets).
create or replace function public.get_invitation_preview(p_token text)
returns table (
  organization_name text,
  role public.org_role,
  email text,
  is_valid boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, i.role, i.email::text,
         (i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) as is_valid
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

create or replace function public.accept_invitation(p_token text)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_user_email text;
  v_inv public.invitations;
  v_org public.organizations;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_inv from public.invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;

  if not found or v_inv.revoked_at is not null then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'Invitation has already been used' using errcode = '22023';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'Invitation has expired' using errcode = '22023';
  end if;

  select email into v_user_email from auth.users where id = v_uid;
  if lower(v_user_email) <> lower(v_inv.email::text) then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_inv.organization_id, v_uid, v_inv.role)
  on conflict (organization_id, user_id) do update
    set role = excluded.role, status = 'active';

  update public.invitations
  set accepted_at = now(), accepted_by = v_uid
  where id = v_inv.id;

  update public.profiles set last_active_org_id = v_inv.organization_id where id = v_uid;

  select * into v_org from public.organizations where id = v_inv.organization_id;
  return v_org;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.invitations where id = p_invitation_id;
  if v_org is null or not public.is_org_member(v_org, 'admin') then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;
  update public.invitations set revoked_at = now()
  where id = p_invitation_id and accepted_at is null and revoked_at is null;
end;
$$;

-- ---------------------------------------------------------------- member management
-- Rules: admins manage non-owners; only owners grant/revoke ownership or touch owners;
-- an org can never be left without an active owner.
create or replace function public.change_member_role(p_member_id uuid, p_role public.org_role)
returns public.organization_members
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.organization_members;
  v_actor_role public.org_role;
begin
  select * into v_target from public.organization_members where id = p_member_id for update;
  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  v_actor_role := public.current_org_role(v_target.organization_id);
  if v_actor_role is null or public.org_role_rank(v_actor_role) < public.org_role_rank('admin') then
    raise exception 'Only owners and admins can change roles' using errcode = '42501';
  end if;
  if (v_target.role = 'owner' or p_role = 'owner') and v_actor_role <> 'owner' then
    raise exception 'Only owners can grant or revoke ownership' using errcode = '42501';
  end if;
  if v_target.role = 'owner' and p_role <> 'owner' and (
    select count(*) from public.organization_members
    where organization_id = v_target.organization_id and role = 'owner' and status = 'active'
  ) <= 1 then
    raise exception 'An organization must keep at least one owner' using errcode = '22023';
  end if;

  update public.organization_members set role = p_role where id = p_member_id
  returning * into v_target;
  return v_target;
end;
$$;

-- Removes a member. Members may remove themselves (leave); otherwise admin rules apply.
create or replace function public.remove_member(p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.organization_members;
  v_actor_role public.org_role;
begin
  select * into v_target from public.organization_members where id = p_member_id for update;
  if not found then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;

  if v_target.user_id <> auth.uid() then
    v_actor_role := public.current_org_role(v_target.organization_id);
    if v_actor_role is null or public.org_role_rank(v_actor_role) < public.org_role_rank('admin') then
      raise exception 'Only owners and admins can remove members' using errcode = '42501';
    end if;
    if v_target.role = 'owner' and v_actor_role <> 'owner' then
      raise exception 'Only owners can remove an owner' using errcode = '42501';
    end if;
  end if;

  if v_target.role = 'owner' and (
    select count(*) from public.organization_members
    where organization_id = v_target.organization_id and role = 'owner' and status = 'active'
  ) <= 1 then
    raise exception 'An organization must keep at least one owner' using errcode = '22023';
  end if;

  delete from public.organization_members where id = p_member_id;
  update public.profiles set last_active_org_id = null
  where id = v_target.user_id and last_active_org_id = v_target.organization_id;
end;
$$;

-- ---------------------------------------------------------------- numbering
-- Gap-free numbering: INSERT … ON CONFLICT DO UPDATE takes a row lock that is held
-- until the calling transaction ends, serialising concurrent posts. If the posting
-- transaction rolls back, the increment rolls back too, so no gaps appear.
-- Internal only: called from posting functions (Phase 4), never directly by clients.
create or replace function public.next_document_number(
  p_org_id uuid,
  p_doc_type text,
  p_doc_date date
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org public.organizations;
  v_fy int;
  v_seq bigint;
  v_prefix text;
begin
  select * into v_org from public.organizations where id = p_org_id;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0002';
  end if;

  v_fy := public.fiscal_year_of(p_doc_date, v_org.fiscal_year_start_month);

  insert into public.document_sequences as s (organization_id, doc_type, fiscal_year, last_value)
  values (p_org_id, p_doc_type, v_fy, 1)
  on conflict (organization_id, doc_type, fiscal_year)
  do update set last_value = s.last_value + 1, updated_at = now()
  returning s.last_value into v_seq;

  v_prefix := case when p_doc_type = 'INV' then v_org.invoice_prefix else p_doc_type end;
  return v_prefix || '-' || v_fy::text || '-' || lpad(v_seq::text, 6, '0');
end;
$$;

-- ---------------------------------------------------------------- grants
revoke all on function public.create_organization(text, text, text, text, text, jsonb, text, text, text, smallint, text, numeric, numeric) from public, anon;
revoke all on function public.my_organizations() from public, anon;
revoke all on function public.set_active_organization(uuid) from public, anon;
revoke all on function public.create_invitation(uuid, text, public.org_role) from public, anon;
revoke all on function public.accept_invitation(text) from public, anon;
revoke all on function public.revoke_invitation(uuid) from public, anon;
revoke all on function public.change_member_role(uuid, public.org_role) from public, anon;
revoke all on function public.remove_member(uuid) from public, anon;
revoke all on function public.next_document_number(uuid, text, date) from public, anon, authenticated;
revoke all on function public.get_invitation_preview(text) from public;

grant execute on function public.create_organization(text, text, text, text, text, jsonb, text, text, text, smallint, text, numeric, numeric) to authenticated;
grant execute on function public.my_organizations() to authenticated;
grant execute on function public.set_active_organization(uuid) to authenticated;
grant execute on function public.create_invitation(uuid, text, public.org_role) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.change_member_role(uuid, public.org_role) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.get_invitation_preview(text) to anon, authenticated;
