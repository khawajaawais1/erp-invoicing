-- =============================================================================
-- 0007 · Storage: org-assets bucket (logos now; product images in Phase 2)
-- =============================================================================
-- Object paths MUST start with the organization id: <org_id>/<kind>/<file>.
-- Bucket limits mirror UPLOAD_LIMITS in packages/shared/src/constants.ts; the
-- Server Action validates too (defence in depth).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('org-assets', 'org-assets', false, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- First path segment as uuid, or null when it isn't one (never raises inside a policy).
create or replace function public.storage_org_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;

create policy org_assets_select on storage.objects
  for select to authenticated
  using (bucket_id = 'org-assets' and public.is_org_member(public.storage_org_id(name)));

create policy org_assets_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'org-assets' and public.is_org_member(public.storage_org_id(name), 'admin'));

create policy org_assets_update on storage.objects
  for update to authenticated
  using (bucket_id = 'org-assets' and public.is_org_member(public.storage_org_id(name), 'admin'))
  with check (bucket_id = 'org-assets' and public.is_org_member(public.storage_org_id(name), 'admin'));

create policy org_assets_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'org-assets' and public.is_org_member(public.storage_org_id(name), 'admin'));
