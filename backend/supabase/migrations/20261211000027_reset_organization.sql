-- 0027 · Owner clears all records of an organization (a fresh start before going live)
--
-- Removes every transaction: invoices, quotations, credit/debit notes, payments, stock
-- (opening stock included), production orders, delivery trips, closed months and the
-- document counters (numbers start again from 000001). With p_include_master it also
-- removes products, customers, suppliers, recipes and vehicles.
-- Always kept: the organization and its settings, members, warehouses, units,
-- categories, brands, HS codes, tax types and rates, FBR settings, and the audit log.
-- Refused once any invoice has been reported to FBR.
create or replace function public.reset_organization_data(p_org_id uuid, p_confirm_name text, p_include_master boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_out jsonb := '{}'::jsonb;
  v_n integer;
  v_m integer;
begin
  if public.current_org_role(p_org_id) is distinct from 'owner' then
    raise exception 'Only the owner can clear the records' using errcode = '42501';
  end if;
  select name into v_name from public.organizations where id = p_org_id;
  if lower(trim(coalesce(p_confirm_name, ''))) is distinct from lower(trim(v_name)) then
    raise exception 'Type the organization name exactly to confirm' using errcode = '22023';
  end if;
  if exists (select 1 from public.invoices where organization_id = p_org_id and fbr_invoice_number is not null) then
    raise exception 'Invoices have been reported to FBR; records can no longer be cleared' using errcode = '42501';
  end if;

  perform set_config('erp.deleting', 'on', true);
  perform set_config('erp.posting', 'on', true);

  delete from public.trips where organization_id = p_org_id;
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('trips', v_n);

  delete from public.payments where organization_id = p_org_id;          -- allocations cascade
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('payments', v_n);
  delete from public.payment_allocations where organization_id = p_org_id;

  delete from public.invoices where organization_id = p_org_id and original_invoice_id is not null;
  get diagnostics v_n = row_count;
  delete from public.invoices where organization_id = p_org_id;
  get diagnostics v_m = row_count; v_out := v_out || jsonb_build_object('invoices', v_n + v_m);

  delete from public.production_orders where organization_id = p_org_id;
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('productionOrders', v_n);

  delete from public.stock_movements where organization_id = p_org_id;
  get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('stockEntries', v_n);
  delete from public.stock_levels where organization_id = p_org_id;
  update public.product_costs set qty_on_hand = 0, avg_cost = 0, updated_at = now() where organization_id = p_org_id;

  delete from public.accounting_periods where organization_id = p_org_id;
  delete from public.document_sequences where organization_id = p_org_id;

  if p_include_master then
    delete from public.recipes where organization_id = p_org_id;
    get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('recipes', v_n);
    delete from public.vehicles where organization_id = p_org_id;
    get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('vehicles', v_n);
    delete from public.products where organization_id = p_org_id;
    get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('products', v_n);
    delete from public.parties where organization_id = p_org_id;
    get diagnostics v_n = row_count; v_out := v_out || jsonb_build_object('parties', v_n);
  end if;

  insert into public.audit_logs (organization_id, actor_id, table_name, row_id, action, before, after, changed_columns)
  values (p_org_id, auth.uid(), 'organizations', p_org_id, 'update',
    jsonb_build_object('cleared', v_out), jsonb_build_object('includeMaster', p_include_master), '{records_cleared}');

  perform set_config('erp.deleting', 'off', true);
  perform set_config('erp.posting', 'off', true);
  return v_out;
end;
$$;
revoke all on function public.reset_organization_data(uuid, text, boolean) from public, anon;
grant execute on function public.reset_organization_data(uuid, text, boolean) to authenticated;
