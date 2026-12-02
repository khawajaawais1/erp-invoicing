-- =============================================================================
-- 0013 · Payments, allocations, statements, aging (Phase 4B)
--   Receipts (from customers) and payments (to suppliers) are numbered on save and
--   allocated to posted invoices. Tax withheld by the payer counts toward settling
--   the invoice. Invoice status follows the balance: posted → partially_paid → paid.
--   Voiding a payment reverses its allocations; numbers are never reused.
-- =============================================================================

-- MUST match PAYMENT_DIRECTIONS / PAYMENT_METHODS in packages/shared/src/constants.ts
create type public.payment_direction as enum ('receipt', 'payment');
create type public.payment_method as enum ('cash', 'bank_transfer', 'cheque', 'online', 'card', 'other');
create type public.payment_status as enum ('posted', 'void');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  direction public.payment_direction not null,
  status public.payment_status not null default 'posted',
  number text not null,
  fiscal_year integer not null,
  payment_date date not null,
  party_id uuid not null,
  method public.payment_method not null default 'bank_transfer',
  reference text check (char_length(reference) <= 100),
  bank_account text check (char_length(bank_account) <= 100),
  amount numeric(18, 4) not null default 0 check (amount >= 0),
  withheld_amount numeric(18, 4) not null default 0 check (withheld_amount >= 0),
  allocated_total numeric(18, 4) not null default 0 check (allocated_total >= 0),
  unallocated numeric(18, 4) generated always as (amount + withheld_amount - allocated_total) stored,
  notes text check (char_length(notes) <= 2000),
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text check (char_length(void_reason) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, direction, number),
  check (amount + withheld_amount > 0),
  check (allocated_total <= amount + withheld_amount),
  check (status = 'posted' or voided_at is not null),
  foreign key (organization_id, party_id) references public.parties (organization_id, id)
);
create index payments_party_idx on public.payments (organization_id, party_id, payment_date);
create index payments_date_idx on public.payments (organization_id, direction, payment_date desc);
select public.attach_tenant_triggers('public.payments');

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  payment_id uuid not null,
  invoice_id uuid not null,
  amount numeric(18, 4) not null check (amount > 0),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  unique (payment_id, invoice_id),
  foreign key (organization_id, payment_id) references public.payments (organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id)
);
create index payment_allocations_invoice_idx on public.payment_allocations (invoice_id);

alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
create policy payments_select on public.payments for select to authenticated using (public.is_org_member(organization_id));
create policy payment_allocations_select on public.payment_allocations for select to authenticated using (public.is_org_member(organization_id));
revoke insert, update, delete, truncate on public.payments, public.payment_allocations from anon, authenticated;
revoke all on public.payments, public.payment_allocations from anon;

-- Only amounts/status may change once saved, and only through the RPCs below.
create or replace function public.tg_payments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Payments cannot be deleted; void them instead' using errcode = '42501';
  end if;
  if old.status = 'void' then
    raise exception 'This payment is void' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['status', 'allocated_total', 'unallocated', 'voided_at', 'voided_by', 'void_reason', 'updated_at', 'updated_by'])
     is distinct from
     (to_jsonb(old) - array['status', 'allocated_total', 'unallocated', 'voided_at', 'voided_by', 'void_reason', 'updated_at', 'updated_by']) then
    raise exception 'Saved payments cannot be edited; void and re-enter instead' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger payments_guard before update or delete on public.payments
  for each row execute function public.tg_payments_guard();

-- Invoice status follows its balance (sale/purchase only).
create or replace function public.tg_invoices_settlement_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind not in ('sale', 'purchase') or new.status in ('draft', 'cancelled') then
    return new;
  end if;
  new.status := case
    when new.amount_paid > 0 and new.grand_total - new.amount_paid - new.credited_total <= 0 then 'paid'
    when new.amount_paid > 0 then 'partially_paid'
    else 'posted'
  end::public.invoice_status;
  return new;
end;
$$;
-- runs after invoices_guard (alphabetical) on every update
create trigger invoices_settlement_status before update of amount_paid, credited_total, status on public.invoices
  for each row execute function public.tg_invoices_settlement_status();

-- A fully returned invoice that was (partly) paid stays "paid" with a credit balance
-- (refund due) instead of being auto-cancelled.
create or replace function public.tg_invoices_keep_paid()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and new.amount_paid > 0 then
    new.status := 'paid';
    new.cancelled_at := null;
    new.cancelled_by := null;
  end if;
  return new;
end;
$$;
create trigger invoices_keep_paid before update of status on public.invoices
  for each row execute function public.tg_invoices_keep_paid();

create or replace function public.cancel_invoice(p_invoice_id uuid, p_reason text)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_note public.invoices;
begin
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Document not found' using errcode = 'P0002'; end if;
  perform public.assert_invoice_role(v_inv.organization_id, v_inv.kind);
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;

  if v_inv.status = 'draft' then
    raise exception 'Delete the draft instead' using errcode = '22023';
  elsif v_inv.status in ('cancelled', 'converted') then
    raise exception 'This document is already %', v_inv.status using errcode = '22023';
  elsif v_inv.kind = 'quotation' then
    update public.invoices set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
    where id = v_inv.id returning * into v_inv;
    return v_inv;
  elsif v_inv.kind in ('credit_note', 'debit_note') then
    raise exception 'Posted returns cannot be cancelled; issue a new invoice instead' using errcode = '22023';
  end if;

  if v_inv.amount_paid > 0 then
    raise exception 'This invoice has payments allocated to it. Void those payments first, or issue a credit note.'
      using errcode = '22023';
  end if;

  v_note := public.create_return_note(v_inv.id, null, 'Cancellation: ' || trim(p_reason));
  perform public.post_invoice(v_note.id);
  update public.invoices set cancel_reason = trim(p_reason), cancelled_at = coalesce(cancelled_at, now()), cancelled_by = coalesce(cancelled_by, auth.uid()),
    status = 'cancelled'
  where id = v_inv.id returning * into v_inv;
  return v_inv;
end;
$$;

-- ---------------------------------------------------------------- helpers
create or replace function public.payment_doc_type(p_direction public.payment_direction)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_direction = 'receipt' then 'RCT' else 'PMT' end;
$$;

-- Apply allocations [{invoiceId, amount}] of a posted payment. Locks invoices; checks
-- party, kind, status and open balance.
create or replace function public.apply_payment_allocations(p_payment public.payments, p_allocations jsonb)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a jsonb;
  v_inv public.invoices;
  v_amount numeric;
  v_total numeric := 0;
  v_kind public.invoice_kind := case when p_payment.direction = 'receipt' then 'sale' else 'purchase' end;
begin
  for v_a in select * from jsonb_array_elements(coalesce(p_allocations, '[]'::jsonb)) loop
    v_amount := round(nullif(v_a ->> 'amount', '')::numeric, 2);
    continue when v_amount is null or v_amount = 0;
    if v_amount < 0 then
      raise exception 'Allocation amounts must be positive' using errcode = '22023';
    end if;
    select * into v_inv from public.invoices
    where id = nullif(v_a ->> 'invoiceId', '')::uuid and organization_id = p_payment.organization_id
    for update;
    if not found then raise exception 'Invoice not found' using errcode = 'P0002'; end if;
    if v_inv.party_id <> p_payment.party_id then
      raise exception 'Invoice % belongs to another party', v_inv.number using errcode = '22023';
    end if;
    if v_inv.kind <> v_kind then
      raise exception '% can only settle % invoices', initcap(p_payment.direction::text), v_kind using errcode = '22023';
    end if;
    if v_inv.status not in ('posted', 'partially_paid') then
      raise exception 'Invoice % is %', v_inv.number, replace(v_inv.status::text, '_', ' ') using errcode = '22023';
    end if;
    if v_amount > v_inv.balance then
      raise exception 'Invoice % has only % outstanding', v_inv.number, to_char(v_inv.balance, 'FM999,999,999,990.00')
        using errcode = '22023';
    end if;
    insert into public.payment_allocations (organization_id, payment_id, invoice_id, amount)
    values (p_payment.organization_id, p_payment.id, v_inv.id, v_amount)
    on conflict (payment_id, invoice_id) do update set amount = public.payment_allocations.amount + excluded.amount;
    update public.invoices set amount_paid = amount_paid + v_amount where id = v_inv.id;
    v_total := v_total + v_amount;
  end loop;

  if p_payment.allocated_total + v_total > p_payment.amount + p_payment.withheld_amount then
    raise exception 'Allocated % is more than the payment (%)',
      to_char(p_payment.allocated_total + v_total, 'FM999,999,999,990.00'),
      to_char(p_payment.amount + p_payment.withheld_amount, 'FM999,999,999,990.00') using errcode = '22023';
  end if;
  update public.payments set allocated_total = allocated_total + v_total where id = p_payment.id;
  return v_total;
end;
$$;

-- ---------------------------------------------------------------- RPCs
-- p: {organizationId, direction, partyId, paymentDate, method, reference, bankAccount,
--     amount, withheldAmount, notes, allocations: [{invoiceId, amount}]}
create or replace function public.record_payment(p jsonb)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'organizationId')::uuid;
  v_dir public.payment_direction := (p ->> 'direction')::public.payment_direction;
  v_date date := coalesce(nullif(p ->> 'paymentDate', '')::date, public.org_today(v_org));
  v_party public.parties;
  v_pay public.payments;
begin
  if not public.has_org_role(v_org, '{accountant}') then
    raise exception 'Your role cannot record payments' using errcode = '42501';
  end if;
  select * into v_party from public.parties where id = (p ->> 'partyId')::uuid and organization_id = v_org;
  if not found then raise exception 'Party not found' using errcode = 'P0002'; end if;
  if v_dir = 'receipt' and not v_party.is_customer then
    raise exception '% is not a customer', v_party.name using errcode = '22023';
  elsif v_dir = 'payment' and not v_party.is_supplier then
    raise exception '% is not a supplier', v_party.name using errcode = '22023';
  end if;

  insert into public.payments (organization_id, direction, number, fiscal_year, payment_date, party_id, method,
    reference, bank_account, amount, withheld_amount, notes)
  values (
    v_org, v_dir,
    public.next_document_number(v_org, public.payment_doc_type(v_dir), v_date),
    public.fiscal_year_of(v_date, (select fiscal_year_start_month from public.organizations where id = v_org)),
    v_date, v_party.id,
    coalesce(nullif(p ->> 'method', ''), 'bank_transfer')::public.payment_method,
    nullif(trim(p ->> 'reference'), ''), nullif(trim(p ->> 'bankAccount'), ''),
    round(coalesce(nullif(p ->> 'amount', '')::numeric, 0), 2),
    round(coalesce(nullif(p ->> 'withheldAmount', '')::numeric, 0), 2),
    nullif(trim(p ->> 'notes'), '')
  ) returning * into v_pay;

  perform public.apply_payment_allocations(v_pay, p -> 'allocations');
  select * into v_pay from public.payments where id = v_pay.id;
  return v_pay;
end;
$$;

-- Allocate (part of) an on-account payment to more invoices.
create or replace function public.allocate_payment(p_payment_id uuid, p_allocations jsonb)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if not public.has_org_role(v_pay.organization_id, '{accountant}') then
    raise exception 'Your role cannot record payments' using errcode = '42501';
  end if;
  select * into v_pay from public.payments where id = p_payment_id for update;
  if v_pay.status = 'void' then raise exception 'This payment is void' using errcode = '22023'; end if;
  perform public.apply_payment_allocations(v_pay, p_allocations);
  select * into v_pay from public.payments where id = v_pay.id;
  return v_pay;
end;
$$;

create or replace function public.void_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments;
  v_a record;
begin
  select * into v_pay from public.payments where id = p_payment_id;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if not public.has_org_role(v_pay.organization_id, '{accountant}') then
    raise exception 'Your role cannot void payments' using errcode = '42501';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;
  select * into v_pay from public.payments where id = p_payment_id for update;
  if v_pay.status = 'void' then raise exception 'This payment is already void' using errcode = '22023'; end if;

  for v_a in select * from public.payment_allocations where payment_id = v_pay.id loop
    update public.invoices set amount_paid = amount_paid - v_a.amount where id = v_a.invoice_id;
  end loop;
  -- allocations stay as history; the payment's status marks them inactive
  update public.payments set status = 'void', voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_reason)
  where id = v_pay.id returning * into v_pay;
  return v_pay;
end;
$$;

-- Outstanding: >0 the party owes us, <0 we owe the party (or they have credit).
create or replace function public.party_outstanding(p_party_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_org_member(p.organization_id) then
    (case when p.opening_balance_direction = 'receivable' then p.opening_balance else -p.opening_balance end)
    + coalesce((select sum(case when i.kind = 'sale' then i.balance else -i.balance end)
                from public.invoices i
                where i.party_id = p.id and i.kind in ('sale', 'purchase') and i.status <> 'draft'), 0)
    - coalesce((select sum(case when y.direction = 'receipt' then y.unallocated else -y.unallocated end)
                from public.payments y where y.party_id = p.id and y.status = 'posted'), 0)
  end
  from public.parties p where p.id = p_party_id;
$$;

-- Statement of account (receivable view: debit = owed to us, credit = owed by us).
-- Rows come back in order (line_no); `balance` is the running balance.
create or replace function public.party_statement(p_party_id uuid, p_from date default null, p_to date default null)
returns table (
  line_no bigint, entry_date date, entry_type text, doc_id uuid, number text, description text,
  debit numeric, credit numeric, balance numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with p as (
    select * from public.parties where id = p_party_id and public.is_org_member(organization_id)
  ),
  entries as (
    select p.opening_balance_date as d, 0 as ord, 'opening'::text as t, null::uuid as id,
           null::text as num, 'Opening balance'::text as descr,
           case when p.opening_balance_direction = 'receivable' then p.opening_balance else 0 end as dr,
           case when p.opening_balance_direction = 'payable' then p.opening_balance else 0 end as cr,
           null::timestamptz as ts
    from p where p.opening_balance > 0
    union all
    select i.doc_date, 1, i.kind::text, i.id, i.number,
           case i.kind
             when 'sale' then 'Sales invoice'
             when 'purchase' then 'Purchase invoice' || coalesce(' · ref ' || i.supplier_reference, '')
             when 'credit_note' then 'Credit note' || coalesce(' against ' || o.number, '')
             else 'Debit note' || coalesce(' against ' || o.number, '') end,
           case when i.kind in ('sale', 'debit_note') then i.grand_total else 0 end,
           case when i.kind in ('purchase', 'credit_note') then i.grand_total else 0 end,
           i.posted_at
    from public.invoices i join p on p.id = i.party_id
    left join public.invoices o on o.id = i.original_invoice_id
    where i.kind in ('sale', 'purchase', 'credit_note', 'debit_note') and i.status <> 'draft'
    union all
    select y.payment_date, 2, y.direction::text, y.id, y.number,
           (case when y.direction = 'receipt' then 'Receipt' else 'Payment' end)
             || ' · ' || replace(y.method::text, '_', ' ')
             || coalesce(' · ' || y.reference, '')
             || case when y.withheld_amount > 0 then ' (incl. tax withheld ' || to_char(y.withheld_amount, 'FM999,999,999,990.00') || ')' else '' end,
           case when y.direction = 'payment' then y.amount + y.withheld_amount else 0 end,
           case when y.direction = 'receipt' then y.amount + y.withheld_amount else 0 end,
           y.created_at
    from public.payments y join p on p.id = y.party_id
    where y.status = 'posted'
  ),
  ordered as (
    select e.*,
      row_number() over w as rn,
      sum(e.dr - e.cr) over (w rows unbounded preceding) as bal
    from entries e
    window w as (order by e.d nulls first, e.ord, e.ts nulls first, e.num)
  ),
  bf as (
    select coalesce((select o.bal from ordered o where o.d is null or o.d < p_from order by o.rn desc limit 1), 0) as b
  )
  select 0::bigint, p_from, 'brought_forward', null::uuid, null::text, 'Balance brought forward',
         greatest(bf.b, 0), greatest(-bf.b, 0), bf.b
  from bf where p_from is not null
  union all
  select o.rn, o.d, o.t, o.id, o.num, o.descr, o.dr, o.cr, o.bal
  from ordered o
  where (p_from is null or o.d >= p_from) and (p_to is null or o.d is null or o.d <= p_to)
    and not (p_from is not null and o.d is null)
  order by 1;
$$;

-- Aging of open invoices by days past due, per party. Unallocated payments are
-- shown separately (on account).
create or replace function public.party_aging(p_org_id uuid, p_direction public.payment_direction default 'receipt', p_as_of date default null)
returns table (
  party_id uuid, party_name text, party_code text,
  not_due numeric, d1_30 numeric, d31_60 numeric, d61_90 numeric, d90_plus numeric,
  on_account numeric, total numeric, oldest_due date
)
language sql
stable
security definer
set search_path = ''
as $$
  with asof as (select coalesce(p_as_of, public.org_today(p_org_id)) as d),
  inv as (
    select i.party_id, i.balance, coalesce(i.due_date, i.doc_date) as due, (select d from asof) - coalesce(i.due_date, i.doc_date) as late
    from public.invoices i
    where i.organization_id = p_org_id
      and i.kind = case when p_direction = 'receipt' then 'sale' else 'purchase' end::public.invoice_kind
      and i.status in ('posted', 'partially_paid', 'paid') and i.balance <> 0
  ),
  pay as (
    select y.party_id, sum(y.unallocated) as amt from public.payments y
    where y.organization_id = p_org_id and y.direction = p_direction and y.status = 'posted' and y.unallocated > 0
    group by y.party_id
  ),
  agg as (
    select party_id,
      sum(balance) filter (where late <= 0) as not_due,
      sum(balance) filter (where late between 1 and 30) as d1_30,
      sum(balance) filter (where late between 31 and 60) as d31_60,
      sum(balance) filter (where late between 61 and 90) as d61_90,
      sum(balance) filter (where late > 90) as d90_plus,
      min(due) filter (where balance > 0) as oldest_due
    from inv group by party_id
  )
  select pt.id, pt.name, pt.code::text,
    coalesce(a.not_due, 0), coalesce(a.d1_30, 0), coalesce(a.d31_60, 0), coalesce(a.d61_90, 0), coalesce(a.d90_plus, 0),
    coalesce(pay.amt, 0),
    coalesce(a.not_due, 0) + coalesce(a.d1_30, 0) + coalesce(a.d31_60, 0) + coalesce(a.d61_90, 0) + coalesce(a.d90_plus, 0) - coalesce(pay.amt, 0),
    a.oldest_due
  from public.parties pt
  left join agg a on a.party_id = pt.id
  left join pay on pay.party_id = pt.id
  where pt.organization_id = p_org_id and public.is_org_member(p_org_id)
    and (a.party_id is not null or pay.party_id is not null)
  order by 10 desc, pt.name;
$$;

-- ---------------------------------------------------------------- list view
create view public.payment_list
with (security_invoker = true) as
select
  y.id, y.organization_id, y.direction, y.status, y.number, y.payment_date, y.party_id,
  p.name as party_name, p.code::text as party_code, y.method, y.reference,
  y.amount, y.withheld_amount, y.allocated_total, y.unallocated,
  (select string_agg(i.number, ', ' order by i.number) from public.payment_allocations a
     join public.invoices i on i.id = a.invoice_id where a.payment_id = y.id) as invoice_numbers,
  y.void_reason, y.created_at
from public.payments y
join public.parties p on p.id = y.party_id;

revoke all on public.payment_list from anon;
grant select on public.payment_list to authenticated;

-- ---------------------------------------------------------------- grants
revoke all on function public.apply_payment_allocations(public.payments, jsonb) from public, anon, authenticated;
revoke all on function public.record_payment(jsonb) from public, anon;
revoke all on function public.allocate_payment(uuid, jsonb) from public, anon;
revoke all on function public.void_payment(uuid, text) from public, anon;
revoke all on function public.party_statement(uuid, date, date) from public, anon;
revoke all on function public.party_aging(uuid, public.payment_direction, date) from public, anon;
grant execute on function public.record_payment(jsonb) to authenticated;
grant execute on function public.allocate_payment(uuid, jsonb) to authenticated;
grant execute on function public.void_payment(uuid, text) to authenticated;
grant execute on function public.party_statement(uuid, date, date) to authenticated;
grant execute on function public.party_aging(uuid, public.payment_direction, date) to authenticated;
