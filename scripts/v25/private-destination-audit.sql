-- V25.13.3. Executar em somente leitura após as 30 migrations e os dois SQLs privados.
-- Para comparar o emissor após cadastrar o vínculo, informe a referência do projeto novo abaixo.
begin transaction read only;
set local search_path = '';

with destino as (
  select 'INFORME_A_REFERENCIA_DO_PROJETO'::text as project_ref
), versoes as (
  select array[
      '20261202000100', '20261202000200', '20261202000300', '20261203000100', '20261203000200',
      '20261204172202', '20261204173215', '20261207124401', '20261207142422', '20261207143934',
      '20261207144113', '20261208130000', '20261208150000', '20261208170000', '20261208180000',
      '20261208190000', '20261209000100', '20261209000200', '20261209000300', '20261209000400',
      '20261209000500', '20261210000100', '20261210000200', '20261210000300', '20261210000400',
      '20261210000500', '20261211000100', '20261211000200', '20261211000300', '20261215000100'
  ]::text[] as esperadas
), rpcs(assinatura) as (
  values
    ('booking_api.admin_context()'),
    ('booking_api.admin_register_access()'),
    ('booking_api.admin_agenda_read(date,date,uuid,text,text)'),
    ('booking_api.admin_agenda_availability(uuid,uuid,date,uuid)'),
    ('booking_api.admin_agenda_adjusted_availability(uuid,uuid,date,integer)'),
    ('booking_api.admin_agenda_hours(uuid,jsonb)'),
    ('booking_api.admin_agenda_command(uuid,jsonb)'),
    ('booking_api.admin_agenda_recover(uuid,text,timestamptz)'),
    ('booking_api.admin_operational_read(text,jsonb)'),
    ('booking_api.admin_operational_history(text,uuid)'),
    ('booking_api.admin_patient_list(text,text,integer)'),
    ('booking_api.admin_patient_profile(uuid)'),
    ('booking_api.admin_patient_save(uuid,jsonb)')
), funcoes as (
  select to_regprocedure(assinatura)::oid as oid from rpcs
), papeis(papel) as (
  values ('anon'), ('authenticated'), ('service_role')
), tabelas(nome) as (
  values ('private_operations'), ('admin_agenda_hours'), ('clinic_settings'), ('admin_users'),
    ('patients'), ('appointments'), ('reception_journeys'), ('audit_logs'), ('portal_members'),
    ('admin_agenda_commands'), ('patient_registration_commands')
), guardas(tabela, nome) as (
  values ('booking.clinic_settings','private_operations_closed_public'),
    ('booking.portal_members','private_operations_closed_portal'),
    ('booking.appointments','appointments_protocol_check'),
    ('booking.appointments','appointments_source_check')
)
select
  current_setting('server_version') as postgres,
  (select array_agg(version::text order by version collate "C") from supabase_migrations.schema_migrations)
    = (select esperadas from versoes) as historico_exato_30,
  to_regclass('booking.homologation_owner_grant') is null as sem_concessao_de_homologacao,
  has_schema_privilege('authenticated','booking_api','USAGE')
    and not exists (select from papeis where has_schema_privilege(papel,'booking','USAGE')
      or (papel<>'authenticated' and has_schema_privilege(papel,'booking_api','USAGE'))) as schemas_restritos,
  not exists (select from funcoes where oid is null or not has_function_privilege('authenticated',oid,'EXECUTE'))
    and not exists (
      select from pg_proc p cross join papeis r
      where p.pronamespace in ('booking'::regnamespace,'booking_api'::regnamespace)
        and has_function_privilege(r.papel,p.oid,'EXECUTE')
        and (r.papel<>'authenticated' or not exists (select from funcoes f where f.oid=p.oid))
    ) as somente_rpcs_autorizadas,
  not exists (
    select from tabelas t left join pg_class c on c.oid=to_regclass('booking.'||t.nome)
    where c.relrowsecurity is distinct from true or exists (
      select from papeis r
      where has_table_privilege(r.papel,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
        or has_any_column_privilege(r.papel,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
    )
  ) as rls_ativa_e_sem_acesso_direto,
  not exists (select from guardas g where not exists (
    select from pg_constraint c where c.conrelid=to_regclass(g.tabela) and c.conname=g.nome and c.convalidated
      and (g.nome<>'appointments_protocol_check' or strpos(pg_get_constraintdef(c.oid),'PRV-')>0)
  )) and not exists (select from booking.clinic_settings where test_environment or booking_enabled)
    and not exists (select from booking.portal_members) as agendamento_e_portal_fechados,
  not exists (select from booking.private_operations where enabled) as operacao_desativada,
  not exists (select from auth.users)
    and not exists (select from booking.clinic_settings)
    and not exists (select from booking.professionals)
    and not exists (select from booking.admin_users)
    and not exists (select from booking.services)
    and not exists (select from booking.patients)
    and not exists (select from booking.appointments)
    and not exists (select from booking.audit_logs)
    and not exists (select from booking.private_operations) as vazia_antes_do_provisionamento,
  (select case when not exists (select from booking.private_operations) then null
    else project_ref ~ '^[a-z0-9]{20}$'
      and exists (select from booking.private_operations cfg
        join booking.admin_users u on u.user_id=cfg.operator_id and u.active
          and u.role='recepcao' and u.professional_id=cfg.professional_id
        join booking.professionals p on p.id=cfg.professional_id and p.active
        join auth.users a on a.id=cfg.operator_id and a.email_confirmed_at is not null and not a.is_anonymous
        where cfg.issuer='https://'||project_ref||'.supabase.co/auth/v1'
          and u.permissions @> array['admin.access','agenda.read'])
      and (select count(*) from booking.professionals)=1
      and (select count(*) from booking.admin_users where active)=1 end
   from destino) as vinculo_e_emissor_conferidos;
commit;
