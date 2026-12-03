-- Only owners (or people with no organization yet, or platform admins) create organizations.
begin;
select plan(7);

select tests.create_user('oc-owner@a.test') as owner \gset
select tests.create_user('oc-admin@a.test') as admin \gset
select tests.create_user('oc-new@a.test') as newbie \gset
select tests.create_user('oc-staff@a.test') as staff \gset
select tests.create_org(:'owner', 'oc-org') as org \gset
select tests.add_member(:'org', :'admin', 'admin');
select tests.add_member(:'org', :'staff', 'operations');

select tests.authenticate_as(:'admin');
select is(public.can_create_organization(), false, 'an admin of someone else''s company cannot create one');
select throws_ok($$select public.create_organization('Admin Co', 'admin-co')$$, '42501', null,
  'admins are refused by the database');
select tests.authenticate_as(:'staff');
select throws_ok($$select public.create_organization('Staff Co', 'staff-co')$$, '42501', null, 'so is other staff');

select tests.authenticate_as(:'owner');
select is(public.can_create_organization(), true, 'owners can');
select lives_ok($$select public.create_organization('Second Co', 'second-co')$$, 'an owner creates another company');

select tests.authenticate_as(:'newbie');
select lives_ok($$select public.create_organization('New Customer', 'new-customer')$$,
  'a new sign-up with no company creates their first one');

select tests.clear_authentication();
select is((select count(*)::int from public.organizations where slug in ('admin-co', 'staff-co')), 0, 'nothing was created');

select * from finish();
rollback;
