-- V25.11. Pesquisa exata de CPF e duração de reservas administrativas.
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant in share row exclusive mode;
lock table supabase_migrations.schema_migrations in share row exclusive mode;

do $$
declare
  source text:=pg_get_functiondef('booking_api.admin_patient_list(text,text,integer)'::regprocedure);
  pattern constant text:=$old$(?x)\mor\s+staff\s+is\s+null\s+and\s*\(\s*strpos\s*\(
    \s*coalesce\s*\(\s*lower\s*\(\s*p\.email\s*\)\s*,\s*''\s*\)\s*,\s*term\s*\)\s*>\s*0\M$old$;
begin
  if (select count(*) from supabase_migrations.schema_migrations)<>35
    or not exists(select 1 from supabase_migrations.schema_migrations where version='20261215000500')
    or (select count(*) from booking.clinic_settings)<>1
    or not exists(select 1 from booking.clinic_settings where test_environment and not booking_enabled)
    or (select count(*) from booking.homologation_owner_grant)<>1
    or regexp_count(source,pattern) is distinct from 1 then
    raise exception 'V25.11: pré-condições da homologação privada com 35 migrations não atendidas';
  end if;

  -- A mesma regra que protege CPF e telefone na ficha continua aplicada à pesquisa.
  execute regexp_replace(source,pattern,$new$or staff is null and (strpos(coalesce(lower(p.email),''),term)>0
            or term ~ '^[0-9.-]+$' and booking.valid_cpf(regexp_replace(term,'[^0-9]','','g'))
              and p.cpf=regexp_replace(term,'[^0-9]','','g')$new$);
  if has_function_privilege('anon','booking_api.admin_patient_list(text,text,integer)','EXECUTE')
    or not has_function_privilege('authenticated','booking_api.admin_patient_list(text,text,integer)','EXECUTE') then
    raise exception 'V25.11: privilégios da pesquisa incompatíveis';
  end if;
end;
$$;

-- A duração ajustada pertence à reserva administrativa. O serviço e sua
-- disponibilidade pública conservam a duração de catálogo.
alter table booking.appointments add column admin_duration_minutes integer
  check (admin_duration_minutes is null or (
    source in ('admin-teste','remarcacao-teste') and admin_duration_minutes between 10 and 240
    and extract(epoch from ends_at-starts_at)=admin_duration_minutes*60));

create function booking.guard_admin_duration() returns trigger language plpgsql set search_path='' as $$
begin
  if new.admin_duration_minutes is distinct from old.admin_duration_minutes then
    raise exception using errcode='BK008',message='immutable_appointment_duration';
  end if;
  return new;
end;
$$;
revoke all on function booking.guard_admin_duration() from public,anon,authenticated,service_role;
create trigger guard_admin_duration before update of admin_duration_minutes on booking.appointments
for each row execute function booking.guard_admin_duration();

create function booking_api.admin_agenda_adjusted_availability(p_service uuid,p_professional uuid,p_date date,p_duration integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  clinic booking.clinic_settings:=booking.admin_test_clinic();
  svc booking.services;
  today date:=(statement_timestamp() at time zone clinic.timezone)::date;
begin
  if p_professional is null or p_date is null or p_date not between today and today+clinic.maximum_days
    or p_duration is null or p_duration not between 10 and 240 then
    raise exception using errcode='BK005',message='invalid_adjusted_duration';
  end if;
  perform booking.agenda_scope('agenda.create',p_professional);
  select * into svc from booking.services where id=p_service and active;
  if not found then raise exception using errcode='BK002',message='service_unavailable'; end if;
  svc.duration_minutes:=p_duration;
  return coalesce((select jsonb_agg(to_char(s.starts_at at time zone clinic.timezone,'HH24:MI') order by s.starts_at)
    from booking.admin_available_slots(svc,clinic,p_date,p_date,statement_timestamp(),p_professional) s),'[]');
end;
$$;
revoke all on function booking_api.admin_agenda_adjusted_availability(uuid,uuid,date,integer)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_agenda_adjusted_availability(uuid,uuid,date,integer) to authenticated;

do $$
declare
  patch record;
  source text;
begin
  for patch in select * from (values
    ('booking.agenda_command_v134(uuid,jsonb)',
      $old$(?x)\mselect\s*\*\s*into\s+slot\s+from\s+booking\.agenda_slot\s*\(
        \s*service\s*,\s*clinic\s*,\s*requested_date\s*,\s*starts\s*,\s*professional\s*\)$old$,
      $new$if p_payload ? 'duration' then
      if jsonb_typeof(p_payload->'duration')<>'number' or (p_payload->>'duration') !~ '^[0-9]{2,3}$'
        or (p_payload->>'duration')::integer not between 10 and 240 then
        raise exception using errcode='BK005',message='invalid_adjusted_duration';
      end if;
      service.duration_minutes:=(p_payload->>'duration')::integer;
    end if;
    select * into slot from booking.agenda_slot(service,clinic,requested_date,starts,professional)$new$),
    ('booking.agenda_command_v134(uuid,jsonb)',
      $old$(?x)\minsert\s+into\s+booking\.appointments\s*\(\s*patient_id\s*,\s*professional_id\s*,\s*service_id
        \s*,\s*starts_at\s*,\s*ends_at\s*,\s*occupied\s*,\s*protocol\s*,\s*source\s*,\s*privacy_notice_version\s*\)
        \s*values\s*\(\s*patient\s*,\s*professional\s*,\s*service\.id\s*,\s*slot\.starts_at\s*,\s*slot\.ends_at
        \s*,\s*slot\.occupied\s*,\s*booking\.test_protocol\s*\(\s*\)\s*,\s*'admin-teste'\s*,\s*clinic\.privacy_notice_version\s*\)$old$,
      $new$insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,admin_duration_minutes)
      values(patient,professional,service.id,slot.starts_at,slot.ends_at,slot.occupied,booking.test_protocol(),'admin-teste',
        clinic.privacy_notice_version,(p_payload->>'duration')::integer)$new$),
    ('booking.agenda_command_v134(uuid,jsonb)',
      $old$(?x)\mservice\.duration_minutes\s*\*\s*60\s*<>\s*extract\s*\(
        \s*epoch\s+from\s+current_item\.ends_at\s*-\s*current_item\.starts_at\s*\)$old$,
      $new$coalesce(current_item.admin_duration_minutes,service.duration_minutes)*60<>extract(epoch from current_item.ends_at-current_item.starts_at)$new$),
    ('booking.reschedule(uuid,uuid,date,timestamptz)',
      $old$(?x)\mselect\s*\*\s*into\s+slot\s+from\s+booking\.admin_available_slots\s*\(\s*service\s*,\s*clinic\s*,$old$,
      $new$service.duration_minutes:=coalesce(original.admin_duration_minutes,service.duration_minutes);
  select * into slot
  from booking.admin_available_slots(service, clinic,$new$),
    ('booking.reschedule(uuid,uuid,date,timestamptz)',
      $old$(?x)\mrescheduled_from\s*\)\s*values\s*\($old$,
      $new$rescheduled_from, admin_duration_minutes
  ) values ($new$),
    ('booking.reschedule(uuid,uuid,date,timestamptz)',
      $old$(?x)'remarcacao-teste'\s*,\s*original\.privacy_notice_version\s*,\s*original\.id(?=\s*\))$old$,
      $new$'remarcacao-teste', original.privacy_notice_version, original.id, original.admin_duration_minutes$new$),
    ('booking_api.admin_agenda_availability(uuid,uuid,date,uuid)',
      $old$(?x)\mreturn\s+coalesce\s*\(\s*\(\s*select\s+jsonb_agg\s*\(\s*to_char\s*\(\s*s\.starts_at\M$old$,
      $new$svc.duration_minutes:=coalesce(original.admin_duration_minutes,svc.duration_minutes);
  return coalesce((select jsonb_agg(to_char(s.starts_at$new$),
    ('booking.agenda_read_v1341(date,date,uuid,text,text)',
      $old$(?x)'events'\s*,\s*items\s*,\s*'hoursThrough'\s*,$old$,
      $new$'events',items,'customDuration',true,'hoursThrough',$new$)
  ) as patches(signature,pattern,replacement)
  loop
    source:=pg_get_functiondef(to_regprocedure(patch.signature));
    if regexp_count(source,patch.pattern) is distinct from 1 then
      raise exception 'V25.11: definição administrativa incompatível em %',patch.signature;
    end if;
    execute regexp_replace(source,patch.pattern,patch.replacement);
  end loop;
end;
$$;

insert into supabase_migrations.schema_migrations(version,name) values('20261215000600','icon_admin_easy_experience');
notify pgrst,'reload schema';
commit;

select 'V25.11 instalada' as resultado,
  (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_fechado;
