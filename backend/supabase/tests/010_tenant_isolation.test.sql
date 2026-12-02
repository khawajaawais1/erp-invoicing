-- Proves user A cannot read or write org B's data (and vice-versa), and anon sees nothing.
begin;
select plan(22);

select tests.create_user('alice@a.test') as alice \gset
select tests.create_user('bob@b.test') as bob \gset
select tests.create_user('outsider@x.test') as outsider \gset
select tests.create_org(:'alice', 'org-a') as org_a \gset
select tests.create_org(:'bob', 'org-b') as org_b \gset

-- ---------- Alice (owner of A)
select tests.authenticate_as(:'alice');
select results_eq($$ select slug::text from public.organizations $$, $$ values ('org-a') $$,
  'alice sees only her organization');
select is((select count(*) from public.organization_members where organization_id = :'org_b'), 0::bigint,
  'alice cannot see members of org B');
select is((select count(*) from public.profiles where id = :'bob'), 0::bigint,
  'alice cannot see bob''s profile (no shared org)');
select is((select count(*) from public.audit_logs where organization_id = :'org_b'), 0::bigint,
  'alice cannot read org B audit log');
select ok((select count(*) from public.audit_logs where organization_id = :'org_a') > 0,
  'alice can read her own org audit log');
select ok(public.is_org_member(:'org_a', 'owner'), 'is_org_member true for own org');
select ok(not public.is_org_member(:'org_b'), 'is_org_member false for other org');

-- Writes against B silently affect 0 rows (RLS) or raise (RPC checks).
select is_empty($$ update public.organizations set name = 'pwned' where id = '$$ || :'org_b' || $$' returning id $$,
  'alice cannot update org B');
select throws_ok(
  format('select public.create_invitation(%L, %L, %L)', :'org_b', 'evil@x.test', 'admin'),
  '42501', null, 'alice cannot invite into org B');
select throws_ok(
  format('select public.set_active_organization(%L)', :'org_b'),
  '42501', null, 'alice cannot switch into org B');
select throws_ok(
  $$ insert into public.organization_members (organization_id, user_id, role) values ('$$ || :'org_b' || $$', '$$ || :'alice' || $$', 'owner') $$,
  '42501', null, 'alice cannot insert herself into org B');
select throws_ok(
  $$ update public.organizations set plan_id = plan_id where id = '$$ || :'org_a' || $$' $$,
  '42501', null, 'owner cannot change her own plan (column privilege)');
select throws_ok(
  $$ update public.organizations set status = 'active' where id = '$$ || :'org_a' || $$' $$,
  '42501', null, 'owner cannot change org status');
select throws_ok($$ select * from public.document_sequences $$, '42501', null,
  'document_sequences is not readable by clients');
select throws_ok($$ select token_hash from public.invitations $$, '42501', null,
  'invitation token hashes are never readable');
select throws_ok($$ insert into public.audit_logs (table_name, action) values ('x', 'insert') $$, '42501', null,
  'clients cannot forge audit rows');

-- ---------- Bob mirrors
select tests.authenticate_as(:'bob');
select results_eq($$ select slug::text from public.organizations $$, $$ values ('org-b') $$,
  'bob sees only his organization');
select is((select count(*) from public.my_organizations() where id = :'org_a'), 0::bigint,
  'my_organizations does not leak org A to bob');

-- ---------- Outsider & anon
select tests.authenticate_as(:'outsider');
select is((select count(*) from public.organizations), 0::bigint, 'outsider sees no organizations');
select is((select count(*) from public.organization_members), 0::bigint, 'outsider sees no memberships');

select tests.authenticate_as_anon();
select throws_ok($$ select * from public.organizations $$, '42501', null, 'anon cannot read organizations');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');

select * from finish();
rollback;
