begin read only;
select jsonb_pretty(jsonb_build_object(
  'migrations', (select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'schemas', (select jsonb_agg(nspname order by nspname) from pg_namespace where nspname in ('booking','booking_api','public')),
  'schema_acl', (select jsonb_object_agg(nspname, jsonb_build_object(
    'anon',has_schema_privilege('anon',oid,'USAGE'),'authenticated',has_schema_privilege('authenticated',oid,'USAGE'),
    'service_role',has_schema_privilege('service_role',oid,'USAGE')))
    from pg_namespace where nspname in ('booking','booking_api','public','auth')),
  'relations', (select jsonb_agg(jsonb_build_object(
    'name',n.nspname||'.'||c.relname,'kind',c.relkind,'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity,
    'columns',(select jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'required',a.attnotnull) order by a.attnum)
      from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
    'grants',(select coalesce(jsonb_object_agg(r.name, to_jsonb(ARRAY(
      select privilege from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) privilege
      where has_table_privilege(r.name,c.oid,privilege)))), '{}'::jsonb)
      from unnest(array['anon','authenticated','service_role']) as r(name)),
    'policies',(select coalesce(jsonb_agg(jsonb_build_object('name',p.policyname,'command',p.cmd,'roles',p.roles) order by p.policyname),'[]')
      from pg_policies p where p.schemaname=n.nspname and p.tablename=c.relname)
    ) order by n.nspname,c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('booking','booking_api','public') and c.relkind in ('r','p','v','m','f')),
  'functions',(select jsonb_agg(jsonb_build_object('name',n.nspname||'.'||p.proname,
    'args',pg_get_function_identity_arguments(p.oid),'returns',pg_get_function_result(p.oid),
    'security_definer',p.prosecdef,'language',l.lanname,'volatility',p.provolatile,
    'sets_search_path',coalesce(exists (select 1 from unnest(p.proconfig) setting where setting like 'search_path=%'),false),
    'execute_anon',has_function_privilege('anon',p.oid,'EXECUTE'),'execute_authenticated',has_function_privilege('authenticated',p.oid,'EXECUTE'),
    'execute_service_role',has_function_privilege('service_role',p.oid,'EXECUTE'),
    'body_sha256',encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex')
    ) order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang
    where n.nspname in ('booking','booking_api','public') and p.prokind='f'),
  'indexes',(select jsonb_agg(jsonb_build_object('schema',i.schemaname,'relation',i.tablename,'name',i.indexname,'definition',i.indexdef,'valid',x.indisvalid)
    order by i.schemaname,i.tablename,i.indexname) from pg_indexes i join pg_namespace n on n.nspname=i.schemaname
    join pg_class c on c.relnamespace=n.oid and c.relname=i.indexname join pg_index x on x.indexrelid=c.oid
    where i.schemaname in ('booking','booking_api','public')),
  'constraints',(select jsonb_agg(jsonb_build_object('relation',n.nspname||'.'||c.relname,'name',k.conname,'type',k.contype,'valid',k.convalidated)
    order by n.nspname,c.relname,k.conname) from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('booking','booking_api','public')),
  'clinic_permissions',(select to_jsonb(ARRAY(select distinct x[1] from pg_constraint k join pg_class t on t.oid=k.conrelid
    join pg_namespace n on n.oid=t.relnamespace cross join lateral regexp_matches(pg_get_constraintdef(k.oid),'''([a-z]+[.][a-z.]+)''','g') x
    where n.nspname='booking' and t.relname='admin_users' and k.conname='admin_users_permissions_check' order by x[1]))),
  'auth_tables',(select jsonb_agg(relname order by relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='auth' and c.relkind in ('r','p'))
));
rollback;
