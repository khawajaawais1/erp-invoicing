-- =============================================================================
-- 0014 · FBR Digital Invoicing adapter + invoice email log (Phase 4B)
--   einvoice_settings     per-org switch, environment, default sandbox scenario
--   einvoice_credentials  FBR bearer token — NO client access at all (RLS on, no
--                         policies, privileges revoked). Only the app server reads
--                         it with the service-role key; clients can only set it.
--   einvoice_submissions  every attempt with request/response (audit trail)
--   invoices.fbr_*        FBR invoice number (IRN) once accepted
--   invoice_emails        who emailed which document to whom
-- =============================================================================

alter table public.invoices
  add column fbr_invoice_number text,
  add column fbr_environment text check (fbr_environment in ('sandbox', 'production')),
  add column fbr_submitted_at timestamptz;
create unique index invoices_fbr_number_key on public.invoices (fbr_invoice_number) where fbr_invoice_number is not null;

-- posted documents stay immutable, except the FBR stamp written by record_einvoice_result
create or replace function public.tg_invoices_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_free text[] := array['status', 'amount_paid', 'credited_total', 'balance', 'cancelled_at', 'cancelled_by', 'cancel_reason',
                         'updated_at', 'updated_by'];
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Only drafts can be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if current_setting('erp.einvoice', true) = 'on' then
    v_free := v_free || array['fbr_invoice_number', 'fbr_environment', 'fbr_submitted_at'];
  end if;
  if old.status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    if (to_jsonb(new) - v_free) is distinct from (to_jsonb(old) - v_free) then
      raise exception 'Posted documents cannot be edited; issue a credit or debit note instead' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- settings
create table public.einvoice_settings (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default false,
  environment text not null default 'sandbox' check (environment in ('sandbox', 'production')),
  default_scenario text check (default_scenario ~ '^SN[0-9]{3}$'),
  auto_submit boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.einvoice_settings enable row level security;
create policy einvoice_settings_select on public.einvoice_settings for select to authenticated
  using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.einvoice_settings from anon, authenticated;
revoke all on public.einvoice_settings from anon;

create table public.einvoice_credentials (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  environment text not null check (environment in ('sandbox', 'production')),
  token text not null check (char_length(token) between 10 and 4000),
  token_hint text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (organization_id, environment)
);
alter table public.einvoice_credentials enable row level security;
-- deliberately no policies: only the service role (which bypasses RLS) can read it
revoke all on public.einvoice_credentials from public, anon, authenticated;
grant select on public.einvoice_credentials to service_role;

-- ---------------------------------------------------------------- submissions
create table public.einvoice_submissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null,
  environment text not null check (environment in ('sandbox', 'production')),
  action text not null default 'post' check (action in ('validate', 'post')),
  scenario_id text,
  status text not null check (status in ('accepted', 'valid', 'rejected', 'error')),
  http_status integer,
  fbr_invoice_number text,
  errors text[] not null default '{}',
  request jsonb not null,
  response jsonb,
  duration_ms integer,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  unique (organization_id, id),
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id) on delete cascade
);
create index einvoice_submissions_invoice_idx on public.einvoice_submissions (invoice_id, created_at desc);
alter table public.einvoice_submissions enable row level security;
create policy einvoice_submissions_select on public.einvoice_submissions for select to authenticated
  using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.einvoice_submissions from anon, authenticated;
revoke all on public.einvoice_submissions from anon;

-- ---------------------------------------------------------------- emails
create table public.invoice_emails (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  invoice_id uuid not null,
  to_addresses text[] not null check (cardinality(to_addresses) between 1 and 10),
  cc_addresses text[] not null default '{}',
  subject text not null check (char_length(subject) <= 300),
  provider_id text,
  status text not null check (status in ('sent', 'failed')),
  error text,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id) on delete cascade
);
create index invoice_emails_invoice_idx on public.invoice_emails (invoice_id, created_at desc);
alter table public.invoice_emails enable row level security;
create policy invoice_emails_select on public.invoice_emails for select to authenticated
  using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.invoice_emails from anon, authenticated;
revoke all on public.invoice_emails from anon;

-- ---------------------------------------------------------------- RPCs
create or replace function public.save_einvoice_settings(
  p_org_id uuid, p_enabled boolean, p_environment text, p_default_scenario text default null, p_auto_submit boolean default false
)
returns public.einvoice_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.einvoice_settings;
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can change FBR settings' using errcode = '42501';
  end if;
  insert into public.einvoice_settings (organization_id, enabled, environment, default_scenario, auto_submit, updated_by)
  values (p_org_id, p_enabled, p_environment, nullif(trim(p_default_scenario), ''), p_auto_submit, auth.uid())
  on conflict (organization_id) do update set
    enabled = excluded.enabled, environment = excluded.environment, default_scenario = excluded.default_scenario,
    auto_submit = excluded.auto_submit, updated_at = now(), updated_by = auth.uid()
  returning * into v;
  return v;
end;
$$;

-- Write-only: the token can be set or cleared, never read back by clients.
create or replace function public.set_einvoice_token(p_org_id uuid, p_environment text, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can change FBR settings' using errcode = '42501';
  end if;
  if p_environment not in ('sandbox', 'production') then
    raise exception 'Unknown environment' using errcode = '22023';
  end if;
  if nullif(trim(p_token), '') is null then
    delete from public.einvoice_credentials where organization_id = p_org_id and environment = p_environment;
    return;
  end if;
  insert into public.einvoice_credentials (organization_id, environment, token, token_hint, updated_by)
  values (p_org_id, p_environment, trim(p_token), '…' || right(trim(p_token), 4), auth.uid())
  on conflict (organization_id, environment) do update set
    token = excluded.token, token_hint = excluded.token_hint, updated_at = now(), updated_by = auth.uid();
end;
$$;

-- Which environments have a token (with a hint), for the settings screen.
create or replace function public.einvoice_token_status(p_org_id uuid)
returns table (environment text, token_hint text, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.environment, c.token_hint, c.updated_at
  from public.einvoice_credentials c
  where c.organization_id = p_org_id and public.has_org_role(p_org_id, '{}');
$$;

-- Records one FBR attempt; on acceptance stamps the invoice. SERVICE ROLE ONLY: the
-- app server calls it after it has really talked to FBR, so a client can never forge
-- an "accepted" stamp. p_user_id is the signed-in user, re-checked here.
create or replace function public.record_einvoice_result(
  p_user_id uuid, p_invoice_id uuid, p_environment text, p_action text, p_scenario_id text, p_status text, p_http_status integer,
  p_fbr_invoice_number text, p_errors text[], p_request jsonb, p_response jsonb, p_duration_ms integer
)
returns public.einvoice_submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_row public.einvoice_submissions;
begin
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
    where m.organization_id = v_inv.organization_id and m.user_id = p_user_id and m.status = 'active'
      and o.status = 'active' and m.role in ('owner', 'admin', 'accountant', 'sales')
  ) then
    raise exception 'Your role cannot submit sales documents' using errcode = '42501';
  end if;
  if v_inv.kind not in ('sale', 'credit_note') or v_inv.status in ('draft', 'converted') then
    raise exception 'Only posted sales invoices and credit notes are reported to FBR' using errcode = '22023';
  end if;
  if p_status = 'accepted' and p_action = 'post' then
    if v_inv.fbr_invoice_number is not null then
      raise exception 'Already accepted by FBR as %', v_inv.fbr_invoice_number using errcode = '23505';
    end if;
    if nullif(trim(p_fbr_invoice_number), '') is null then
      raise exception 'FBR invoice number missing' using errcode = '22023';
    end if;
  end if;

  insert into public.einvoice_submissions (organization_id, invoice_id, environment, action, scenario_id, status, http_status,
    fbr_invoice_number, errors, request, response, duration_ms, created_by)
  values (v_inv.organization_id, v_inv.id, p_environment, p_action, p_scenario_id, p_status, p_http_status,
    nullif(trim(p_fbr_invoice_number), ''), coalesce(p_errors, '{}'), p_request, p_response, p_duration_ms, p_user_id)
  returning * into v_row;

  if p_status = 'accepted' and p_action = 'post' then
    perform set_config('erp.einvoice', 'on', true);
    update public.invoices set fbr_invoice_number = trim(p_fbr_invoice_number), fbr_environment = p_environment, fbr_submitted_at = now()
    where id = v_inv.id;
    perform set_config('erp.einvoice', 'off', true);
  end if;
  return v_row;
end;
$$;

create or replace function public.record_invoice_email(
  p_invoice_id uuid, p_to text[], p_cc text[], p_subject text, p_status text, p_provider_id text, p_error text
)
returns public.invoice_emails
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_row public.invoice_emails;
begin
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_inv.organization_id, v_inv.kind);
  insert into public.invoice_emails (organization_id, invoice_id, to_addresses, cc_addresses, subject, provider_id, status, error)
  values (v_inv.organization_id, v_inv.id, p_to, coalesce(p_cc, '{}'), p_subject, p_provider_id, p_status, p_error)
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.save_einvoice_settings(uuid, boolean, text, text, boolean) from public, anon;
revoke all on function public.set_einvoice_token(uuid, text, text) from public, anon;
revoke all on function public.einvoice_token_status(uuid) from public, anon;
revoke all on function public.record_einvoice_result(uuid, uuid, text, text, text, text, integer, text, text[], jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.record_einvoice_result(uuid, uuid, text, text, text, text, integer, text, text[], jsonb, jsonb, integer) to service_role;
revoke all on function public.record_invoice_email(uuid, text[], text[], text, text, text, text) from public, anon;
grant execute on function public.save_einvoice_settings(uuid, boolean, text, text, boolean) to authenticated;
grant execute on function public.set_einvoice_token(uuid, text, text) to authenticated;
grant execute on function public.einvoice_token_status(uuid) to authenticated;
grant execute on function public.record_invoice_email(uuid, text[], text[], text, text, text, text) to authenticated;
