-- 0026 · Owners can delete any entry
--
-- Posted documents are normally immutable (cancel / void / reverse / credit note).
-- An owner may instead delete one outright. Deleting undoes its effects first:
--   * stock movements of the entry are removed and each affected product's on-hand
--     quantity, stock per warehouse and average cost are rebuilt from the remaining
--     ledger (costs of sales already made are kept as recorded at the time);
--   * payment allocations are released (the payment becomes an unallocated advance);
--   * a credit/debit note gives back what it took off the original invoice;
--   * an invoice's own credit/debit notes are deleted with it.
-- Refused when it would touch a closed month, a document already reported to FBR,
-- an invoice on an active delivery trip, or would leave stock below zero (unless the
-- organization allows negative stock). Every deleted row is recorded in the audit log.

-- ---------------------------------------------------------------- guards honour erp.deleting
create or replace function public.tg_stock_movements_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('erp.deleting', true) = 'on' then
    return old;
  end if;
  raise exception 'Stock movements are immutable; record a reversing movement instead' using errcode = '42501';
end;
$$;

create or replace function public.tg_invoices_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_free text[] := array['status', 'amount_paid', 'credited_total', 'balance', 'cancelled_at', 'cancelled_by', 'cancel_reason',
                         'updated_at', 'updated_by'];
begin
  if current_setting('erp.deleting', true) = 'on' then
    return coalesce(new, old);
  end if;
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

create or replace function public.tg_payments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('erp.deleting', true) = 'on' then
      return old;
    end if;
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

create or replace function public.tg_production_orders_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and current_setting('erp.deleting', true) is distinct from 'on' then
      raise exception 'Only draft production orders can be deleted' using errcode = '42501';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and current_setting('erp.posting', true) is distinct from 'on' then
    raise exception 'Completed production orders cannot be edited; reverse the order instead' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- stock rebuild
-- Replays a product's remaining ledger in the order it was recorded and rewrites the
-- running figures. Outflows never change the average, so the average depends only on
-- the inflows and the quantity on hand when each arrived — exactly as the insert
-- trigger computed it.
create or replace function public.rebuild_product_stock(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_qty numeric := 0;
  v_avg numeric := 0;
  v_m record;
  v_neg record;
begin
  select organization_id into v_org from public.products where id = p_product_id;
  if v_org is null then return; end if;

  for v_m in
    select m.qty, m.unit_cost, m.movement_type::text as t
    from public.stock_movements m
    where m.product_id = p_product_id
    order by m.created_at, m.id
  loop
    if v_m.qty > 0 and v_m.t in ('opening', 'purchase', 'sale_return', 'adjustment', 'production_in')
       and v_m.unit_cost is not null then
      v_avg := public.weighted_average_cost(v_qty, v_avg, v_m.qty, v_m.unit_cost);
    end if;
    v_qty := v_qty + v_m.qty;
  end loop;

  insert into public.product_costs as c (organization_id, product_id, qty_on_hand, avg_cost)
  values (v_org, p_product_id, v_qty, v_avg)
  on conflict (product_id) do update set qty_on_hand = excluded.qty_on_hand, avg_cost = excluded.avg_cost, updated_at = now();

  update public.stock_levels l
  set qty = coalesce((select sum(m.qty) from public.stock_movements m
                      where m.product_id = l.product_id and m.warehouse_id = l.warehouse_id), 0),
      updated_at = now()
  where l.product_id = p_product_id;

  if not (select allow_negative_stock from public.organizations where id = v_org) then
    select p.name, w.name as warehouse, l.qty into v_neg
    from public.stock_levels l
    join public.products p on p.id = l.product_id
    join public.warehouses w on w.id = l.warehouse_id
    where l.product_id = p_product_id and l.qty < 0
    limit 1;
    if found then
      raise exception 'Deleting this would leave % at % in %. Delete the later sales or usage of it first.',
        v_neg.name, trim(to_char(v_neg.qty, 'FM999,999,999,990.######')), v_neg.warehouse
        using errcode = 'P0013';
    end if;
  end if;
end;
$$;
revoke all on function public.rebuild_product_stock(uuid) from public, anon, authenticated;

-- Removes the given movements (closed months refused) and rebuilds their products.
create or replace function public.delete_stock_movements(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m record;
  v_products uuid[];
begin
  for v_m in select distinct organization_id, movement_date from public.stock_movements where id = any (p_ids) loop
    perform public.assert_period_open(v_m.organization_id, v_m.movement_date);
  end loop;
  select array_agg(distinct product_id) into v_products from public.stock_movements where id = any (p_ids);
  delete from public.stock_movements where id = any (p_ids);
  if v_products is not null then
    perform public.rebuild_product_stock(p) from unnest(v_products) p;
  end if;
end;
$$;
revoke all on function public.delete_stock_movements(uuid[]) from public, anon, authenticated;

-- ---------------------------------------------------------------- per kind
create or replace function public.owner_delete_invoice(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invoices;
  v_note uuid;
  v_trip text;
  v_a record;
begin
  select * into v_inv from public.invoices where id = p_id for update;
  if not found then return; end if;

  if v_inv.fbr_invoice_number is not null then
    raise exception '% was reported to FBR (%) and cannot be deleted. Issue a credit or debit note instead.',
      coalesce(v_inv.number, 'This document'), v_inv.fbr_invoice_number using errcode = '42501';
  end if;
  if v_inv.status <> 'draft' and v_inv.kind <> 'quotation' then
    perform public.assert_period_open(v_inv.organization_id, v_inv.doc_date);
  end if;

  -- its returns go with it
  for v_note in select id from public.invoices where original_invoice_id = v_inv.id loop
    perform public.owner_delete_invoice(v_note);
  end loop;
  select * into v_inv from public.invoices where id = p_id;

  select t.number into v_trip
  from public.trip_stops s join public.trips t on t.id = s.trip_id
  where s.invoice_id = v_inv.id and s.is_active and t.status in ('planned', 'dispatched')
  limit 1;
  if v_trip is not null then
    raise exception '% is on delivery trip %. Remove it from the trip (or delete the trip) first.',
      coalesce(v_inv.number, 'This document'), v_trip using errcode = '22023';
  end if;
  delete from public.trip_stops where invoice_id = v_inv.id;

  -- release payments
  for v_a in
    select a.id, a.payment_id, a.amount, p.status
    from public.payment_allocations a join public.payments p on p.id = a.payment_id
    where a.invoice_id = v_inv.id
  loop
    if v_a.status = 'posted' then
      update public.payments set allocated_total = allocated_total - v_a.amount where id = v_a.payment_id;
    end if;
    delete from public.payment_allocations where id = v_a.id;
  end loop;

  -- a return gives back what it took off the original
  if v_inv.kind in ('credit_note', 'debit_note') and v_inv.status <> 'draft' and v_inv.original_invoice_id is not null then
    update public.invoices o
    set credited_total = o.credited_total - v_inv.grand_total,
        status = case when o.status = 'cancelled' then 'posted'::public.invoice_status else o.status end,
        cancelled_at = case when o.status = 'cancelled' then null else o.cancelled_at end,
        cancelled_by = case when o.status = 'cancelled' then null else o.cancelled_by end,
        cancel_reason = case when o.status = 'cancelled' then null else o.cancel_reason end
    where o.id = v_inv.original_invoice_id;
  end if;

  perform public.delete_stock_movements(array(
    select id from public.stock_movements where reference_type = 'invoice' and reference_id = v_inv.id));

  delete from public.invoices where id = v_inv.id;
end;
$$;
revoke all on function public.owner_delete_invoice(uuid) from public, anon, authenticated;

create or replace function public.delete_record(p_org_id uuid, p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found boolean;
  v_pay public.payments;
  v_ord public.production_orders;
  v_mv public.stock_movements;
  v_a record;
  v_ref text;
begin
  if public.current_org_role(p_org_id) is distinct from 'owner' then
    raise exception 'Only the owner can delete entries' using errcode = '42501';
  end if;
  perform set_config('erp.deleting', 'on', true);
  perform set_config('erp.posting', 'on', true);

  begin
    case p_kind
    when 'invoice' then
      select true into v_found from public.invoices where id = p_id and organization_id = p_org_id;
      if v_found then perform public.owner_delete_invoice(p_id); end if;

    when 'payment' then
      select * into v_pay from public.payments where id = p_id and organization_id = p_org_id for update;
      v_found := found;
      if v_found then
        perform public.assert_period_open(p_org_id, v_pay.payment_date);
        if v_pay.status = 'posted' then
          for v_a in select invoice_id, amount from public.payment_allocations where payment_id = v_pay.id loop
            update public.invoices set amount_paid = amount_paid - v_a.amount where id = v_a.invoice_id;
          end loop;
        end if;
        delete from public.payments where id = v_pay.id;
      end if;

    when 'production' then
      select * into v_ord from public.production_orders where id = p_id and organization_id = p_org_id for update;
      v_found := found;
      if v_found then
        perform public.delete_stock_movements(array(
          select id from public.stock_movements where reference_type = 'production' and reference_id = v_ord.id));
        delete from public.production_orders where id = v_ord.id;
      end if;

    when 'trip' then
      delete from public.trips where id = p_id and organization_id = p_org_id;
      v_found := found;

    when 'stock_movement' then
      select * into v_mv from public.stock_movements where id = p_id and organization_id = p_org_id;
      v_found := found;
      if v_found then
        if v_mv.reference_id is not null then
          v_ref := case v_mv.reference_type
            when 'invoice' then (select coalesce(number, 'a draft') from public.invoices where id = v_mv.reference_id)
            when 'production' then (select number from public.production_orders where id = v_mv.reference_id)
          end;
          raise exception 'This stock entry belongs to % — delete that document instead.', coalesce(v_ref, 'another document')
            using errcode = '22023';
        end if;
        perform public.delete_stock_movements(array(
          select id from public.stock_movements
          where organization_id = p_org_id
            and (id = v_mv.id or (v_mv.transfer_group is not null and transfer_group = v_mv.transfer_group))));
      end if;

    when 'product' then
      delete from public.products where id = p_id and organization_id = p_org_id;
      v_found := found;
    when 'party' then
      delete from public.parties where id = p_id and organization_id = p_org_id;
      v_found := found;
    when 'vehicle' then
      delete from public.vehicles where id = p_id and organization_id = p_org_id;
      v_found := found;
    when 'recipe' then
      delete from public.recipes where id = p_id and organization_id = p_org_id;
      v_found := found;
    when 'warehouse' then
      if exists (select 1 from public.warehouses where id = p_id and organization_id = p_org_id and is_default) then
        raise exception 'This is the default warehouse. Make another warehouse the default first.' using errcode = '22023';
      end if;
      delete from public.warehouses where id = p_id and organization_id = p_org_id;
      v_found := found;
    else
      raise exception 'Unknown entry type' using errcode = '22023';
    end case;
  exception when foreign_key_violation then
    raise exception 'This % is still used by other entries (invoices, stock, recipes, production or trips). Delete those first, or archive it instead.',
      case p_kind when 'party' then 'customer/supplier' when 'recipe' then 'recipe' else replace(p_kind, '_', ' ') end
      using errcode = '23503';
  end;

  perform set_config('erp.deleting', 'off', true);
  perform set_config('erp.posting', 'off', true);
  if not coalesce(v_found, false) then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.delete_record(uuid, text, uuid) from public, anon;
grant execute on function public.delete_record(uuid, text, uuid) to authenticated;
