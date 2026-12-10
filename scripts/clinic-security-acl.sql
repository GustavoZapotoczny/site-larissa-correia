\set ON_ERROR_STOP on
begin;
create function booking.acl_check_v252() returns int language sql set search_path='' as 'select 1';
create function booking_api.acl_check_v252() returns int language sql set search_path='' as 'select 1';
do $$
begin
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    cross join unnest(array['anon','authenticated','service_role']) role_name
    where n.nspname='booking' and has_function_privilege(role_name,p.oid,'execute')) then
    raise exception 'EXECUTE em função privada';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='booking_api' and (has_function_privilege('anon',p.oid,'execute')
      or (p.proname='acl_check_v252' and (has_function_privilege('authenticated',p.oid,'execute')
        or has_function_privilege('service_role',p.oid,'execute'))))) then
    raise exception 'EXECUTE herdado ou permissão padrão aberta';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname in ('booking','booking_api') and p.prosecdef
      and not exists(select 1 from unnest(p.proconfig) x where x like 'search_path=%')) then
    raise exception 'SECURITY DEFINER sem search_path';
  end if;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('booking','booking_api') and c.relkind in ('r','v') and
      ((c.relkind='r' and not c.relrowsecurity) or exists(select 1 from unnest(array['anon','authenticated','service_role']) role_name
        where has_table_privilege(role_name,c.oid,'select,insert,update,delete')))) then
    raise exception 'RLS desativado ou privilégio direto';
  end if;
end $$;
rollback;
