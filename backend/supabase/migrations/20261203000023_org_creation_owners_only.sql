-- =============================================================================
-- 0023 · Only owners create organizations
--   A signed-in user may create an organization when they own one already, have
--   no organization at all (a new customer signing up), or are a platform admin.
--   Staff who only hold other roles (admin, accountant, operations, …) may not.
--   Enforced on INSERT so every path (create_organization, future RPCs) obeys it;
--   superuser/service work (seed, migrations) has no auth.uid() and is unaffected.
-- =============================================================================

-- Mirrors canCreateOrganization() in packages/shared/src/roles.ts
create or replace function public.can_create_organization()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    public.is_platform_admin()
    or exists (select 1 from public.organization_members m
               where m.user_id = (select auth.uid()) and m.role = 'owner' and m.status = 'active')
    or not exists (select 1 from public.organization_members m
                   where m.user_id = (select auth.uid()) and m.status = 'active')
  );
$$;
revoke all on function public.can_create_organization() from public, anon;
grant execute on function public.can_create_organization() to authenticated;

create or replace function public.tg_organizations_creator_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.can_create_organization() then
    raise exception 'Only owners can create a new organization. Ask your company owner.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.tg_organizations_creator_guard() from public, anon, authenticated;
create trigger organizations_creator_guard before insert on public.organizations
  for each row execute function public.tg_organizations_creator_guard();
