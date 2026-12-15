-- V25.10.3. Execute somente no banco privado de homologação.
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant in share row exclusive mode;
lock table supabase_migrations.schema_migrations in share row exclusive mode;

do $$
declare
  target regprocedure:=to_regprocedure('booking_api.admin_clinical_read(uuid)');
  source text;
  previous text:=$old$select a.id,a.lineage_id,a.starts_at,s.display_name as service from booking.appointments a
      join booking.services s on s.id=a.service_id$old$;
  replacement text:=$new$select a.id,a.lineage_id,a.starts_at,s.display_name as service,
      j.started_at,j.finished_at,not booking.clinical_encounter_is_future(a.id) as facts_allowed
      from booking.appointments a
      join booking.services s on s.id=a.service_id
      left join booking.reception_journeys j on j.appointment_id=a.id and j.professional_id=a.professional_id$new$;
begin
  if (select count(*) from supabase_migrations.schema_migrations)<>32
    or not exists(select 1 from supabase_migrations.schema_migrations where version='20261215000200')
    or (select count(*) from booking.homologation_owner_grant)<>1
    or (select count(*) from booking.clinic_settings)<>1
    or not exists(select 1 from booking.clinic_settings where test_environment and not booking_enabled) then
    raise exception 'V25.10.3: pré-requisitos da homologação privada não atendidos';
  end if;
  source:=pg_get_functiondef(target);
  if source is null or strpos(source,previous)=0 or strpos(source,'booking.homologation_owner()')=0 then
    raise exception 'V25.10.3: leitura clínica incompatível com a versão instalada';
  end if;
  execute replace(source,previous,replacement);
  if not has_function_privilege('authenticated',target,'EXECUTE')
    or has_function_privilege('anon',target,'EXECUTE')
    or not exists(select 1 from pg_proc where oid=target and prosecdef)
    or not exists(select 1 from pg_trigger where tgrelid='booking.clinical_records'::regclass
      and tgname='clinical_encounter_guard' and tgenabled='O')
    or not exists(select 1 from pg_trigger where tgrelid='booking.clinical_tooth_events'::regclass
      and tgname='clinical_tooth_append_draft' and tgenabled='O') then
    raise exception 'V25.10.3: verificação de integridade clínica falhou';
  end if;
end;
$$;

insert into supabase_migrations.schema_migrations(version,name)
values('20261215000300','icon_homologation_clinical_journey');
notify pgrst,'reload schema';
commit;

select 'V25.10.3 instalada' as resultado,
  (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_fechado;
