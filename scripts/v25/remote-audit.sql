begin read only;

with expected(version) as (
  select unnest(array[
    '20261202000100','20261202000200','20261202000300','20261203000100','20261203000200',
    '20261204172202','20261204173215','20261207124401','20261207142422','20261207143934',
    '20261207144113','20261208130000','20261208150000','20261208170000','20261208180000',
    '20261208190000','20261209000100','20261209000200','20261209000300','20261209000400',
    '20261209000500','20261210000100','20261210000200','20261210000300','20261210000400',
    '20261210000500','20261211000100','20261211000200','20261211000300'
  ])
), grants(role_name, permissions) as (
  values
    ('proprietario', array[
      'admin.access','admin.audit','agenda.read','agenda.create','agenda.confirm','agenda.cancel',
      'agenda.status','agenda.reschedule','agenda.blocks','agenda.unblock','reception.read','reception.arrive',
      'reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
      'requests.read','patients.read','patients.write','patients.link','patients.history','procedures.write',
      'budgets.read','budgets.write','budgets.decide','budgets.cancel','finance.read','finance.receivables',
      'finance.create','finance.receive','finance.pay','finance.adjust','finance.reverse','finance.cancel','finance.manage']),
    ('profissional', array[
      'admin.access','agenda.read','reception.read','reception.start','reception.finish','patients.read',
      'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum',
      'plans.read','plans.write','budgets.read','budgets.write'])
)
select '29 migrations originais registradas' as verificacao, not exists (
  select version from expected except select version from supabase_migrations.schema_migrations
) as ok
union all
select 'Uma migration adicional registrada', count(*) = 30 from supabase_migrations.schema_migrations
union all
select 'Uma clínica fictícia com agenda habilitada', count(*) = 1 and coalesce(bool_and(test_environment and booking_enabled), false)
  from booking.clinic_settings
union all
select 'Dois usuários Auth', count(*) = 2 from auth.users
union all
select 'Dois papéis ativos com concessões e escopo esperados',
  count(*) = 2 and count(distinct a.role) = 2 and coalesce(bool_and(
    g.role_name is not null and a.permissions <@ g.permissions and a.permissions @> g.permissions
    and cardinality(a.permissions) = cardinality(g.permissions)
    and case a.role when 'proprietario' then a.professional_id is null
         when 'profissional' then exists (select 1 from booking.professionals p where p.id = a.professional_id and p.active)
         else false end), false)
  from booking.admin_users a left join grants g on g.role_name = a.role::text
  join auth.users u on u.id = a.user_id where a.active
union all
select 'Restrição validada de concessões privadas', exists (
  select 1 from pg_constraint where conrelid = 'booking.admin_users'::regclass
    and conname = 'private_edition_grants' and contype = 'c' and convalidated
)
union all
select 'Índice único para contas ativas por papel', exists (
  select 1 from pg_index i where i.indrelid = 'booking.admin_users'::regclass
    and i.indisunique and i.indisvalid and pg_get_indexdef(i.indexrelid) ~ '\(role\) WHERE active$'
)
union all
select 'Portal sem contas e com bloqueio no banco', not exists (select 1 from booking.portal_members)
  and exists (select 1 from pg_constraint where conrelid = 'booking.portal_members'::regclass
    and convalidated and pg_get_constraintdef(oid) = 'CHECK (false)')
union all
select 'RLS ativa e sem privilégios diretos de aplicação', not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('booking', 'booking_api') and c.relkind in ('r', 'p', 'v')
    and ((c.relkind in ('r', 'p') and not c.relrowsecurity) or exists (
      select 1 from unnest(array['anon','authenticated','service_role']) as roles(role_name)
      where has_table_privilege(role_name, c.oid, 'select,insert,update,delete,truncate,references,trigger')
    ))
)
union all
select 'RPCs sem EXECUTE anônimo e funções internas restritas', not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where (n.nspname = 'booking_api' and has_function_privilege('anon', p.oid, 'execute'))
    or (n.nspname = 'booking' and exists (select 1 from unnest(array['anon','authenticated','service_role']) as roles(role_name)
      where has_function_privilege(role_name, p.oid, 'execute')))
)
union all
select 'Dois operadores com TOTP verificado', count(distinct a.user_id) = 2
  from booking.admin_users a join auth.mfa_factors f on f.user_id = a.user_id
  where a.active and f.status = 'verified' and f.factor_type = 'totp';

-- Compare this definition with the private provisioning script before enabling Preview.
select pg_get_constraintdef(oid) as restricao_privada from pg_constraint
where conrelid = 'booking.admin_users'::regclass and conname = 'private_edition_grants';

rollback;
