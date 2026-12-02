-- =============================================================================
-- 0004 · Audit log (append-only, filled by triggers)
-- =============================================================================
-- Attach to any business table with:
--   create trigger <t>_audit after insert or update or delete on public.<t>
--     for each row execute function public.tg_audit('secret_col', ...);
-- Trigger arguments name columns to redact (e.g. token hashes).
-- Updates that change only updated_at/updated_by are skipped.
-- =============================================================================

create table public.audit_logs (
  id bigint generated always as identity primary key,
  -- No FKs: audit rows must outlive the org/user/row they describe.
  organization_id uuid,
  actor_id uuid,
  table_name text not null,
  row_id uuid,
  action public.audit_action not null,
  before jsonb,
  after jsonb,
  changed_columns text[],
  at timestamptz not null default now()
);
create index audit_logs_org_at_idx on public.audit_logs (organization_id, at desc);
create index audit_logs_row_idx on public.audit_logs (table_name, row_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);

comment on table public.audit_logs is 'Append-only. Written only by public.tg_audit(); no client writes.';

create or replace function public.tg_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_after jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_after, v_before);
  v_org uuid;
  v_changed text[];
  v_redact text;
begin
  -- Redact secrets named in trigger arguments.
  if tg_nargs > 0 then
    foreach v_redact in array tg_argv loop
      v_before := v_before - v_redact;
      v_after := v_after - v_redact;
    end loop;
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_changed
    from jsonb_object_keys(v_after) k
    where k not in ('updated_at', 'updated_by')
      and (v_before -> k) is distinct from (v_after -> k);
    if v_changed is null then
      return null; -- nothing meaningful changed
    end if;
  end if;

  v_org := case
    when tg_table_name = 'organizations' then (v_row ->> 'id')::uuid
    else (v_row ->> 'organization_id')::uuid
  end;

  insert into public.audit_logs (organization_id, actor_id, table_name, row_id, action, before, after, changed_columns)
  values (
    v_org,
    auth.uid(),
    tg_table_name,
    nullif(v_row ->> 'id', '')::uuid,
    lower(tg_op)::public.audit_action,
    v_before,
    v_after,
    v_changed
  );
  return null;
end;
$$;
revoke all on function public.tg_audit() from public, anon, authenticated;

create trigger organizations_audit after insert or update or delete on public.organizations
  for each row execute function public.tg_audit();
create trigger organization_members_audit after insert or update or delete on public.organization_members
  for each row execute function public.tg_audit();
create trigger invitations_audit after insert or update or delete on public.invitations
  for each row execute function public.tg_audit('token_hash');
create trigger plans_audit after insert or update or delete on public.plans
  for each row execute function public.tg_audit();
