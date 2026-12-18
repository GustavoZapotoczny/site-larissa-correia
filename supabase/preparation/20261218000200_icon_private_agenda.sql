-- Complemento do candidato V25.13.1, exclusivo para a instalação nova e fechada.
-- Extrai os contratos operacionais da Agenda sem carregar dados ou concessões de homologação.
begin;
set local search_path = '';
set local lock_timeout = '5s';
lock table booking.private_operations, booking.clinic_settings, booking.appointments, auth.users,
  supabase_migrations.schema_migrations in share row exclusive mode;
select pg_advisory_xact_lock(1212,1);

do $$
begin
  if (select count(*) from supabase_migrations.schema_migrations) <> 30
    or not exists (select from supabase_migrations.schema_migrations where version = '20261215000100')
    or exists (select from booking.private_operations) or exists (select from auth.users)
    or exists (select from booking.clinic_settings) or exists (select from booking.appointments)
    or to_regclass('booking.homologation_owner_grant') is not null then
    raise exception 'O complemento exige o candidato privado vazio e separado da homologação.';
  end if;
end;
$$;

alter table booking.appointments drop constraint appointments_protocol_check,
  add constraint appointments_protocol_check check (protocol ~ '^PRV-[A-F0-9]{32}$'),
  drop constraint appointments_source_check,
  add constraint appointments_source_check check (source in ('admin-privado','remarcacao-privada'));

alter table booking.admin_users drop constraint admin_users_permissions_check,
  add constraint admin_users_permissions_check check (permissions <@ array[
    'admin.access','agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.reschedule','agenda.hours',
    'reception.read','reception.arrive','reception.start','reception.finish','reception.leave',
    'patients.read','patients.write','patients.link'
  ]);

create function booking.private_appointment_protocol() returns text
language sql volatile set search_path='' as $$
  select 'PRV-' || upper(replace(gen_random_uuid()::text,'-',''))
$$;
revoke all on function booking.private_appointment_protocol() from public,anon,authenticated,service_role;

-- Mantém o perfil operacional e identifica a instalação no contexto validado.
do $$
declare
  source text := pg_get_functiondef('booking_api.admin_context()'::regprocedure);
  old_permissions constant text := '''patients.read'',''patients.write'',''patients.link'']';
  old_context constant text := '''noShowGraceMinutes'',grace_minutes)';
begin
  if strpos(source,old_permissions)=0 or strpos(source,old_context)=0 then
    raise exception 'Contexto da operação privada incompatível';
  end if;
  source:=replace(source,old_permissions,
    '''patients.read'',''patients.write'',''patients.link'',''agenda.hours'']');
  source:=replace(source,old_context,$new$'noShowGraceMinutes',grace_minutes,
    'privateOperations',(select jsonb_build_object('clinic',cfg.clinic_id,'professional',cfg.professional_id)
      from booking.private_operations cfg where cfg.operator_id=actor))$new$);
  execute source;
end;
$$;

create table booking.admin_agenda_hours (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  weekday smallint check (weekday between 0 and 6),
  work_date date check (isfinite(work_date)),
  windows jsonb not null check (jsonb_typeof(windows)='array' and jsonb_array_length(windows)<=8),
  effective_from date not null,
  version uuid not null default gen_random_uuid(),
  check ((weekday is null)<>(work_date is null)),
  unique nulls not distinct (professional_id,weekday,work_date)
);
alter table booking.admin_agenda_hours enable row level security;
revoke all on booking.admin_agenda_hours from public,anon,authenticated,service_role;
create trigger lock_schedule before insert or update or delete on booking.admin_agenda_hours
for each statement execute function booking.lock_schedule();

-- Exceção da data, jornada administrativa semanal e jornada original, nessa ordem.
-- Uma lista vazia fecha o dia. Os dados de disponibilidade pública são independentes.
create function booking.admin_working_windows(p_date date,p_professional uuid)
returns table(professional_id uuid,opens_at time,closes_at time)
language sql stable set search_path='' as $$
  select p.id,h.opens_at,h.closes_at
  from booking.professionals p
  left join booking.admin_agenda_hours exact on exact.professional_id=p.id and exact.work_date=p_date
  left join booking.admin_agenda_hours weekly on weekly.professional_id=p.id
    and weekly.weekday=extract(dow from p_date) and weekly.effective_from<=p_date
  cross join lateral (
    select time '00:00'+make_interval(mins=>item.start),
      case when item."end"=1440 then time '24:00' else time '00:00'+make_interval(mins=>item."end") end
    from jsonb_to_recordset(coalesce(exact.windows,weekly.windows)) as item(start integer,"end" integer)
    union all
    select w.opens_at,w.closes_at from booking.working_hours w
    where exact.id is null and weekly.id is null and w.professional_id=p.id and w.active
      and w.weekday=extract(dow from p_date) and w.effective_dates @> p_date
  ) h(opens_at,closes_at)
  where p.active and (p_professional is null or p.id=p_professional)
$$;

create function booking.admin_available_slots(
  service booking.services, clinic booking.clinic_settings, first_day date, last_day date,
  reference_time timestamptz, only_professional uuid default null, except_appointment uuid default null
)
returns table(day date,starts_at timestamptz,ends_at timestamptz,occupied tstzrange,professional_id uuid)
language sql stable set search_path='' as $$
  with days as (
    select d::date as day from generate_series(
      greatest(first_day,(reference_time at time zone clinic.timezone)::date)::timestamp,
      least(last_day,(reference_time at time zone clinic.timezone)::date+clinic.maximum_days)::timestamp,interval '1 day'
    ) d
  ), windows as (
    select d.day,w.professional_id,(d.day+w.opens_at) at time zone clinic.timezone as opens_at,
      (d.day+w.closes_at) at time zone clinic.timezone as closes_at
    from days d cross join lateral booking.admin_working_windows(d.day,only_professional) w
    join booking.professional_services ps on ps.professional_id=w.professional_id and ps.service_id=service.id
  ), candidates as (
    select w.day,w.professional_id,g.start_time,g.start_time+make_interval(mins=>service.duration_minutes) as finish_time,
      tstzrange(g.start_time-make_interval(mins=>service.before_minutes),
        g.start_time+make_interval(mins=>service.duration_minutes+service.after_minutes),'[)') as occupancy
    from windows w cross join lateral generate_series(w.opens_at,
      w.closes_at-make_interval(mins=>service.duration_minutes+service.after_minutes),
      make_interval(mins=>clinic.slot_step_minutes)) g(start_time)
    where g.start_time>=w.opens_at+make_interval(mins=>service.before_minutes)
      and g.start_time>=date_trunc('minute',reference_time)
  )
  select distinct c.day,c.start_time,c.finish_time,c.occupancy,c.professional_id from candidates c
  where not exists(select 1 from booking.schedule_blocks b where b.active and b.occupied && c.occupancy
    and (b.professional_id is null or b.professional_id=c.professional_id))
    and not exists(select 1 from booking.appointments a where a.professional_id=c.professional_id
      and a.status in ('solicitado','confirmado') and a.occupied && c.occupancy and a.id is distinct from except_appointment)
$$;

create function booking_api.admin_agenda_hours(p_professional uuid,p_target jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  clinic booking.clinic_settings := booking.admin_test_clinic();
  today date := (statement_timestamp() at time zone clinic.timezone)::date;
  picked_day date := (p_target->>'date')::date;
  picked_week smallint := (p_target->>'weekday')::smallint;
  rule booking.admin_agenda_hours;
  weekday_ref date;
  inherited jsonb;
begin
  perform booking.agenda_scope('agenda.hours',p_professional);
  if p_professional is null or (picked_day is null)=(picked_week is null)
    or (picked_day is not null and picked_day not between today and today+clinic.maximum_days)
    or (picked_week is not null and picked_week not between 0 and 6) then
    raise exception using errcode='BK005',message='invalid_hours_target';
  end if;
  if not exists(select 1 from booking.professionals p where p.id=p_professional and p.active) then
    raise exception using errcode='BK016',message='inactive_professional';
  end if;
  select * into rule from booking.admin_agenda_hours a where a.professional_id=p_professional
    and a.weekday is not distinct from picked_week and a.work_date is not distinct from picked_day;
  weekday_ref := coalesce(picked_day,today+((picked_week-extract(dow from today)::int+7)%7));
  if picked_day is not null then
    select a.windows into inherited from booking.admin_agenda_hours a where a.professional_id=p_professional
      and a.weekday=extract(dow from picked_day) and a.effective_from<=picked_day;
  end if;
  if inherited is null then
    select coalesce(jsonb_agg(jsonb_build_object('start',extract(epoch from w.opens_at)::int/60,
      'end',extract(epoch from w.closes_at)::int/60) order by w.opens_at,w.closes_at),'[]') into inherited
    from (select distinct h.opens_at,h.closes_at from booking.working_hours h where h.professional_id=p_professional
      and h.active and h.weekday=extract(dow from weekday_ref) and h.effective_dates @> weekday_ref) w;
  end if;
  return jsonb_build_object('version',rule.version,'windows',coalesce(rule.windows,inherited));
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception using errcode='BK005',message='invalid_hours_target';
end;
$$;

create function booking.change_admin_agenda_hours(p_payload jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  clinic booking.clinic_settings := booking.admin_test_clinic();
  current_time_at timestamptz := clock_timestamp();
  today date := (current_time_at at time zone clinic.timezone)::date;
  profile_id uuid := (p_payload->>'professionalId')::uuid;
  target jsonb := p_payload->'target';
  picked_day date := (target->>'date')::date;
  picked_week smallint := (target->>'weekday')::smallint;
  edited jsonb := nullif(p_payload->'windows','null'::jsonb);
  prior booking.admin_agenda_hours;
  prior_version uuid := (p_payload->>'version')::uuid;
  protected_ids uuid[];
  window_row record;
  previous_end integer := -1;
  result_id uuid;
begin
  perform booking.agenda_scope('agenda.hours',profile_id);
  if profile_id is null or not (p_payload ? 'version' and p_payload ? 'windows')
    or (picked_day is null)=(picked_week is null)
    or (picked_day is not null and picked_day not between today and today+clinic.maximum_days)
    or (picked_week is not null and picked_week not between 0 and 6) then
    raise exception using errcode='BK005',message='invalid_hours_target';
  end if;
  if not exists(select 1 from booking.professionals p where p.id=profile_id and p.active) then
    raise exception using errcode='BK016',message='inactive_professional';
  end if;
  if edited is not null then
    if jsonb_typeof(edited)<>'array' or jsonb_array_length(edited)>8 then
      raise exception using errcode='BK005',message='invalid_hours_windows';
    end if;
    for window_row in select * from jsonb_to_recordset(edited) as item(start integer,"end" integer) order by start loop
      if window_row.start is null or window_row."end" is null or window_row.start not between 0 and 1439
        or window_row."end" not between window_row.start+1 and 1440 or window_row.start<previous_end then
        raise exception using errcode='BK005',message='invalid_hours_windows';
      end if;
      previous_end := window_row."end";
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('start',start,'end',"end") order by start),'[]') into edited
    from jsonb_to_recordset(edited) as item(start integer,"end" integer);
  end if;
  select * into prior from booking.admin_agenda_hours a where a.professional_id=profile_id
    and a.weekday is not distinct from picked_week and a.work_date is not distinct from picked_day;
  if prior.version is distinct from prior_version then
    raise exception using errcode='BK010',message='stale_hours';
  end if;
  if edited is null and prior.id is null then
    raise exception using errcode='BK005',message='hours_not_configured';
  end if;

  -- O comando administrativo já detém o mesmo lock das reservas e bloqueios.
  select array_agg(a.id) into protected_ids
  from booking.appointments a cross join lateral (select (a.starts_at at time zone clinic.timezone)::date as day) d
  where a.professional_id=profile_id and a.status in ('solicitado','confirmado') and a.ends_at>=current_time_at
    and (d.day=picked_day or extract(dow from d.day)=picked_week)
    and exists(select 1 from booking.admin_working_windows(d.day,profile_id) w
      where tstzrange((d.day+w.opens_at) at time zone clinic.timezone,(d.day+w.closes_at) at time zone clinic.timezone,'[)') @> a.occupied);
  if edited is null then
    delete from booking.admin_agenda_hours where id=prior.id returning id into result_id;
  else
    insert into booking.admin_agenda_hours(professional_id,weekday,work_date,windows,effective_from)
      values(profile_id,picked_week,picked_day,edited,today)
      on conflict(professional_id,weekday,work_date) do update set
        windows=excluded.windows,effective_from=excluded.effective_from,version=gen_random_uuid()
      returning id into result_id;
  end if;
  if exists(select 1 from booking.appointments a
    cross join lateral (select (a.starts_at at time zone clinic.timezone)::date as day) d
    where a.id=any(protected_ids) and not exists(select 1 from booking.admin_working_windows(d.day,profile_id) w
      where tstzrange((d.day+w.opens_at) at time zone clinic.timezone,(d.day+w.closes_at) at time zone clinic.timezone,'[)') @> a.occupied)) then
    raise exception using errcode='BK023',message='hours_would_displace_booking';
  end if;

  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(auth.uid(),'agenda.blocks',result_id,gen_random_uuid(),'permitido',
      jsonb_build_object('operacao','hours-save','atendimento',result_id,'profissional',profile_id,
        'dia',picked_day,'diaSemana',picked_week,'jornadaAnterior',prior.windows,'jornada',edited));
  return jsonb_build_object('id',result_id,'operation','hours-save','status',case when edited is null then 'padrao' else 'vigente' end,
    'professionalId',profile_id);
end;
$$;

-- Reusa os recibos e a recuperação da Agenda sem alterar operações existentes.
do $$
declare
  patch record;
  source text;
begin
  for patch in select * from (values
    ('booking.agenda_operation_permission(text)', $old$(?x)\mselect\s+case\s+p_operation\s+when\s+'create'$old$,
      $new$select case p_operation when 'hours-save' then 'agenda.hours' when 'create'$new$),
    ('booking.private_operations_agenda_command(uuid,jsonb)',
      $old$(?x)\mperform\s+booking\.agenda_scope\s*\(\s*case\s+when\s+starts_with\s*\(\s*op\s*,\s*'wait-'\s*\)
        \s+then\s+'waiting\.read'\s+else\s+'reception\.read'\s+end\s*\)\s*;$old$,
      $new$if op<>'hours-save' then
    perform booking.agenda_scope(case when starts_with(op,'wait-') then 'waiting.read' else 'reception.read' end);
  end if;$new$),
    ('booking.private_operations_agenda_command(uuid,jsonb)',
      $old$(?x)\mresult\s*:=\s*case\s+when\s+starts_with\s*\(\s*op\s*,\s*'wait-'\s*\)\s+then
        \s+booking\.change_waiting\s*\(\s*p_payload\s*\)\s+else\s+booking\.change_journey\s*\(\s*p_payload\s*\)\s+end\s*;$old$,
      $new$result:=case when op='hours-save' then booking.change_admin_agenda_hours(p_payload)
    when starts_with(op,'wait-') then booking.change_waiting(p_payload) else booking.change_journey(p_payload) end;$new$),
    ('booking.agenda_read_v1341(date,date,uuid,text,text)',
      $old$(?x)\mjoin\s+booking\.working_hours\s+w\s+on\s+w\.active\s+and\s+w\.weekday\s*=\s*
        extract\s*\(\s*dow\s+from\s+d\.day\s*\)\s+and\s+w\.effective_dates\s*@>\s*d\.day\M$old$,
      $new$cross join lateral booking.admin_working_windows(d.day,scoped) w$new$),
    ('booking.agenda_read_v1341(date,date,uuid,text,text)',
      $old$(?x)'events'\s*,\s*items\s*,$old$,
      $new$'events',items,'hoursThrough',local_now::date+(booking.admin_test_clinic()).maximum_days,$new$),
    ('booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)',
      $old$(?x)\mif\s+not\s+exists\s*\(\s*select\s+1\s+from\s+booking\.working_hours\s+w
        \s+where\s+w\.professional_id\s*=\s*professional\s+and\s+w\.active\s+and
        \s+w\.weekday\s*=\s*extract\s*\(\s*dow\s+from\s+day\s*\)
        \s+and\s+w\.effective_dates\s*@>\s*day\s+and\s+tstzrange\s*\(
          \s*\(\s*day\s*\+\s*w\.opens_at\s*\)\s+at\s+time\s+zone\s+clinic\.timezone\s*,
          \s*\(\s*day\s*\+\s*w\.closes_at\s*\)\s+at\s+time\s+zone\s+clinic\.timezone\s*,\s*'\[\)'\s*
        \)\s*@>\s*reserved\s*\)\s*then\s+raise\s+exception\s+using\s+errcode\s*=\s*'BK013'
        \s*,\s*message\s*=\s*'outside_working_hours'\s*;\s*end\s+if\s*;$old$,
      $new$if not exists(select 1 from booking.admin_working_windows(day,professional) w
      where tstzrange((day+w.opens_at) at time zone clinic.timezone,(day+w.closes_at) at time zone clinic.timezone,'[)') @> reserved) then
    raise exception using errcode='BK013',message='outside_working_hours';
  end if;$new$)
  ) as patches(signature,pattern,replacement)
  loop
    source := pg_get_functiondef(to_regprocedure(patch.signature));
    if regexp_count(source,patch.pattern) is distinct from 1 then
      raise exception 'Jornada privada: definição incompatível em %',patch.signature;
    end if;
    execute regexp_replace(source,patch.pattern,patch.replacement);
  end loop;
end;
$$;

revoke all on function booking.admin_working_windows(date,uuid),booking.change_admin_agenda_hours(jsonb),
  booking_api.admin_agenda_hours(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_agenda_hours(uuid,jsonb) to authenticated;
-- Reaproveita a mesma seleção de vagas nos contratos de leitura e escrita do recorte.
do $$
declare
  signature text;
  source text;
begin
  foreach signature in array array[
    'booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)',
    'booking.reschedule(uuid,uuid,date,timestamptz)',
    'booking_api.admin_agenda_availability(uuid,uuid,date,uuid)'
  ] loop
    source:=pg_get_functiondef(signature::regprocedure);
    if regexp_count(source,'booking[.]available_slots\(')<>1 then
      raise exception 'Disponibilidade privada: definição incompatível em %',signature;
    end if;
    execute replace(replace(source,'booking.available_slots(','booking.admin_available_slots('),
      'lead_time_or_interval','past_or_slot_interval');
  end loop;
end;
$$;

-- A duração ajustada pertence à reserva administrativa. O serviço e sua
-- disponibilidade pública conservam a duração de catálogo.
alter table booking.appointments add column admin_duration_minutes integer
  check (admin_duration_minutes is null or (
    source in ('admin-privado','remarcacao-privada') and admin_duration_minutes between 10 and 240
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
      values(patient,professional,service.id,slot.starts_at,slot.ends_at,slot.occupied,booking.private_appointment_protocol(),'admin-privado',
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
      $old$booking[.]test_protocol\(\)$old$,
      $new$booking.private_appointment_protocol()$new$),
    ('booking.reschedule(uuid,uuid,date,timestamptz)',
      $old$(?x)'remarcacao-teste'\s*,\s*original\.privacy_notice_version\s*,\s*original\.id(?=\s*\))$old$,
      $new$'remarcacao-privada', original.privacy_notice_version, original.id, original.admin_duration_minutes$new$),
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
      raise exception 'Duração da Agenda privada: definição incompatível em %',patch.signature;
    end if;
    execute regexp_replace(source,patch.pattern,patch.replacement);
  end loop;
end;
$$;

revoke all on function booking.admin_available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)
  from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
