\set ON_ERROR_STOP on
set timezone='UTC';
select format('select %L, count(*), md5(coalesce(string_agg(md5(to_jsonb(x)::text),'''' order by md5(to_jsonb(x)::text)),'''')) from %I.%I x',
 schemaname||'.'||tablename,schemaname,tablename)
from pg_tables
where schemaname in ('booking','supabase_migrations') or
 (schemaname='auth' and tablename in ('users','identities','mfa_factors','sessions'))
order by schemaname,tablename
\gexec
select 'schema.foreign_keys',count(*),md5(string_agg(conrelid::regclass::text||':'||pg_get_constraintdef(oid), E'\n'
 order by conrelid::regclass::text,conname)) from pg_constraint
where contype='f' and connamespace in ('booking'::regnamespace,'auth'::regnamespace) and convalidated;
select 'schema.functions',count(*),md5(string_agg(p.oid::regprocedure::text||':'||pg_get_functiondef(p.oid)||':'||coalesce(proacl::text,''), E'\n'
 order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname in ('booking','booking_api');
select 'schema.rls',count(*),md5(string_agg(relname||':'||relrowsecurity::text||':'||relforcerowsecurity::text||':'||
  coalesce((select string_agg(concat_ws(':',g.grantor,g.grantee,g.privilege_type,g.is_grantable),',' order by
    g.grantor,g.grantee,g.privilege_type,g.is_grantable)
    from aclexplode(coalesce(relacl,acldefault('r',relowner))) g),''), E'\n' order by relname))
from pg_class where relnamespace='booking'::regnamespace and relkind in ('r','v');
select 'schema.policies',count(*),md5(string_agg(to_jsonb(p)::text,E'\n' order by tablename,policyname))
from pg_policies p where schemaname='booking';
select 'finance.totals',coalesce(sum(amount),0),coalesce(sum(fee),0) from booking.finance_events;
select 'inventory.integrity',count(*),coalesce(sum(balance),0),coalesce(sum(inventory_value),0)
from booking.inventory_material_balance;
