begin read only;

-- Versão, nome e conteúdo são evidências distintas. A correção da Agenda é esperada após sua aplicação.
with manifest(version, migration_name, file_md5) as (
  values
    ('20261202000100', 'booking_schema', '7d0a30426f5570778c792c4add4d1335'),
    ('20261202000200', 'booking_operations', '21ed5a910fa05102ccfcb275db72891e'),
    ('20261202000300', 'booking_administration', '21c0fe01b863c9560ec5c789b1a9fc56'),
    ('20261203000100', 'admin_foundation', '20b8192089b6613c6d37dc3f9f067f54'),
    ('20261203000200', 'admin_clinical_planning', '1ed00eaac4447662fb87db87fb7d7ee5'),
    ('20261204172202', 'admin_agenda_integration', '6fab83d32be6247e516a49be192e81c7'),
    ('20261204173215', 'admin_agenda_audit_binding', '785c8783f5965255512073850596e67d'),
    ('20261207124401', 'admin_agenda_recovery_and_audit', '8e9f51f17cb30463b8f089ea68a0fa59'),
    ('20261207142422', 'admin_reception_and_waiting_list', '717ca781ac5cfe6f4bdab50e882c2257'),
    ('20261207143934', 'admin_operational_filter_binding', 'd032040a5cbf607f6cbff5c5a5677a10'),
    ('20261207144113', 'reception_milestones_and_waiting_receipts', 'd54493b31baf8be268a45ddfcd1e2ffd'),
    ('20261208130000', 'admin_journey_consolidation', 'd35c17d0d8c9917f01adc1960713f7b9'),
    ('20261208150000', 'icon_patients', '3fcda859d2dc93cdf875fda522e47b60'),
    ('20261208170000', 'icon_clinical', 'cc2c35197e537805c182ef5502b5fa3f'),
    ('20261208180000', 'icon_clinical_documents', '3c9f32b4b6e2cef07b9457f78ec9b8ef'),
    ('20261208190000', 'icon_treatment_plans_budgets', '23f7ae7464d1642af884a6e14d456796'),
    ('20261209000100', 'icon_finance', 'c26fbc1089d2d8b76810266f38295315'),
    ('20261209000200', 'icon_controller', '5b4d9dd60ac84c22b17aa76781317a89'),
    ('20261209000300', 'icon_inventory', '0202dac0eedf8fa40d224e4b0d7981fd'),
    ('20261209000400', 'icon_lab', '2d4fd3624b2550b8429a28ebf6623bb5'),
    ('20261209000500', 'icon_crm', '7a748128798cec6c487d8127e8a0d215'),
    ('20261210000100', 'icon_bi', '2655bf4accf2e9f3168d92f3f1af90e7'),
    ('20261210000200', 'icon_patient_portal', '39bb0d4bd0335b07acaafe28915974d6'),
    ('20261210000300', 'icon_intelligence', 'd8b04f4f42d0bd1bb8f7731bb4089f2a'),
    ('20261210000400', 'icon_security_perimeter', '3466da70ecca2eab2b89e057a88027ee'),
    ('20261210000500', 'icon_bi_reception_completion', '284dbb9f13d539c059b0ae153a73c60f'),
    ('20261211000100', 'icon_clinical_financial_integrity', 'cdf3409767af41f87ce189d99eea6bdb'),
    ('20261211000200', 'icon_finance_cash_commitments', '6856fb14ecc48f302a3a3a6c32017940'),
    ('20261211000300', 'icon_copilot_general_evaluation', '23a5702cb7fa2dfb7ff49047357f17f6'),
    ('20261215000100', 'icon_private_admin_agenda', 'fdb1fa98af5e4f6f608664d1f3c5a024'),
    ('20261215000200', 'icon_homologation_owner', '844a61e07542e136e8bc5173bb52edbb'),
    ('20261215000300', 'icon_homologation_clinical_journey', '60c822e865dfca3210b154573902124c'),
    ('20261215000400', 'icon_admin_workspaces', '345ec6966be2720ecbba6b5f6539616e'),
    ('20261215000500', 'icon_admin_agenda_hours', 'a169f112a9181670d0d3efe90f2b9777'),
    ('20261215000600', 'icon_admin_easy_experience', 'f73949c16cb03f477b88a43b1603fef0')
), expected as (
  select * from manifest where case version
    when '20261215000100' then to_regprocedure('booking.admin_test_clinic()') is not null
    when '20261215000200' then to_regclass('booking.homologation_owner_grant') is not null
    when '20261215000300' then exists(select 1 from supabase_migrations.schema_migrations where version='20261215000300')
    when '20261215000400' then exists(select 1 from supabase_migrations.schema_migrations where version='20261215000400')
    when '20261215000500' then exists(select 1 from supabase_migrations.schema_migrations where version='20261215000500')
    when '20261215000600' then exists(select 1 from supabase_migrations.schema_migrations where version='20261215000600')
    else true end
), installed as (
  select version, name, md5(array_to_string(statements, E'\n')) as stored_md5
  from supabase_migrations.schema_migrations
), candidates as (
  select e.version as original, i.version as registered,
    coalesce(i.stored_md5=e.file_md5,false) as content_matches
  from expected e join installed i on i.version=e.version or i.stored_md5=e.file_md5
    or lower(i.name) in (e.migration_name, e.version||'_'||e.migration_name)
), migration_summary as (
  select count(distinct c.original) as originals, count(distinct c.registered) as registered,
    count(distinct c.original) filter (where c.content_matches) as confirmed_content,
    count(*) as candidate_count,
    (select count(*) from installed) as total,
    (select count(*) from expected) as expected_count,
    (select count(*) from expected e join installed i using (version)) as canonical_versions
  from candidates c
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
), live_auth as (
  select id from auth.users where email_confirmed_at is not null
    and coalesce(banned_until, '-infinity'::timestamptz)<=now()
    and deleted_at is null and not coalesce(is_anonymous,false)
), private_constraint as (
  select regexp_replace(regexp_replace(lower(pg_get_constraintdef(c.oid)), '::(booking\.admin_role|text|uuid)', '', 'g'),
    '[[:space:]]', '', 'g') as definition
  from pg_constraint c where c.conrelid='booking.admin_users'::regclass
    and c.conname='private_edition_grants' and c.contype='c' and c.convalidated
), expected_constraint as (
  select format('check((((role=''proprietario'')and(professional_idisnull)and(permissions<@array[%s]))' ||
    'or((role=''profissional'')and(not(professional_idisdistinctfrom%L))and(permissions<@array[%s]))))',
    (select string_agg(quote_literal(grant_name),',' order by i) from unnest(o.permissions) with ordinality g(grant_name,i)),
    a.professional_id::text,
    (select string_agg(quote_literal(grant_name),',' order by i) from unnest(d.permissions) with ordinality g(grant_name,i))) as definition
  from grants o cross join grants d cross join booking.admin_users a
  where o.role_name='proprietario' and d.role_name='profissional' and a.role='profissional' and a.active
), critical_rpc(signature, access_role) as (
  values
    ('booking_api.admin_context()', 'authenticated'),
    ('booking_api.admin_agenda_command(uuid,jsonb)', 'authenticated'),
    ('booking_api.admin_patient_profile(uuid)', 'authenticated'),
    ('booking_api.admin_clinical_write(uuid,uuid,jsonb)', 'authenticated'),
    ('booking_api.admin_treatment_write(uuid,jsonb)', 'authenticated'),
    ('booking_api.admin_finance_write(uuid,jsonb)', 'authenticated'),
    ('booking_api.clinic_instance()', 'service_role')
), checks as (
  select 'Histórico: migrations do repositório e uma migration privada' as verificacao,
    case when total<>expected_count+1 or candidate_count>least(originals,registered) then 'bloqueador'
      when originals=expected_count and registered=expected_count then 'aprovado'
      else 'pendente' end as estado,
    format('%s registros; %s/%s do repositório identificadas; %s IDs originais.',total,originals,expected_count,canonical_versions) as detalhe
  from migration_summary
  union all
  select 'Conteúdo original no registro',
    case when confirmed_content=expected_count then 'aprovado' else 'pendente' end,
    format('%s/%s hashes diretos. Se o importador reformatou SQL, conciliar os MD5 dos arquivos originais no registro da importação.',confirmed_content,expected_count)
  from migration_summary
  union all
  select 'Uma clínica fictícia', case when count(*)=1 and coalesce(bool_and(test_environment),false)
    then 'aprovado' else 'bloqueador' end, 'Identidade da clínica deve coincidir com o Preview.'
  from booking.clinic_settings
  union all
  select 'Agendamento desativado no pré-voo', case when count(*)=1 and coalesce(bool_and(not booking_enabled),false)
    then 'aprovado' else 'bloqueador' end, 'A jornada administrativa pode ser ensaiada sem habilitar o agendamento.'
  from booking.clinic_settings
  union all
  select 'Dois operadores Auth aptos e associados', case when (select count(*) from live_auth)=2
    and (select count(*) from live_auth u join booking.admin_users a on a.user_id=u.id where a.active)=2
    and (select count(*) from auth.users where is_anonymous)=0
    then 'aprovado' else 'bloqueador' end, 'Conta substituída só pode permanecer se estiver inativa para login.'
  union all
  select 'Dois papéis ativos com concessões e escopo exatos', case when
    count(*)=2 and count(distinct a.role)=2 and coalesce(bool_and(
      g.role_name is not null and a.permissions <@ g.permissions and a.permissions @> g.permissions
      and cardinality(a.permissions)=cardinality(g.permissions)
      and case a.role when 'proprietario' then a.professional_id is null
           when 'profissional' then exists (select 1 from booking.professionals p where p.id=a.professional_id and p.active)
           else false end),false)
    then 'aprovado' else 'bloqueador' end, 'Compare o vínculo da profissional com o UUID configurado no Preview em canal privado.'
  from booking.admin_users a left join grants g on g.role_name=a.role::text where a.active
  union all
  select 'Restrição de concessões privadas validada', case
    when not exists (select 1 from private_constraint) then 'bloqueador'
    when exists (select 1 from private_constraint join expected_constraint using (definition)) then 'aprovado'
    else 'pendente' end,
    'Compara a expressão do provisionamento e o profissional ativo. Revisar equivalência semântica se a forma divergir.'
  union all
  select 'Índice único válido por papel ativo', case when exists (
    select 1 from pg_index i where i.indrelid='booking.admin_users'::regclass
      and i.indisunique and i.indisvalid and i.indisready and pg_get_indexdef(i.indexrelid) ~ '\(role\) WHERE active$'
  ) then 'aprovado' else 'bloqueador' end, 'Preserva um operador ativo por papel.'
  union all
  select 'Portal fechado no banco', case when not exists (select 1 from booking.portal_members)
    and exists (select 1 from pg_constraint where conrelid='booking.portal_members'::regclass
      and convalidated and pg_get_constraintdef(oid)='CHECK (false)')
  then 'aprovado' else 'bloqueador' end, 'Verificar também HTTP 404.'
  union all
  select 'RLS e ausência de acesso direto às relações', case when not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('booking','booking_api') and c.relkind in ('r','p','v','m','f')
      and ((c.relkind in ('r','p') and not c.relrowsecurity) or exists (
        select 1 from unnest(array['anon','authenticated','service_role']) as roles(role_name)
        where has_table_privilege(role_name,c.oid,'select,insert,update,delete,truncate,references,trigger')
      ))
  ) then 'aprovado' else 'bloqueador' end, 'Tabelas privadas sem acesso direto pelos papéis de aplicação.'
  union all
  select 'RPCs sem execução anônima e funções internas restritas', case when not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='booking_api' and has_function_privilege('anon',p.oid,'execute'))
      or (n.nspname='booking' and exists (
        select 1 from unnest(array['anon','authenticated','service_role']) as roles(role_name)
        where has_function_privilege(role_name,p.oid,'execute')))
  ) then 'aprovado' else 'bloqueador' end, 'A autorização em AAL2 e o escopo também são exercitados nas APIs.'
  union all
  select 'RPCs essenciais disponíveis aos papéis esperados', case when coalesce(bool_and(
    coalesce(has_function_privilege(access_role,to_regprocedure(signature),'execute'),false)
  ),false) then 'aprovado' else 'bloqueador' end, 'Contexto, Agenda, Pacientes, Clínico, Orçamentos, Financeiro e identidade.'
  from critical_rpc
  union all
  select 'Dois operadores com TOTP verificado', case when count(distinct a.user_id)=2 then 'aprovado' else 'pendente' end,
    format('%s/2 operadores com TOTP verificado. Completar e retestar individualmente.',count(distinct a.user_id))
  from booking.admin_users a join auth.mfa_factors f on f.user_id=a.user_id
  where a.active and f.status='verified' and f.factor_type='totp'
)
select verificacao, estado, detalhe from checks;

rollback;
