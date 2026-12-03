begin;
select plan(10);

select is(
  (select array_agg(c.relname::text order by c.relname)
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null,
  'RLS is enabled on every table in public'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  null,
  'every SECURITY DEFINER function pins search_path'
);

select is(
  (select array_agg(c.table_name::text order by c.table_name)
   from information_schema.columns c
   where c.table_schema = 'public' and c.data_type in ('real', 'double precision', 'money')),
  null,
  'no float or money columns in public'
);

select is(
  (select array_agg(c.table_name || '.' || c.column_name order by 1)
   from information_schema.columns c
   where c.table_schema = 'public' and c.data_type = 'timestamp without time zone'),
  null,
  'every timestamp is timestamptz'
);

select has_function('public', 'is_org_member', array['uuid', 'org_role'], 'is_org_member(org, min_role) exists');
select has_function('public', 'has_org_role', array['uuid', 'org_role[]'], 'has_org_role(org, roles[]) exists');

select is(
  (select array_agg(public.org_role_rank(r) order by r) from unnest(enum_range(null::public.org_role)) r),
  array[100, 80, 60, 50, 40, 40, 10]::smallint[],
  'role ranks match packages/shared ROLE_RANK'
);

select ok(not has_function_privilege('authenticated', 'public.next_document_number(uuid, text, date)', 'execute'),
  'clients cannot call next_document_number directly');
select ok(not has_function_privilege('anon', 'public.create_organization(text, text, text, text, text, jsonb, text, text, text, smallint, text, numeric, numeric)', 'execute'),
  'anon cannot create organizations');

select throws_ok(
  $$ insert into public.organizations (name, slug, plan_id) values ('x', 'admin', (select id from public.plans limit 1)) $$,
  '23514', null, 'reserved slugs are rejected by the database');

select * from finish();
rollback;
