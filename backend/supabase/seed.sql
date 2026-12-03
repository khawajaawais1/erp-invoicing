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
    {"id":"00000000-0000-4000-a000-000000000008","email":"ops@demo.test","name":"Omar Operations"},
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
  '{"line1":"Plot 12, Industrial Area","city":"Lahore","province":"PUNJAB","country":"PK","phone":"+92 42 1234567"}',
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
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000008', 'operations'),
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000007', 'owner'),
  -- the demo owner also belongs to the second org, to exercise the org switcher
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000001', 'viewer')
on conflict (organization_id, user_id) do nothing;

update public.profiles set last_active_org_id = '10000000-0000-4000-a000-000000000001'
where id in (
  '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002',
  '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-a000-000000000004',
  '00000000-0000-4000-a000-000000000005', '00000000-0000-4000-a000-000000000006',
  '00000000-0000-4000-a000-000000000008'
);
update public.profiles set last_active_org_id = '10000000-0000-4000-a000-000000000002'
where id = '00000000-0000-4000-a000-000000000007';

-- =============================================================================
-- Phase 2 demo master data for "Al-Noor Petroleum" (local only).
-- HS codes and rates are ILLUSTRATIVE — verify against the current Pakistan
-- Customs Tariff / FBR schedules before using real data.
-- =============================================================================
do $$
declare
  v_org uuid := '10000000-0000-4000-a000-000000000001';
  v_l uuid; v_kg uuid; v_drum uuid; v_bag uuid; v_ibc uuid; v_main uuid; v_yard uuid;
  v_solv uuid; v_fuel uuid; v_alk uuid; v_acid uuid;
  r record;
  v_pid uuid;
begin
  select id into v_l from public.units where organization_id = v_org and code = 'L';
  select id into v_kg from public.units where organization_id = v_org and code = 'kg';
  select id into v_drum from public.units where organization_id = v_org and code = 'drum';
  select id into v_bag from public.units where organization_id = v_org and code = 'bag';
  select id into v_ibc from public.units where organization_id = v_org and code = 'ibc';
  select id into v_main from public.warehouses where organization_id = v_org and is_default;
  insert into public.warehouses (organization_id, code, name, address)
  values (v_org, 'KHI', 'Karachi depot', 'West Wharf, Karachi') returning id into v_yard;

  insert into public.categories (organization_id, name) values (v_org, 'Solvents') returning id into v_solv;
  insert into public.categories (organization_id, name) values (v_org, 'Fuels') returning id into v_fuel;
  insert into public.categories (organization_id, name) values (v_org, 'Alkalis') returning id into v_alk;
  insert into public.categories (organization_id, name) values (v_org, 'Acids') returning id into v_acid;
  insert into public.brands (organization_id, name) values (v_org, 'Shell'), (v_org, 'ExxonMobil'), (v_org, 'Sitara'), (v_org, 'Engro');

  insert into public.hs_codes (organization_id, code, description, default_tax_rate, default_tax_category, uom_code) values
    (v_org, '2902.3000', 'Toluene', 18, 'standard', 'Liter'),
    (v_org, '2902.4400', 'Mixed xylene isomers', 18, 'standard', 'Liter'),
    (v_org, '2914.1100', 'Acetone', 18, 'standard', 'Liter'),
    (v_org, '2905.1100', 'Methanol (methyl alcohol)', 18, 'standard', 'Liter'),
    (v_org, '2905.1200', 'Propan-1-ol / propan-2-ol (IPA)', 18, 'standard', 'Liter'),
    (v_org, '2710.1921', 'Kerosene', 0, 'fixed_per_unit', 'Liter'),
    (v_org, '2710.1931', 'High speed diesel', 0, 'fixed_per_unit', 'Liter'),
    (v_org, '2815.1100', 'Sodium hydroxide, solid', 18, 'standard', 'KG'),
    (v_org, '2807.0000', 'Sulphuric acid', 18, 'standard', 'KG'),
    (v_org, '2806.1000', 'Hydrochloric acid', 18, 'standard', 'KG');

  for r in select * from (values
    ('TOL-001', 'Toluene', 'L', v_solv, '2902.3000', 'standard', 350, 310, 'drum', 200, 2400, 'Shell'),
    ('XYL-001', 'Xylene', 'L', v_solv, '2902.4400', 'standard', 365, 325, 'drum', 200, 1600, 'Shell'),
    ('ACE-001', 'Acetone', 'L', v_solv, '2914.1100', 'standard', 420, 370, 'drum', 160, 960, 'ExxonMobil'),
    ('MET-001', 'Methanol', 'L', v_solv, '2905.1100', 'standard', 180, 150, 'drum', 200, 3000, null),
    ('IPA-001', 'Isopropyl alcohol (IPA)', 'L', v_solv, '2905.1200', 'standard', 520, 460, 'drum', 160, 640, 'ExxonMobil'),
    ('MTO-001', 'Mineral turpentine oil', 'L', v_solv, null, 'standard', 290, 255, 'drum', 200, 1200, null),
    ('THN-001', 'Lacquer thinner', 'L', v_solv, null, 'standard', 260, 215, 'drum', 200, 800, null),
    ('HEX-001', 'n-Hexane', 'L', v_solv, null, 'standard', 410, 360, 'drum', 200, 400, null),
    ('KER-001', 'Kerosene oil', 'L', v_fuel, '2710.1921', 'fixed_per_unit', 255, 238, 'ibc', 1000, 12000, null),
    ('HSD-001', 'High speed diesel', 'L', v_fuel, '2710.1931', 'fixed_per_unit', 272, 258, 'ibc', 1000, 18000, null),
    ('LDO-001', 'Light diesel oil', 'L', v_fuel, null, 'fixed_per_unit', 248, 232, 'ibc', 1000, 5000, null),
    ('CSF-001', 'Caustic soda flakes', 'kg', v_alk, '2815.1100', 'standard', 165, 140, 'bag', 25, 5000, 'Sitara'),
    ('SDA-001', 'Soda ash (light)', 'kg', v_alk, null, 'standard', 95, 80, 'bag', 50, 4000, 'Engro'),
    ('SLE-001', 'Sodium lauryl ether sulphate', 'kg', v_alk, null, 'standard', 410, 355, 'drum', 170, 680, null),
    ('SUL-001', 'Sulphuric acid 98%', 'kg', v_acid, '2807.0000', 'standard', 70, 58, 'drum', 250, 3000, null),
    ('HCL-001', 'Hydrochloric acid 33%', 'kg', v_acid, '2806.1000', 'standard', 48, 38, 'drum', 250, 1500, null),
    ('NIT-001', 'Nitric acid 68%', 'kg', v_acid, null, 'standard', 190, 165, 'drum', 250, 0, null),
    ('ACA-001', 'Acetic acid glacial', 'kg', v_acid, null, 'standard', 330, 290, 'drum', 210, 420, null),
    ('GLY-001', 'Glycerine', 'kg', v_solv, null, 'standard', 380, 330, 'drum', 250, 250, null),
    ('MEG-001', 'Mono ethylene glycol', 'kg', v_solv, null, 'standard', 300, 262, 'drum', 230, 90, null)
  ) as t(sku, name, unit, cat, hs, taxcat, sale, cost, pack, factor, opening, brand)
  loop
    insert into public.products (organization_id, sku, name, category_id, hs_code_id, base_unit_id, tax_category,
      sale_rate, purchase_rate, reorder_level, brand_id)
    values (v_org, r.sku, r.name, r.cat,
      (select id from public.hs_codes where organization_id = v_org and code = r.hs),
      case r.unit when 'L' then v_l else v_kg end, r.taxcat::public.tax_category, r.sale, r.cost,
      r.factor * 2,
      (select id from public.brands where organization_id = v_org and name::text = r.brand))
    returning id into v_pid;
    insert into public.product_units (organization_id, product_id, unit_id, factor, is_default_sale)
    values (v_org, v_pid, case r.pack when 'drum' then v_drum when 'bag' then v_bag else v_ibc end, r.factor, false);
    if r.opening > 0 then
      insert into public.stock_movements (organization_id, product_id, warehouse_id, movement_type, qty, unit_cost, movement_date, reason)
      values (v_org, v_pid, v_main, 'opening', r.opening, r.cost, date '2026-07-01', 'Opening stock');
    end if;
  end loop;

  insert into public.parties (organization_id, code, name, legal_name, is_customer, is_supplier, tax_status, ntn, strn, cnic,
    contact_person, phone, email, address, credit_limit, opening_balance, opening_balance_direction, opening_balance_date) values
    (v_org, 'C-001', 'Paktex Paints', 'Paktex Paints (Pvt) Ltd', true, false, 'registered', '2345678-1', '3277876100011', null,
      'Imran Ali', '+92 300 1111111', 'accounts@paktex.test', '{"city":"Lahore","province":"PUNJAB","line1":"Main Road"}', 2000000, 350000, 'receivable', '2026-07-01'),
    (v_org, 'C-002', 'Crescent Textiles', null, true, false, 'registered', '3456789-2', null, null,
      'Sana Malik', '+92 300 2222222', null, '{"city":"Faisalabad","province":"PUNJAB","line1":"Main Road"}', 5000000, 0, 'receivable', null),
    (v_org, 'C-003', 'Rehman Hardware Store', null, true, false, 'unregistered', null, null, '35202-1234567-1',
      'Abdul Rehman', '+92 321 3333333', null, '{"city":"Gujranwala","province":"PUNJAB","line1":"Main Road"}', 300000, 42000, 'receivable', '2026-07-01'),
    (v_org, 'C-004', 'Lahore Transport Co.', null, true, false, 'unregistered', null, null, null,
      'Farhan', '+92 333 4444444', null, '{"city":"Lahore","province":"PUNJAB","line1":"Main Road"}', null, 0, 'receivable', null),
    (v_org, 'C-005', 'Model Town Fuel Station', null, true, false, 'unregistered', null, null, null,
      'Kashif', '+92 300 7777777', null, '{"city":"Lahore","province":"PUNJAB","line1":"Model Town"}', null, 0, 'receivable', null),
    (v_org, 'C-006', 'Sheikhupura Dyeing Mills', null, true, false, 'unregistered', null, null, null,
      'Tariq', '+92 300 8888888', null, '{"city":"Sheikhupura","province":"PUNJAB","line1":"GT Road"}', null, 0, 'receivable', null),
    (v_org, 'S-001', 'Karachi Chemical Importers', null, false, true, 'registered', '4567890-3', '3277876100022', null,
      'Danish', '+92 21 5555555', 'sales@kci.test', '{"city":"Karachi","province":"SINDH","line1":"Main Road"}', null, 900000, 'payable', '2026-07-01'),
    (v_org, 'S-002', 'Pak Petroleum Distributors', null, false, true, 'registered', '5678901-4', null, null,
      null, '+92 21 6666666', null, '{"city":"Karachi","province":"SINDH","line1":"Main Road"}', null, 0, 'payable', null),
    (v_org, 'P-001', 'Ittehad Chemicals', null, true, true, 'registered', '6789012-5', '3277876100033', null,
      'Kamran', '+92 42 7777777', null, '{"city":"Kala Shah Kaku","province":"PUNJAB","line1":"Main Road"}', 1000000, 0, 'receivable', null);
end $$;

-- A product in the second tenant (for isolation demos)
insert into public.products (organization_id, sku, name, base_unit_id, sale_rate)
select '10000000-0000-4000-a000-000000000002', 'RT-001', 'Rival secret product', id, 999
from public.units where organization_id = '10000000-0000-4000-a000-000000000002' and code = 'pcs';

-- =============================================================================
-- Phase 3 demo tax rules (local only). Sales Tax / Further Tax are seeded by the
-- org trigger from settings (18% / 4%). The per-liter levy amounts below are
-- ILLUSTRATIVE — enter the officially notified rates for real use.
-- =============================================================================
insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from, effective_to, notes)
select o, t.id, 'fixed_per_unit', 60, u.id, date '2026-07-01', date '2026-10-31', 'Illustrative levy (Jul–Oct)'
from (select '10000000-0000-4000-a000-000000000001'::uuid as o) x
join public.tax_types t on t.organization_id = x.o and t.code = 'PL'
join public.units u on u.organization_id = x.o and u.code = 'L';
insert into public.tax_rules (organization_id, tax_type_id, tax_category, amount_per_unit, unit_id, effective_from, notes)
select o, t.id, 'fixed_per_unit', 70, u.id, date '2026-11-01', 'Illustrative levy (from Nov)'
from (select '10000000-0000-4000-a000-000000000001'::uuid as o) x
join public.tax_types t on t.organization_id = x.o and t.code = 'PL'
join public.units u on u.organization_id = x.o and u.code = 'L';

-- Phase 5 demo fleet
insert into public.vehicles (organization_id, registration_no, name, vehicle_type, ownership, capacity_liters, compartments, driver_name, driver_phone)
values
  ('10000000-0000-4000-a000-000000000001', 'LES-1234', 'Big tanker', 'tanker', 'own', 6000, 3, 'Aslam Khan', '+92 300 5555555'),
  ('10000000-0000-4000-a000-000000000001', 'LHR-778', null, 'truck', 'hired', null, null, 'Naveed', null)
on conflict (organization_id, registration_no) do nothing;
