begin;
select plan(3);

select tests.create_user('dir-a@d.test', 'Dir A') as a \gset
select tests.create_user('dir-b@d.test', 'Dir B') as b \gset
select tests.create_org(:'a', 'dir-a') as org_a \gset
select tests.create_org(:'b', 'dir-b') as org_b \gset

select tests.authenticate_as(:'a');
select results_eq(format('select email, full_name, role::text from public.org_member_directory(%L)', :'org_a'),
  $$ values ('dir-a@d.test'::text, 'Dir A'::text, 'owner'::text) $$, 'member sees own org directory with email');
select throws_ok(format('select * from public.org_member_directory(%L)', :'org_b'), '42501', null,
  'cannot list another org''s members');

select tests.authenticate_as_anon();
select throws_ok(format('select * from public.org_member_directory(%L)', :'org_a'), '42501', null,
  'anon cannot call the directory');

select * from finish();
rollback;
