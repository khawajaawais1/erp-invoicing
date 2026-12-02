begin;
select plan(6);

select tests.create_user('aud@a.test') as u \gset
select tests.create_org(:'u', 'aud-org') as org \gset

select tests.authenticate_as(:'u');
update public.organizations set name = 'Renamed Co' where id = :'org';
-- no-op update must not create a log row
update public.organizations set name = 'Renamed Co' where id = :'org';

select is((select count(*) from public.audit_logs where table_name = 'organizations' and action = 'update'), 1::bigint,
  'one audit row per meaningful update');
select is((select actor_id from public.audit_logs where table_name = 'organizations' and action = 'update'), :'u'::uuid,
  'actor is recorded');
select is((select before ->> 'name' from public.audit_logs where table_name = 'organizations' and action = 'update'),
  'Aud Org', 'before image recorded');
select is((select after ->> 'name' from public.audit_logs where table_name = 'organizations' and action = 'update'),
  'Renamed Co', 'after image recorded');
select is((select changed_columns from public.audit_logs where table_name = 'organizations' and action = 'update'),
  array['name'], 'changed columns exclude updated_at/updated_by');
select is((select updated_by from public.organizations where id = :'org'), :'u'::uuid, 'updated_by maintained by trigger');

select * from finish();
rollback;
