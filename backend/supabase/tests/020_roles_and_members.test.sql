begin;
select plan(14);

select tests.create_user('owner@a.test') as owner \gset
select tests.create_user('admin@a.test') as admin \gset
select tests.create_user('viewer@a.test') as viewer \gset
select tests.create_user('inv@a.test') as inv \gset
select tests.create_org(:'owner', 'roles-org') as org \gset
select tests.add_member(:'org', :'admin', 'admin') as admin_m \gset
select tests.add_member(:'org', :'viewer', 'viewer') as viewer_m \gset
select tests.add_member(:'org', :'inv', 'inventory') as inv_m \gset
select id as owner_m from public.organization_members where user_id = :'owner' \gset

-- ---------- lateral roles
select tests.authenticate_as(:'inv');
select ok(public.has_org_role(:'org', '{inventory}'), 'inventory passes has_org_role({inventory})');
select ok(not public.has_org_role(:'org', '{sales}'), 'inventory fails has_org_role({sales})');
select ok(not public.is_org_member(:'org', 'accountant'), 'inventory does not rank as accountant');

-- ---------- viewer is read-only
select tests.authenticate_as(:'viewer');
select is_empty($$ update public.organizations set name = 'x' where id = '$$ || :'org' || $$' returning id $$,
  'viewer cannot update the organization');
select throws_ok(format('select public.change_member_role(%L, %L)', :'inv_m', 'admin'), '42501', null,
  'viewer cannot change roles');
select is((select count(*) from public.invitations), 0::bigint, 'viewer cannot list invitations');
select is((select count(*) from public.audit_logs), 0::bigint, 'viewer cannot read the audit log');

-- ---------- admin limits
select tests.authenticate_as(:'admin');
select lives_ok(format('select public.change_member_role(%L, %L)', :'viewer_m', 'accountant'),
  'admin can promote viewer to accountant');
select throws_ok(format('select public.change_member_role(%L, %L)', :'viewer_m', 'owner'), '42501', null,
  'admin cannot grant ownership');
select throws_ok(format('select public.remove_member(%L)', :'owner_m'), '42501', null,
  'admin cannot remove the owner');

-- ---------- last-owner protection
select tests.authenticate_as(:'owner');
select throws_ok(format('select public.change_member_role(%L, %L)', :'owner_m', 'admin'), '22023', null,
  'last owner cannot demote themselves');
select throws_ok(format('select public.remove_member(%L)', :'owner_m'), '22023', null,
  'last owner cannot leave');
select lives_ok(format('select public.change_member_role(%L, %L)', :'admin_m', 'owner'),
  'owner can grant ownership');
select lives_ok(format('select public.remove_member(%L)', :'owner_m'),
  'an owner may leave once another owner exists');

select * from finish();
rollback;
