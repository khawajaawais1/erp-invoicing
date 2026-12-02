-- =============================================================================
-- 0005 · Row Level Security for core tables
-- =============================================================================
-- Rule: RLS is enabled on EVERY table in public (a pgTAP test enforces this).
-- Policies target `authenticated` only; `anon` gets nothing.
-- Writes to members/invitations/sequences go through SECURITY DEFINER RPCs that
-- perform their own role checks, so those tables have no direct write policies.
-- =============================================================================

alter table public.plans enable row level security;
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.organization_members enable row level security;
alter table public.invitations enable row level security;
alter table public.document_sequences enable row level security;
alter table public.audit_logs enable row level security;

-- ---------------------------------------------------------------- plans
create policy plans_select on public.plans
  for select to authenticated using (true);
create policy plans_admin_write on public.plans
  for all to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));

-- ---------------------------------------------------------------- organizations
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id) or (select public.is_platform_admin()));

-- INSERT happens only through public.create_organization().
create policy organizations_update on public.organizations
  for update to authenticated
  using (public.is_org_member(id, 'admin'))
  with check (public.is_org_member(id, 'admin'));

-- Column-level guard: tenants can never change plan, status, slug or deletion flags.
revoke insert, update, delete on public.organizations from anon, authenticated;
grant update (
  name, legal_name, ntn, strn, address, logo_path, currency_code, locale, timezone,
  fiscal_year_start_month, invoice_prefix, settings, onboarding_completed
) on public.organizations to authenticated;

-- ---------------------------------------------------------------- profiles
create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or public.shares_org_with(id)
    or (select public.is_platform_admin())
  );
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, avatar_path) on public.profiles to authenticated;

-- ---------------------------------------------------------------- platform_admins
create policy platform_admins_select on public.platform_admins
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_platform_admin()));
revoke insert, update, delete on public.platform_admins from anon, authenticated;

-- ---------------------------------------------------------------- organization_members
create policy organization_members_select on public.organization_members
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_org_member(organization_id));
revoke insert, update, delete on public.organization_members from anon, authenticated;

-- ---------------------------------------------------------------- invitations
create policy invitations_select on public.invitations
  for select to authenticated
  using (public.is_org_member(organization_id, 'admin'));
revoke insert, update, delete on public.invitations from anon, authenticated;
-- token_hash is never readable by clients, even admins.
revoke select on public.invitations from anon, authenticated;
grant select (
  id, organization_id, email, role, expires_at, accepted_at, accepted_by, revoked_at,
  invited_by, created_at, updated_at, created_by, updated_by
) on public.invitations to authenticated;

-- ---------------------------------------------------------------- document_sequences
-- No policies: only SECURITY DEFINER functions may touch it.
revoke all on public.document_sequences from anon, authenticated;

-- ---------------------------------------------------------------- audit_logs
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (
    public.is_org_member(organization_id, 'admin')
    or (select public.is_platform_admin())
  );
revoke insert, update, delete, truncate on public.audit_logs from anon, authenticated;

-- anon has no business with any core table.
revoke all on public.plans, public.organizations, public.profiles, public.platform_admins,
  public.organization_members, public.invitations, public.audit_logs from anon;
