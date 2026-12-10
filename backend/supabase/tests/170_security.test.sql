-- Security sweep over the catalog: guards against a future migration quietly weakening
-- tenant isolation. Update the allowlists below deliberately, in review.
begin;
select plan(9);

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null, 'every public table has row-level security enabled');

select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v' and not coalesce(c.reloptions::text ilike '%security_invoker=true%', false)),
  null, 'every public view runs with the caller''s permissions (security_invoker)');

select is(
  (select array_agg(distinct table_name::text order by table_name::text) from information_schema.role_table_grants
   where grantee = 'anon' and table_schema = 'public'),
  null, 'anonymous users have no table or view privileges');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and not coalesce(array_to_string(p.proconfig, ',') like '%search_path=%', false)),
  null, 'every SECURITY DEFINER function pins search_path');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
  array['get_invitation_preview'], 'anonymous users can call only the invitation preview');

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in (
       'accept_invitation', 'adjust_stock', 'can_create_organization', 'cancel_trip', 'complete_production', 'complete_trip', 'delete_production_draft',
       'dispatch_trip', 'record_delivery', 'report_deliveries', 'save_trip', 'save_trip_expenses', 'admin_create_organization', 'admin_list_plans', 'admin_save_plan',
       'admin_set_org_plan', 'admin_set_org_status', 'admin_tenants', 'allocate_payment', 'cancel_invoice',
       'change_member_role', 'close_period', 'convert_quotation', 'create_invitation', 'create_organization',
       'create_return_note', 'current_org_role', 'dashboard_summary', 'dashboard_trend', 'delete_invoice_draft', 'delete_record', 'reset_organization_data',
       'einvoice_token_status', 'get_invitation_preview', 'has_org_role', 'import_products', 'invoice_line_tax_specs',
       'is_org_member', 'is_platform_admin', 'member_org_ids', 'my_organizations', 'org_activity', 'org_member_directory',
       'party_aging', 'party_outstanding', 'party_statement', 'period_overview', 'post_invoice', 'product_where_used',
       'production_costs_visible', 'production_line_costs_visible', 'record_invoice_email',
       'record_opening_stock', 'record_payment', 'remove_member', 'reopen_period', 'report_can_view_cost',
       'report_materials_consumed', 'report_production', 'reverse_production', 'save_production_order', 'save_recipe',
       'set_recipe_active',
       'report_sales_tax_detail', 'report_sales_tax_summary', 'report_slow_moving', 'report_stock_movement',
       'report_stock_valuation', 'report_trade', 'report_withholding', 'revoke_invitation', 'role_org_ids',
       'save_document_settings', 'save_einvoice_settings', 'save_invoice', 'set_active_organization',
       'set_einvoice_token', 'shares_org_with', 'transfer_stock', 'void_payment')),
  null, 'signed-in users can call only the reviewed SECURITY DEFINER functions');

select is(
  (select array_agg(policyname::text) from pg_policies
   where schemaname = 'public' and coalesce(qual, '') || coalesce(with_check, '') ~ '(is_org_member|has_org_role)\(organization_id'),
  null, 'no policy checks membership row by row (use member_org_ids / role_org_ids)');

select ok(not has_table_privilege('authenticated', 'public.einvoice_credentials', 'select'),
  'FBR tokens are not readable by signed-in users');

select ok(
  not exists (select 1 from information_schema.role_table_grants
              where grantee in ('anon', 'authenticated') and table_schema = 'public' and table_name = 'audit_logs'
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  'nobody can write or erase the audit log directly');

select * from finish();
rollback;
