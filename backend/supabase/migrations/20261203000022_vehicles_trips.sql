-- =============================================================================
-- 0022 · Phase 5 — vehicles and delivery trips
--   vehicles (master) → trips (TRP- numbered: planned → dispatched → completed |
--   cancelled) carrying posted sales invoices as stops (pending → delivered |
--   failed), trip expenses, load in litres/kg, delivery report with per-litre levy.
--   Trips never move stock: the invoice already did when it was posted.
-- =============================================================================

-- ---------------------------------------------------------------- vehicles
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  registration_no extensions.citext not null check (char_length(registration_no) between 1 and 20),
  name text check (char_length(name) <= 80),
  vehicle_type text not null default 'truck'
    check (vehicle_type in ('tanker', 'truck', 'pickup', 'van', 'bike', 'other')),
  ownership text not null default 'own' check (ownership in ('own', 'hired')),
  owner_name text check (char_length(owner_name) <= 120),        -- transporter, for hired vehicles
  capacity_liters numeric(12, 2) check (capacity_liters > 0),
  capacity_kg numeric(12, 2) check (capacity_kg > 0),
  compartments smallint check (compartments between 1 and 20),
  driver_name text check (char_length(driver_name) <= 120),
  driver_phone text check (char_length(driver_phone) <= 30),
  notes text check (char_length(notes) <= 1000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, registration_no)
);
select public.attach_tenant_triggers('public.vehicles');

alter table public.vehicles enable row level security;
create policy vehicles_select on public.vehicles for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
create policy vehicles_insert on public.vehicles for insert to authenticated
  with check (organization_id = any ((select public.role_org_ids('{inventory}'::public.org_role[]))::uuid[]));
create policy vehicles_update on public.vehicles for update to authenticated
  using (organization_id = any ((select public.role_org_ids('{inventory}'::public.org_role[]))::uuid[]))
  with check (organization_id = any ((select public.role_org_ids('{inventory}'::public.org_role[]))::uuid[]));
revoke delete, truncate on public.vehicles from authenticated;
revoke all on public.vehicles from anon;

-- ---------------------------------------------------------------- trips
create type public.trip_status as enum ('planned', 'dispatched', 'completed', 'cancelled');
create type public.delivery_status as enum ('pending', 'delivered', 'failed');

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  number text not null,
  status public.trip_status not null default 'planned',
  trip_date date not null,
  vehicle_id uuid not null,
  driver_name text check (char_length(driver_name) <= 120),
  driver_phone text check (char_length(driver_phone) <= 30),
  warehouse_id uuid,
  route text check (char_length(route) <= 300),
  notes text check (char_length(notes) <= 2000),
  odometer_start numeric(12, 1) check (odometer_start >= 0),
  odometer_end numeric(12, 1) check (odometer_end >= 0),
  dispatched_at timestamptz,
  dispatched_by uuid references auth.users (id) on delete set null,
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  cancel_reason text check (char_length(cancel_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (organization_id, number),
  foreign key (organization_id, vehicle_id) references public.vehicles (organization_id, id) on delete restrict,
  foreign key (organization_id, warehouse_id) references public.warehouses (organization_id, id) on delete restrict,
  check (odometer_end is null or odometer_start is null or odometer_end >= odometer_start)
);
create index trips_list_idx on public.trips (organization_id, trip_date desc, created_at desc);
create index trips_vehicle_idx on public.trips (organization_id, vehicle_id, trip_date desc);
select public.attach_tenant_triggers('public.trips');

-- One row per invoice on a trip. is_active = still counts as "on a trip" (an invoice
-- can be on only one active trip; failed deliveries and cancelled trips release it).
create table public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  trip_id uuid not null,
  stop_no smallint not null check (stop_no between 1 and 200),
  invoice_id uuid not null,
  delivery_status public.delivery_status not null default 'pending',
  delivered_at timestamptz,
  received_by text check (char_length(received_by) <= 120),
  note text check (char_length(note) <= 300),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (trip_id, invoice_id),
  foreign key (organization_id, trip_id) references public.trips (organization_id, id) on delete cascade,
  foreign key (organization_id, invoice_id) references public.invoices (organization_id, id) on delete restrict
);
create unique index trip_stops_one_active_trip on public.trip_stops (organization_id, invoice_id) where is_active;
create index trip_stops_trip_idx on public.trip_stops (trip_id, stop_no);
create trigger trip_stops_audit_columns before insert or update on public.trip_stops
  for each row execute function public.tg_set_audit_columns();
create trigger trip_stops_lock_org before update on public.trip_stops
  for each row execute function public.tg_lock_organization_id();

create table public.trip_expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  trip_id uuid not null,
  line_no smallint not null check (line_no between 1 and 50),
  category text not null check (category in ('fuel', 'toll', 'driver', 'loading', 'repair', 'other')),
  description text check (char_length(description) <= 200),
  liters numeric(12, 2) check (liters > 0),
  amount numeric(18, 4) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  unique (organization_id, id),
  unique (trip_id, line_no),
  foreign key (organization_id, trip_id) references public.trips (organization_id, id) on delete cascade
);
create index trip_expenses_trip_idx on public.trip_expenses (trip_id, line_no);
create trigger trip_expenses_audit_columns before insert or update on public.trip_expenses
  for each row execute function public.tg_set_audit_columns();
create trigger trip_expenses_lock_org before update on public.trip_expenses
  for each row execute function public.tg_lock_organization_id();

alter table public.trips enable row level security;
alter table public.trip_stops enable row level security;
alter table public.trip_expenses enable row level security;
create policy trips_select on public.trips for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
create policy trip_stops_select on public.trip_stops for select to authenticated
  using (organization_id = any ((select public.member_org_ids('viewer'::public.org_role))::uuid[]));
-- Expenses are cost data.
create policy trip_expenses_select on public.trip_expenses for select to authenticated
  using (organization_id = any ((select public.role_org_ids('{accountant,inventory}'::public.org_role[]))::uuid[]));
revoke insert, update, delete, truncate on public.trips, public.trip_stops, public.trip_expenses from authenticated;
revoke all on public.trips, public.trip_stops, public.trip_expenses from anon;

-- An invoice still on a planned or dispatched trip cannot be cancelled.
create or replace function public.tg_invoices_trip_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip text;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    select t.number into v_trip
    from public.trip_stops s join public.trips t on t.id = s.trip_id
    where s.invoice_id = new.id and s.is_active and t.status in ('planned', 'dispatched')
    limit 1;
    if v_trip is not null then
      raise exception 'This invoice is on delivery trip %; remove it from the trip first', v_trip using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.tg_invoices_trip_guard() from public, anon, authenticated;
create trigger invoices_trip_guard before update of status on public.invoices
  for each row execute function public.tg_invoices_trip_guard();

-- ---------------------------------------------------------------- load per invoice
-- Litres (volume products) and kilograms (mass products) on each invoice, from the
-- base-unit quantity and the base unit's size in L / kg.
create view public.invoice_load
with (security_invoker = true) as
select il.invoice_id,
  round(coalesce(sum(il.qty_base * u.factor) filter (where u.dimension = 'volume'), 0), 3) as liters,
  round(coalesce(sum(il.qty_base * u.factor) filter (where u.dimension = 'mass'), 0), 3) as kg
from public.invoice_lines il
join public.products p on p.id = il.product_id
join public.units u on u.id = p.base_unit_id
group by il.invoice_id;

-- Posted sales invoices not on an active trip (what can be loaded).
create view public.deliverable_invoice_list
with (security_invoker = true) as
select i.id, i.organization_id, i.number, i.doc_date, i.party_id,
  coalesce(i.party_snapshot ->> 'name', p.name) as party_name,
  coalesce(p.address ->> 'city', '') as city, i.grand_total, i.status, i.warehouse_id,
  coalesce(l.liters, 0) as liters, coalesce(l.kg, 0) as kg
from public.invoices i
join public.parties p on p.id = i.party_id
left join public.invoice_load l on l.invoice_id = i.id
where i.kind = 'sale' and i.status in ('posted', 'partially_paid', 'paid')
  and not exists (select 1 from public.trip_stops s where s.invoice_id = i.id and s.is_active);

create view public.trip_stop_list
with (security_invoker = true) as
select s.id, s.organization_id, s.trip_id, s.stop_no, s.invoice_id, i.number as invoice_number, i.doc_date,
  coalesce(i.party_snapshot ->> 'name', p.name) as party_name, p.phone as party_phone,
  nullif(concat_ws(', ', nullif(p.address ->> 'line1', ''), nullif(p.address ->> 'city', '')), '') as party_address,
  i.grand_total, coalesce(l.liters, 0) as liters, coalesce(l.kg, 0) as kg,
  s.delivery_status, s.delivered_at, s.received_by, s.note, s.is_active
from public.trip_stops s
join public.invoices i on i.id = s.invoice_id
join public.parties p on p.id = i.party_id
left join public.invoice_load l on l.invoice_id = s.invoice_id;

create view public.trip_list
with (security_invoker = true) as
select t.id, t.organization_id, t.number, t.status, t.trip_date, t.vehicle_id, v.registration_no::text as registration_no,
  v.vehicle_type, v.capacity_liters, v.capacity_kg, t.driver_name, t.driver_phone, t.warehouse_id, w.name as warehouse_name,
  t.route, t.notes, t.odometer_start, t.odometer_end, t.odometer_end - t.odometer_start as distance_km,
  t.dispatched_at, t.completed_at, t.cancelled_at, t.cancel_reason, t.created_at,
  coalesce(st.stops, 0) as stops, coalesce(st.delivered, 0) as delivered, coalesce(st.failed, 0) as failed,
  coalesce(st.liters, 0) as liters, coalesce(st.kg, 0) as kg, coalesce(st.value, 0) as invoice_value, st.customers,
  (select sum(e.amount) from public.trip_expenses e where e.trip_id = t.id) as expenses
from public.trips t
join public.vehicles v on v.id = t.vehicle_id
left join public.warehouses w on w.id = t.warehouse_id
left join lateral (
  select count(*)::int as stops,
    (count(*) filter (where s.delivery_status = 'delivered'))::int as delivered,
    (count(*) filter (where s.delivery_status = 'failed'))::int as failed,
    sum(s.liters) as liters, sum(s.kg) as kg, sum(s.grand_total) as value,
    string_agg(s.party_name, ', ' order by s.stop_no) as customers
  from public.trip_stop_list s where s.trip_id = t.id
) st on true;

create view public.vehicle_list
with (security_invoker = true) as
select v.*, (select count(*) from public.trips t where t.vehicle_id = v.id and t.status = 'completed')::int as trips_completed,
  (select count(*) from public.trips t where t.vehicle_id = v.id and t.status in ('planned', 'dispatched'))::int as trips_open,
  (select max(t.trip_date) from public.trips t where t.vehicle_id = v.id and t.status <> 'cancelled') as last_trip_date
from public.vehicles v;

revoke all on public.invoice_load, public.deliverable_invoice_list, public.trip_stop_list, public.trip_list,
  public.vehicle_list from anon;
grant select on public.invoice_load, public.deliverable_invoice_list, public.trip_stop_list, public.trip_list,
  public.vehicle_list to authenticated;

-- ---------------------------------------------------------------- trip RPCs
create or replace function public.assert_trip_role(p_org_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_org_role(p_org_id, '{inventory}') then
    raise exception 'Only owners, admins, operations and inventory staff can manage deliveries' using errcode = '42501';
  end if;
end;
$$;
revoke all on function public.assert_trip_role(uuid) from public, anon, authenticated;

-- Internal: replace a trip's expenses. p: [{ category, description?, liters?, amount }]
create or replace function public.write_trip_expenses(p_trip public.trips, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  n int := 0;
begin
  if jsonb_array_length(coalesce(p, '[]')) > 50 then raise exception 'At most 50 expenses' using errcode = '22023'; end if;
  delete from public.trip_expenses where trip_id = p_trip.id;
  for v in select value as e from jsonb_array_elements(coalesce(p, '[]')) loop
    continue when coalesce(nullif(v.e ->> 'amount', '')::numeric, 0) = 0 and nullif(trim(v.e ->> 'description'), '') is null;
    n := n + 1;
    if coalesce(nullif(v.e ->> 'amount', '')::numeric, -1) < 0 then
      raise exception 'Expense %: enter an amount', n using errcode = '22023';
    end if;
    insert into public.trip_expenses (organization_id, trip_id, line_no, category, description, liters, amount)
    values (p_trip.organization_id, p_trip.id, n, coalesce(nullif(v.e ->> 'category', ''), 'other'),
      nullif(trim(v.e ->> 'description'), ''), nullif(v.e ->> 'liters', '')::numeric, round((v.e ->> 'amount')::numeric, 4));
  end loop;
end;
$$;
revoke all on function public.write_trip_expenses(public.trips, jsonb) from public, anon, authenticated;

-- p: { organizationId, id?, tripDate, vehicleId, driverName?, driverPhone?, warehouseId?, route?, notes?,
--      invoiceIds: [uuid] (stop order), expenses?: [...] }
-- Stops can change only while planned; header while planned or dispatched.
create or replace function public.save_trip(p jsonb)
returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := (p ->> 'organizationId')::uuid;
  v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_trip public.trips;
  v_vehicle public.vehicles;
  v_inv record;
  v_n int := 0;
  v_busy text;
begin
  perform public.assert_trip_role(v_org);
  select * into v_vehicle from public.vehicles where id = (p ->> 'vehicleId')::uuid and organization_id = v_org;
  if not found then raise exception 'Choose a vehicle' using errcode = '22023'; end if;
  if nullif(p ->> 'tripDate', '') is null then raise exception 'Enter the trip date' using errcode = '22023'; end if;
  if nullif(p ->> 'warehouseId', '') is not null and not exists (
    select 1 from public.warehouses where id = (p ->> 'warehouseId')::uuid and organization_id = v_org) then
    raise exception 'Warehouse not found' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p -> 'invoiceIds', '[]')) > 200 then
    raise exception 'At most 200 invoices on one trip' using errcode = '22023';
  end if;

  if v_id is null then
    if v_vehicle.archived_at is not null then raise exception 'This vehicle is archived' using errcode = '22023'; end if;
    insert into public.trips (organization_id, number, trip_date, vehicle_id, driver_name, driver_phone, warehouse_id, route, notes)
    values (v_org, public.next_document_number(v_org, 'TRP', (p ->> 'tripDate')::date), (p ->> 'tripDate')::date, v_vehicle.id,
      coalesce(nullif(trim(p ->> 'driverName'), ''), v_vehicle.driver_name),
      coalesce(nullif(trim(p ->> 'driverPhone'), ''), v_vehicle.driver_phone),
      nullif(p ->> 'warehouseId', '')::uuid, nullif(trim(p ->> 'route'), ''), nullif(trim(p ->> 'notes'), ''))
    returning * into v_trip;
  else
    select * into v_trip from public.trips where id = v_id and organization_id = v_org for update;
    if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
    if v_trip.status not in ('planned', 'dispatched') then
      raise exception 'A % trip cannot be edited', v_trip.status using errcode = '22023';
    end if;
    update public.trips set trip_date = (p ->> 'tripDate')::date, vehicle_id = v_vehicle.id,
      driver_name = nullif(trim(p ->> 'driverName'), ''), driver_phone = nullif(trim(p ->> 'driverPhone'), ''),
      warehouse_id = nullif(p ->> 'warehouseId', '')::uuid, route = nullif(trim(p ->> 'route'), ''),
      notes = nullif(trim(p ->> 'notes'), '')
    where id = v_trip.id returning * into v_trip;
  end if;

  if v_trip.status = 'planned' then
    delete from public.trip_stops where trip_id = v_trip.id;
    for v_inv in
      select x.value #>> '{}' as id, x.ordinality as n from jsonb_array_elements(coalesce(p -> 'invoiceIds', '[]')) with ordinality x
    loop
      v_n := v_n + 1;
      if not exists (select 1 from public.invoices i where i.id = v_inv.id::uuid and i.organization_id = v_org
                     and i.kind = 'sale' and i.status in ('posted', 'partially_paid', 'paid')) then
        raise exception 'Stop %: only posted sales invoices can be delivered', v_n using errcode = '22023';
      end if;
      select t.number into v_busy from public.trip_stops s join public.trips t on t.id = s.trip_id
      where s.invoice_id = v_inv.id::uuid and s.is_active and s.trip_id <> v_trip.id limit 1;
      if v_busy is not null then
        raise exception 'Stop %: invoice % is already on trip %', v_n,
          (select number from public.invoices where id = v_inv.id::uuid), v_busy using errcode = '22023';
      end if;
      insert into public.trip_stops (organization_id, trip_id, stop_no, invoice_id)
      values (v_org, v_trip.id, v_n, v_inv.id::uuid);
    end loop;
  elsif p ? 'invoiceIds' and (select coalesce(array_agg(x #>> '{}' order by o), '{}') from jsonb_array_elements(p -> 'invoiceIds') with ordinality t(x, o))
        is distinct from (select coalesce(array_agg(invoice_id::text order by stop_no), '{}') from public.trip_stops where trip_id = v_trip.id) then
    raise exception 'Invoices can only be changed before the trip is dispatched' using errcode = '22023';
  end if;

  if p ? 'expenses' then
    perform public.write_trip_expenses(v_trip, p -> 'expenses');
  end if;
  return v_trip;
end;
$$;

-- Expenses can be entered until the trip is cancelled (fuel slips often come later).
create or replace function public.save_trip_expenses(p_trip_id uuid, p_expenses jsonb)
returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.trips;
begin
  select * into v from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
  perform public.assert_trip_role(v.organization_id);
  if v.status = 'cancelled' then raise exception 'This trip is cancelled' using errcode = '22023'; end if;
  perform public.write_trip_expenses(v, p_expenses);
  return v;
end;
$$;

create or replace function public.dispatch_trip(p_trip_id uuid, p_odometer_start numeric default null)
returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.trips;
begin
  select * into v from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
  perform public.assert_trip_role(v.organization_id);
  if v.status <> 'planned' then raise exception 'Only planned trips can be dispatched' using errcode = '22023'; end if;
  if not exists (select 1 from public.trip_stops where trip_id = v.id) then
    raise exception 'Add at least one invoice to the trip' using errcode = '22023';
  end if;
  update public.trips set status = 'dispatched', dispatched_at = now(), dispatched_by = auth.uid(),
    odometer_start = coalesce(p_odometer_start, odometer_start)
  where id = v.id returning * into v;
  return v;
end;
$$;

create or replace function public.record_delivery(
  p_trip_id uuid, p_invoice_id uuid, p_status public.delivery_status, p_received_by text default null, p_note text default null
)
returns public.trip_stops
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.trips;
  s public.trip_stops;
begin
  select * into v from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
  perform public.assert_trip_role(v.organization_id);
  if v.status <> 'dispatched' then
    raise exception 'Deliveries are recorded while the trip is on the road (dispatched)' using errcode = '22023';
  end if;
  if p_status = 'failed' and nullif(trim(p_note), '') is null then
    raise exception 'Say why the delivery failed' using errcode = '22023';
  end if;
  update public.trip_stops set delivery_status = p_status,
    delivered_at = case when p_status = 'delivered' then now() end,
    received_by = case when p_status = 'delivered' then nullif(trim(p_received_by), '') end,
    note = nullif(trim(p_note), '')
  where trip_id = v.id and invoice_id = p_invoice_id
  returning * into s;
  if s.id is null then raise exception 'This invoice is not on the trip' using errcode = 'P0002'; end if;
  return s;
end;
$$;

-- Complete: every stop delivered or failed. Failed invoices are released for another trip.
create or replace function public.complete_trip(p_trip_id uuid, p_odometer_end numeric default null)
returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.trips;
  v_pending int;
begin
  select * into v from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
  perform public.assert_trip_role(v.organization_id);
  if v.status <> 'dispatched' then raise exception 'Only dispatched trips can be completed' using errcode = '22023'; end if;
  select count(*) into v_pending from public.trip_stops where trip_id = v.id and delivery_status = 'pending';
  if v_pending > 0 then
    raise exception '% invoice(s) still pending: mark each delivered or failed', v_pending using errcode = '22023';
  end if;
  if p_odometer_end is not null and v.odometer_start is not null and p_odometer_end < v.odometer_start then
    raise exception 'Closing odometer is below the opening reading (%)', v.odometer_start using errcode = '22023';
  end if;
  update public.trip_stops set is_active = false where trip_id = v.id and delivery_status = 'failed';
  update public.trips set status = 'completed', completed_at = now(), completed_by = auth.uid(),
    odometer_end = coalesce(p_odometer_end, odometer_end)
  where id = v.id returning * into v;
  return v;
end;
$$;

create or replace function public.cancel_trip(p_trip_id uuid, p_reason text)
returns public.trips
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.trips;
begin
  select * into v from public.trips where id = p_trip_id for update;
  if not found then raise exception 'Trip not found' using errcode = 'P0002'; end if;
  perform public.assert_trip_role(v.organization_id);
  if v.status not in ('planned', 'dispatched') then
    raise exception 'A % trip cannot be cancelled', v.status using errcode = '22023';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Enter a reason' using errcode = '22023'; end if;
  if exists (select 1 from public.trip_stops where trip_id = v.id and delivery_status = 'delivered') then
    raise exception 'Some invoices were already delivered; mark the rest and complete the trip instead' using errcode = '22023';
  end if;
  update public.trip_stops set is_active = false where trip_id = v.id;
  update public.trips set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = v.id returning * into v;
  return v;
end;
$$;

-- ---------------------------------------------------------------- report
-- Completed trips per vehicle: delivered invoices, litres/kg, sales value, per-unit levy
-- (fixed-per-unit taxes such as the petroleum levy), expenses (cost roles only), km.
create or replace function public.report_deliveries(p_org_id uuid, p_from date, p_to date)
returns table (
  vehicle_id uuid, registration_no text, vehicle_type text, trips bigint, invoices bigint, failed bigint,
  liters numeric, kg numeric, invoice_value numeric, per_unit_levy numeric, expenses numeric, distance_km numeric,
  expense_per_liter numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cost boolean := public.report_can_view_cost(p_org_id);
begin
  perform public.report_assert_member(p_org_id);
  return query
  with t as (
    select tr.* from public.trips tr
    where tr.organization_id = p_org_id and tr.status = 'completed'
      and (p_from is null or tr.trip_date >= p_from) and (p_to is null or tr.trip_date <= p_to)
  ),
  d as (
    select t.vehicle_id, s.invoice_id, s.delivery_status from t join public.trip_stops s on s.trip_id = t.id
  ),
  lo as (
    select d.vehicle_id, sum(l.liters) liters, sum(l.kg) kg, sum(i.grand_total) val,
      sum((select coalesce(sum(x.amount), 0) from public.invoice_line_taxes x
           where x.invoice_id = d.invoice_id and x.amount_per_unit is not null)) levy,
      count(*) n
    from d join public.invoices i on i.id = d.invoice_id
    left join (
      select il.invoice_id,
        sum(il.qty_base * u.factor) filter (where u.dimension = 'volume') liters,
        sum(il.qty_base * u.factor) filter (where u.dimension = 'mass') kg
      from public.invoice_lines il join public.products p on p.id = il.product_id join public.units u on u.id = p.base_unit_id
      group by il.invoice_id
    ) l on l.invoice_id = d.invoice_id
    where d.delivery_status = 'delivered'
    group by d.vehicle_id
  ),
  ex as (select t.vehicle_id, sum(e.amount) amt from t join public.trip_expenses e on e.trip_id = t.id group by t.vehicle_id),
  tt as (select t.vehicle_id, count(*) n, sum(t.odometer_end - t.odometer_start) km from t group by t.vehicle_id),
  fl as (select d.vehicle_id, count(*) n from d where d.delivery_status = 'failed' group by d.vehicle_id)
  select v.id, v.registration_no::text, v.vehicle_type, tt.n, coalesce(lo.n, 0), coalesce(fl.n, 0),
    round(coalesce(lo.liters, 0), 3), round(coalesce(lo.kg, 0), 3), round(coalesce(lo.val, 0), 2), round(coalesce(lo.levy, 0), 2),
    case when v_cost then round(coalesce(ex.amt, 0), 2) end,
    tt.km,
    case when v_cost and coalesce(lo.liters, 0) > 0 then round(coalesce(ex.amt, 0) / lo.liters, 4) end
  from tt
  join public.vehicles v on v.id = tt.vehicle_id
  left join lo on lo.vehicle_id = tt.vehicle_id
  left join ex on ex.vehicle_id = tt.vehicle_id
  left join fl on fl.vehicle_id = tt.vehicle_id
  order by v.registration_no;
end;
$$;

-- ---------------------------------------------------------------- grants
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.save_trip(jsonb)',
    'public.save_trip_expenses(uuid, jsonb)',
    'public.dispatch_trip(uuid, numeric)',
    'public.record_delivery(uuid, uuid, public.delivery_status, text, text)',
    'public.complete_trip(uuid, numeric)',
    'public.cancel_trip(uuid, text)',
    'public.report_deliveries(uuid, date, date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
