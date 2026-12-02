begin;
select plan(11);

select tests.create_user('boss@inv.test') as boss \gset
select tests.create_user('newbie@inv.test') as newbie \gset
select tests.create_user('stranger@inv.test') as stranger \gset
select tests.create_org(:'boss', 'inv-org') as org \gset

select tests.authenticate_as(:'boss');
select token from public.create_invitation(:'org', 'NewBie@Inv.test', 'sales') \gset
select is(length(:'token'), 64, 'raw token is 64 hex chars and returned once');
select is((select email::text from public.invitations), 'newbie@inv.test', 'email is normalised');
select throws_ok(format('select public.create_invitation(%L, %L, %L)', :'org', 'x@inv.test', 'owner'), '22023', null,
  'cannot invite as owner');
select throws_ok(format('select public.create_invitation(%L, %L, %L)', :'org', 'boss@inv.test', 'viewer'), '23505', null,
  'cannot invite an existing member');

select tests.clear_authentication();
select is((select token_hash from public.invitations limit 1),
  encode(extensions.digest(:'token', 'sha256'), 'hex'), 'only the sha256 hash is stored');
select is((select count(*) from public.audit_logs where table_name = 'invitations' and (after ? 'token_hash')), 0::bigint,
  'token hash is redacted from the audit log');

select tests.authenticate_as_anon();
select results_eq(format('select organization_name, is_valid from public.get_invitation_preview(%L)', :'token'),
  $$ values ('Inv Org'::text, true) $$, 'anon can preview with the token');

select tests.authenticate_as(:'stranger');
select throws_ok(format('select public.accept_invitation(%L)', :'token'), '42501', null,
  'a different user cannot accept');

select tests.authenticate_as(:'newbie');
select lives_ok(format('select public.accept_invitation(%L)', :'token'), 'invited user can accept');
select is(public.current_org_role(:'org'), 'sales'::public.org_role, 'role from the invitation is applied');
select throws_ok(format('select public.accept_invitation(%L)', :'token'), '22023', null,
  'an invitation cannot be reused');

select * from finish();
rollback;
