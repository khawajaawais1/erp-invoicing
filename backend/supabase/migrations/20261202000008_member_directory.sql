-- =============================================================================
-- 0008 · Member directory (names + emails for the members screen)
-- =============================================================================
-- auth.users is never exposed to clients; this function returns only the
-- members of an org the caller belongs to.
-- =============================================================================

create or replace function public.org_member_directory(p_org_id uuid)
returns table (
  member_id uuid,
  user_id uuid,
  email text,
  full_name text,
  avatar_path text,
  role public.org_role,
  status public.member_status,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_org_member(p_org_id) then
    raise exception 'Not a member of this organization' using errcode = '42501';
  end if;

  return query
  select m.id, m.user_id, u.email::text, p.full_name, p.avatar_path, m.role, m.status, m.created_at
  from public.organization_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.id = m.user_id
  where m.organization_id = p_org_id
  order by public.org_role_rank(m.role) desc, coalesce(p.full_name, u.email::text);
end;
$$;

revoke all on function public.org_member_directory(uuid) from public, anon;
grant execute on function public.org_member_directory(uuid) to authenticated;
