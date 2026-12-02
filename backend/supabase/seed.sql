-- =============================================================================
-- Local / demo seed. Applied by `supabase db reset` (and scripts/db-test-local.sh).
-- NEVER run against production. All demo passwords: Password123!
-- Phase 1: tenants, users for every role, platform admin.
-- Later phases append products, customers, vehicles and 3 months of invoices.
-- =============================================================================

-- ---------------------------------------------------------------- users
do $$
declare
  v_users jsonb := '[
    {"id":"00000000-0000-4000-a000-000000000001","email":"owner@demo.test","name":"Awais Owner"},
    {"id":"00000000-0000-4000-a000-000000000002","email":"admin@demo.test","name":"Sara Admin"},
    {"id":"00000000-0000-4000-a000-000000000003","email":"accountant@demo.test","name":"Bilal Accountant"},
    {"id":"00000000-0000-4000-a000-000000000004","email":"sales@demo.test","name":"Hina Sales"},
    {"id":"00000000-0000-4000-a000-000000000005","email":"inventory@demo.test","name":"Usman Inventory"},
    {"id":"00000000-0000-4000-a000-000000000006","email":"viewer@demo.test","name":"Zara Viewer"},
    {"id":"00000000-0000-4000-a000-000000000007","email":"other@demo.test","name":"Other Tenant Owner"},
    {"id":"00000000-0000-4000-a000-000000000099","email":"superadmin@demo.test","name":"Platform Admin"}
  ]';
  v_u jsonb;
  v_has_identities boolean := to_regclass('auth.identities') is not null;
begin
  for v_u in select * from jsonb_array_elements(v_users) loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', (v_u->>'id')::uuid, 'authenticated', 'authenticated',
      v_u->>'email', extensions.crypt('Password123!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', v_u->>'name'),
      now(), now(), '', '', '', ''
    ) on conflict (id) do nothing;

    if v_has_identities then
      execute $q$
        insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
        values (gen_random_uuid(), $1, $1::text, jsonb_build_object('sub', $1::text, 'email', $2, 'email_verified', true),
                'email', now(), now(), now())
        on conflict do nothing
      $q$ using (v_u->>'id')::uuid, v_u->>'email';
    end if;
  end loop;
end $$;

insert into public.platform_admins (user_id) values ('00000000-0000-4000-a000-000000000099')
on conflict do nothing;

-- ---------------------------------------------------------------- organizations
insert into public.organizations (
  id, name, slug, legal_name, ntn, strn, address, currency_code, locale, timezone,
  fiscal_year_start_month, invoice_prefix, plan_id, settings, onboarding_completed
) values (
  '10000000-0000-4000-a000-000000000001', 'Al-Noor Petroleum', 'demo', 'Al-Noor Petroleum & Traders (Pvt) Ltd',
  '1234567-8', '3277876123456',
  '{"line1":"Plot 12, Industrial Area","city":"Lahore","province":"Punjab","country":"PK","phone":"+92 42 1234567"}',
  'PKR', 'en-PK', 'Asia/Karachi', 7, 'INV',
  (select id from public.plans where code = 'standard'),
  '{"default_sales_tax_rate": 18, "default_further_tax_rate": 4}', true
), (
  '10000000-0000-4000-a000-000000000002', 'Rival Traders', 'rival', null, null, null, '{}',
  'PKR', 'en-PK', 'Asia/Karachi', 7, 'RT',
  (select id from public.plans where code = 'free'),
  '{"default_sales_tax_rate": 18, "default_further_tax_rate": 4}', true
) on conflict (id) do nothing;

insert into public.organization_members (organization_id, user_id, role) values
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000001', 'owner'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002', 'admin'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000003', 'accountant'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000004', 'sales'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000005', 'inventory'),
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000006', 'viewer'),
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000007', 'owner'),
  -- the demo owner also belongs to the second org, to exercise the org switcher
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'viewer')
on conflict (organization_id, user_id) do nothing;

update public.profiles set last_active_org_id = '10000000-0000-4000-a000-000000000001'
where id in (
  '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002',
  '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004',
  '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000006'
);
update public.profiles set last_active_org_id = '10000000-0000-4000-a000-000000000002'
where id = '00000000-0000-4000-a000-000000000007';
