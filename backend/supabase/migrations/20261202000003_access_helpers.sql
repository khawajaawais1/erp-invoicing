-- =============================================================================
-- 0003 · Access-control helpers used by every RLS policy
-- =============================================================================
-- All helpers are SECURITY DEFINER (so they can read organization_members without
-- recursing into its own RLS) and STABLE (so Postgres caches them per statement).
-- They depend only on auth.uid() — callers can never check on behalf of someone else.
-- =============================================================================

-- True when the current user is a platform super-admin.
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.platform_admins pa where pa.user_id = (select auth.uid())
  );
$$;

-- Current user's role in an ACTIVE, non-deleted org (null when not an active member).
create or replace function public.current_org_role(p_org_id uuid)
returns public.org_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.organization_members m
  join public.organizations o on o.id = m.organization_id
  where m.organization_id = p_org_id
    and m.user_id = (select auth.uid())
    and m.status = 'active'
    and o.status = 'active'
    and o.deleted_at is null;
$$;

-- Hierarchical check: member of p_org_id with rank >= p_min_role.
-- Suspended / deleted orgs and disabled memberships always return false.
create or replace function public.is_org_member(
  p_org_id uuid,
  p_min_role public.org_role default 'viewer'
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    public.org_role_rank(public.current_org_role(p_org_id)) >= public.org_role_rank(p_min_role),
    false
  );
$$;

-- Lateral check: member whose role is in p_roles. owner and admin always pass.
create or replace function public.has_org_role(p_org_id uuid, p_roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select r in ('owner', 'admin') or r = any (p_roles)
     from (select public.current_org_role(p_org_id) as r) x
     where r is not null),
    false
  );
$$;

-- True when the current user and p_user_id share at least one org (to show names/avatars).
create or replace function public.shares_org_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members me
    join public.organization_members them on them.organization_id = me.organization_id
    where me.user_id = (select auth.uid())
      and me.status = 'active'
      and them.user_id = p_user_id
  );
$$;

comment on function public.is_org_member(uuid, public.org_role) is
  'RLS helper: current user is an active member of an active org with at least p_min_role.';
comment on function public.has_org_role(uuid, public.org_role[]) is
  'RLS helper for lateral roles (sales, inventory): owner/admin always pass.';

-- Helpers are callable by signed-in users (needed inside RLS) but not anon.
revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.current_org_role(uuid) from public, anon;
revoke all on function public.is_org_member(uuid, public.org_role) from public, anon;
revoke all on function public.has_org_role(uuid, public.org_role[]) from public, anon;
revoke all on function public.shares_org_with(uuid) from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.current_org_role(uuid) to authenticated;
grant execute on function public.is_org_member(uuid, public.org_role) to authenticated;
grant execute on function public.has_org_role(uuid, public.org_role[]) to authenticated;
grant execute on function public.shares_org_with(uuid) to authenticated;
