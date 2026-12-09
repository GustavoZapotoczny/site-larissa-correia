-- All new operations use the existing AAL2 identity, schedule lock and command ledger.
alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match'
]);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v1341;
revoke all on function booking.admin_context_v1341() from public, anon, authenticated, service_role;

create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb := booking.admin_context_v1341();
  allowed text[];
begin
  if base->>'estado' is distinct from 'autorizado' then return base; end if;
  allowed := case base->>'perfil'
    when 'administrador' then array['reception.read','reception.arrive','reception.start','reception.finish','reception.leave',
      'reception.absence','reception.correct','requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match']
    when 'recepcao' then array['reception.read','reception.arrive','reception.start','reception.finish','reception.leave',
      'reception.absence','requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match']
    when 'dentista' then array['reception.read','reception.start','reception.finish']
    else array[]::text[] end;
  return jsonb_set(base,'{permissoes}',base->'permissoes' || coalesce((
    select jsonb_agg(allowed_permission order by allowed_permission)
    from booking.admin_users u cross join unnest(allowed) as permissions(allowed_permission)
    where u.user_id=auth.uid() and allowed_permission=any(u.permissions)
  ), '[]'::jsonb));
end;
$$;

create table booking.reception_journeys (
  appointment_id uuid primary key references booking.appointments(id) on delete restrict,
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  arrived_at timestamptz not null check (isfinite(arrived_at)),
  started_at timestamptz check (isfinite(started_at) and started_at>=arrived_at),
  finished_at timestamptz check (isfinite(finished_at) and started_at is not null and finished_at>=started_at),
  left_at timestamptz check (isfinite(left_at) and left_at>=arrived_at),
  departure_reason text check (departure_reason in ('desistencia','reagendamento-necessario','motivo-administrativo')),
  check (left_at is null or (finished_at is not null and left_at>=finished_at and departure_reason is null)
    or (started_at is null and departure_reason is not null)),
  check (departure_reason is null or left_at is not null)
);
create unique index reception_one_in_progress on booking.reception_journeys(professional_id)
  where started_at is not null and finished_at is null;

create table booking.waiting_list (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients(id) on delete restrict,
  service_id uuid not null references booking.services(id) on delete restrict,
  professional_id uuid references booking.professionals(id) on delete restrict,
  flexible boolean not null default true,
  date_from date not null,
  date_through date not null,
  weekdays integer[] not null,
  time_from time not null,
  time_through time not null,
  priority integer not null check (priority between 0 and 2),
  status text not null default 'aguardando' check (status in ('aguardando','encaixado','cancelado','encerrado')),
  close_reason text check (close_reason in ('desistencia','solicitacao-resolvida','ajuste-administrativo')),
  appointment_id uuid unique references booking.appointments(id) on delete restrict,
  matched_at timestamptz,
  created_by uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check (isfinite(date_from) and isfinite(date_through) and date_through-date_from between 0 and 120),
  check (weekdays <@ array[0,1,2,3,4,5,6] and cardinality(weekdays) between 1 and 7 and array_position(weekdays,null) is null),
  check (time_from<time_through and extract(second from time_from)=0 and extract(second from time_through)=0),
  check (professional_id is not null or flexible),
  check ((status='encaixado')=(appointment_id is not null) and (status='encaixado')=(matched_at is not null)),
  check ((status in ('cancelado','encerrado'))=(close_reason is not null))
);
create index waiting_open_preferences on booking.waiting_list(service_id,date_from,date_through) where status='aguardando';
create index waiting_by_date on booking.waiting_list(created_at desc,id desc);
create unique index waiting_same_intent on booking.waiting_list
  (patient_id,service_id,professional_id,flexible,date_from,date_through,weekdays,time_from,time_through) nulls not distinct where status='aguardando';

alter table booking.reception_journeys enable row level security;
alter table booking.waiting_list enable row level security;
revoke all on booking.reception_journeys, booking.waiting_list from public, anon, authenticated, service_role;

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change'
));
create index audit_operational_reference on booking.audit_logs ((agenda_details->>'atendimento'),created_at desc)
  where agenda_details is not null;

create function booking.guard_journey_schedule() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status is distinct from new.status and exists (
    select 1 from booking.reception_journeys j where j.appointment_id=old.id
  ) then raise exception using errcode='BK019',message='journey_already_started'; end if;
  return new;
end;
$$;
create trigger guard_journey_schedule before update of status on booking.appointments
for each row execute function booking.guard_journey_schedule();

create function booking.journey_state(a booking.appointments,j booking.reception_journeys)
returns text language sql stable set search_path = '' as $$
  select case when a.status<>'confirmado' then a.status::text
    when j.finished_at is not null then 'concluido'
    when j.left_at is not null then 'saiu-sem-atendimento'
    when j.started_at is not null then 'atendimento'
    when j.arrived_at is not null then 'recepcao'
    else 'confirmado' end;
$$;

create function booking.journey_times(j booking.reception_journeys)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('arrival',j.arrived_at,'started',j.started_at,'finished',j.finished_at,
    'departure',j.left_at,'reason',j.departure_reason);
$$;

create or replace function booking.agenda_operation_permission(p_operation text)
returns text language sql immutable set search_path = '' as $$
  select case p_operation when 'create' then 'agenda.create' when 'confirm' then 'agenda.confirm'
    when 'cancel' then 'agenda.cancel' when 'move' then 'agenda.reschedule' when 'block' then 'agenda.blocks' when 'unblock' then 'agenda.unblock'
    when 'arrive' then 'reception.arrive' when 'start' then 'reception.start' when 'finish' then 'reception.finish'
    when 'depart' then 'reception.leave' when 'depart-early' then 'reception.leave' when 'no-show' then 'reception.absence'
    when 'wait-create' then 'waiting.create' when 'wait-update' then 'waiting.update' when 'wait-cancel' then 'waiting.close'
    when 'wait-close' then 'waiting.close' when 'wait-match' then 'waiting.match' end;
$$;

create function booking.change_journey(p_payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  op text := p_payload->>'op';
  permission text := booking.agenda_operation_permission(op);
  a booking.appointments;
  j booking.reception_journeys;
  now_at timestamptz := clock_timestamp();
  prior text;
  today date := (now_at at time zone 'America/Sao_Paulo')::date;
  reason text := p_payload->>'reason';
begin
  select * into a from booking.appointments where lineage_id=(p_payload->>'id')::uuid and status<>'remarcado' for update;
  if not found then raise exception using errcode='BK009',message='event_unavailable'; end if;
  perform booking.agenda_scope('reception.read',a.professional_id);
  perform booking.agenda_scope(permission,a.professional_id);
  if a.updated_at is distinct from (p_payload->>'version')::timestamptz then
    raise exception using errcode='BK010',message='stale_event';
  end if;
  select * into j from booking.reception_journeys where appointment_id=a.id;
  prior := booking.journey_state(a,j);
  if op='arrive' and prior='confirmado' and (a.starts_at at time zone 'America/Sao_Paulo')::date=today then
    insert into booking.reception_journeys(appointment_id,professional_id,arrived_at)
      values(a.id,a.professional_id,now_at) returning * into j;
  elsif op='start' and prior='recepcao' then
    if exists(select 1 from booking.reception_journeys r where r.professional_id=a.professional_id and r.started_at is not null and r.finished_at is null) then
      raise exception using errcode='BK020',message='professional_in_progress';
    end if;
    update booking.reception_journeys r set started_at=now_at where r.appointment_id=a.id returning * into j;
  elsif op='finish' and prior='atendimento' then
    update booking.reception_journeys r set finished_at=now_at where r.appointment_id=a.id returning * into j;
  elsif op='depart' and prior='concluido' and j.left_at is null then
    update booking.reception_journeys r set left_at=now_at where r.appointment_id=a.id returning * into j;
  elsif op='depart-early' and prior='recepcao' and reason in ('desistencia','reagendamento-necessario','motivo-administrativo') then
    update booking.reception_journeys r set left_at=now_at,departure_reason=reason where r.appointment_id=a.id returning * into j;
  elsif op='no-show' and prior='confirmado' and now_at>=greatest(a.starts_at+interval '15 minutes',upper(a.occupied)) then
    update booking.appointments set status='nao-compareceu' where id=a.id returning * into a;
  else raise exception using errcode='BK008',message='invalid_journey_transition';
  end if;
  -- A version change also invalidates a stale move or cancellation proposed before check-in.
  if op<>'no-show' then
    update booking.appointments set updated_at=now_at where id=a.id returning * into a;
  end if;
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(auth.uid(),'reception.journey',a.lineage_id,gen_random_uuid(),'permitido',
    jsonb_build_object('categoria','recepcao','operacao',op,'atendimento',a.lineage_id,'profissional',a.professional_id,
      'estadoAnterior',prior,'estado',booking.journey_state(a,j),'horario',now_at,'motivo',j.departure_reason));
  return jsonb_build_object('id',a.lineage_id,'operation',op,'status',booking.journey_state(a,j),'professionalId',a.professional_id);
end;
$$;

create function booking.waiting_state(w booking.waiting_list, p_today date)
returns text language sql immutable set search_path = '' as $$
  select case when w.status='aguardando' and w.date_through<p_today then 'expirado' else w.status end;
$$;

create function booking.waiting_fits(w booking.waiting_list, p_day date, p_starts timestamptz, p_ends timestamptz, p_professional uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_day between w.date_from and w.date_through and extract(dow from p_day)::integer=any(w.weekdays)
    and (p_starts at time zone 'America/Sao_Paulo')::time >= w.time_from
    and (p_ends at time zone 'America/Sao_Paulo')::date=p_day
    and (p_ends at time zone 'America/Sao_Paulo')::time <= w.time_through
    and (w.flexible or w.professional_id=p_professional);
$$;

create function booking.change_waiting(p_payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  op text := p_payload->>'op';
  w booking.waiting_list;
  old_state text;
  old_preferences jsonb;
  clinic booking.clinic_settings := booking.test_clinic();
  svc booking.services;
  current_contact uuid;
  patient_count int;
  patient_name text := trim(p_payload->>'name');
  patient_phone text := p_payload->>'phone';
  prefer uuid := (p_payload->>'professionalId')::uuid;
  start_day date := (p_payload->>'from')::date;
  last_day date := (p_payload->>'through')::date;
  day date := (p_payload->>'date')::date;
  lower_time time := (p_payload->>'timeFrom')::time;
  upper_time time := (p_payload->>'timeThrough')::time;
  is_flexible boolean := (p_payload->>'flexible')::boolean;
  rank int := (p_payload->>'priority')::int;
  days integer[];
  begins timestamptz;
  slot record;
  appointment uuid;
  today date := (clock_timestamp() at time zone clinic.timezone)::date;
begin
  perform booking.agenda_scope('waiting.read');
  if op<>'wait-create' then
    select * into w from booking.waiting_list where id=(p_payload->>'id')::uuid for update;
    if not found then raise exception using errcode='BK009',message='waiting_unavailable'; end if;
    if w.updated_at is distinct from (p_payload->>'version')::timestamptz then
      raise exception using errcode='BK010',message='stale_waiting';
    end if;
    if w.status<>'aguardando' then raise exception using errcode='BK008',message='waiting_closed'; end if;
    old_state:=booking.waiting_state(w,today);
    old_preferences:=jsonb_build_object('service',w.service_id,'professional',w.professional_id,'flexible',w.flexible,
      'from',w.date_from,'through',w.date_through,'weekdays',w.weekdays,'timeFrom',w.time_from,'timeThrough',w.time_through,'priority',w.priority);
  end if;
  if op in ('wait-create','wait-update') then
    select * into svc from booking.services where id=(p_payload->>'serviceId')::uuid and active;
    if not found then raise exception using errcode='BK002',message='service_unavailable'; end if;
    if not exists(select 1 from booking.professional_services ps join booking.professionals p on p.id=ps.professional_id and p.active
      where ps.service_id=svc.id and (prefer is null or p.id=prefer)) then
      raise exception using errcode='BK002',message='incompatible_service';
    end if;
    select array_agg(distinct value::integer order by value::integer) into days
      from jsonb_array_elements_text(p_payload->'weekdays');
    if start_day is null or last_day is null or start_day not between today and today+clinic.maximum_days
      or last_day not between start_day and today+clinic.maximum_days or rank is null or rank not between 0 and 2
      or coalesce(cardinality(days),0) not between 1 and 7 or not days <@ array[0,1,2,3,4,5,6]
      or coalesce(p_payload->>'timeFrom','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or coalesce(p_payload->>'timeThrough','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or lower_time>=upper_time or is_flexible is null or (not is_flexible and prefer is null) then
      raise exception using errcode='BK005',message='invalid_waiting_preferences';
    end if;
    if op='wait-create' then
      if coalesce(length(patient_name),0) not between 5 and 100 or strpos(patient_name,' ')=0
        or coalesce(patient_phone,'') !~ '^\+55[1-9][0-9]{9,10}$' then
        raise exception using errcode='BK006',message='invalid_contact';
      end if;
      select count(*),min(id::text)::uuid into patient_count,current_contact from booking.patients
        where anonymized_at is null and phone=patient_phone and lower(full_name)=lower(patient_name);
      if patient_count>1 then raise exception using errcode='BK021',message='ambiguous_contact'; end if;
      if current_contact is null then
        insert into booking.patients(full_name,phone) values(patient_name,patient_phone) returning id into current_contact;
      end if;
      insert into booking.waiting_list(patient_id,service_id,professional_id,flexible,date_from,date_through,weekdays,time_from,time_through,priority,created_by)
      values(current_contact,svc.id,prefer,is_flexible,start_day,last_day,days,lower_time,upper_time,rank,auth.uid()) returning * into w;
    else
      update booking.waiting_list set service_id=svc.id,professional_id=prefer,flexible=is_flexible,
        date_from=start_day,date_through=last_day,weekdays=days,time_from=lower_time,time_through=upper_time,
        priority=rank,updated_at=clock_timestamp()
      where booking.waiting_list.id=w.id returning booking.waiting_list.* into w;
    end if;
  elsif op in ('wait-close','wait-cancel') then
    if coalesce(p_payload->>'reason','') not in ('desistencia','solicitacao-resolvida','ajuste-administrativo') then
      raise exception using errcode='BK005',message='invalid_waiting_reason';
    end if;
    update booking.waiting_list set status=case when op='wait-close' then 'encerrado' else 'cancelado' end,
      close_reason=p_payload->>'reason',updated_at=clock_timestamp() where id=w.id returning * into w;
  elsif op='wait-match' then
    perform booking.agenda_scope('agenda.create',prefer);
    if old_state<>'aguardando' or day is null or day not between today and today+clinic.maximum_days or prefer is null
      or coalesce(p_payload->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception using errcode='BK008',message='invalid_match';
    end if;
    if not exists(select 1 from booking.patients where id=w.patient_id and anonymized_at is null) then
      raise exception using errcode='BK006',message='contact_unavailable';
    end if;
    select * into svc from booking.services where id=w.service_id and active;
    if not found then raise exception using errcode='BK002',message='service_unavailable'; end if;
    begins:=(day+(p_payload->>'time')::time) at time zone clinic.timezone;
    select * into slot from booking.agenda_slot(svc,clinic,day,begins,prefer)
      as s(day date,starts_at timestamptz,ends_at timestamptz,occupied tstzrange,professional_id uuid);
    if not booking.waiting_fits(w,day,slot.starts_at,slot.ends_at,prefer) then
      raise exception using errcode='BK008',message='preferences_changed';
    end if;
    insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
      values(w.patient_id,prefer,w.service_id,slot.starts_at,slot.ends_at,slot.occupied,booking.test_protocol(),'admin-teste',clinic.privacy_notice_version)
      returning id into appointment;
    update booking.appointments set status='confirmado' where id=appointment;
    update booking.waiting_list set status='encaixado', appointment_id=appointment,matched_at=clock_timestamp(),updated_at=clock_timestamp()
      where id=w.id returning * into w;
  else raise exception using errcode='BK005',message='invalid_waiting_operation';
  end if;

  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(auth.uid(),'waiting.change',w.id,gen_random_uuid(),'permitido',
    jsonb_build_object('categoria','espera','operacao',op,'atendimento',w.id,'consulta',appointment,
      'estadoAnterior',old_state,'estado',w.status,'motivo',w.close_reason,'preferenciasAnteriores',old_preferences,
      'preferencias',jsonb_build_object('service',w.service_id,'professional',w.professional_id,'flexible',w.flexible,
      'from',w.date_from,'through',w.date_through,'weekdays',w.weekdays,'timeFrom',w.time_from,'timeThrough',w.time_through,'priority',w.priority)));
  return jsonb_build_object('id',w.id,'operation',op,'status',w.status,'appointmentId',appointment,'professionalId',case when op='wait-match' then prefer end);
exception when unique_violation then
  raise exception using errcode='BK022',message='duplicate_waiting_intent';
end;
$$;

create or replace function booking_api.admin_agenda_command(p_key uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  op text := p_payload->>'op';
  permission text := booking.agenda_operation_permission(op);
  actor uuid := auth.uid();
  repeat_command booking.admin_agenda_commands;
  digest bytea := sha256(convert_to(p_payload::text,'UTF8'));
  result jsonb;
begin
  if p_key is null or permission is null or length(p_payload::text)>4096 then
    raise exception using errcode='BK005',message='invalid_command';
  end if;
  perform booking.agenda_scope(permission);
  perform pg_advisory_xact_lock(1212,1);
  if exists(select 1 from booking.admin_closed_attempts a where a.actor_id=actor and a.key=p_key) then
    raise exception using errcode='BK018',message='closed_attempt';
  end if;
  if op in ('create','confirm','cancel','move','block','unblock') then
    return booking.agenda_command_v134(p_key,p_payload);
  end if;
  perform 1 from booking.admin_users u where u.user_id=actor for share;
  perform booking.agenda_scope(permission);
  perform booking.agenda_scope(case when starts_with(op,'wait-') then 'waiting.read' else 'reception.read' end);
  select * into repeat_command from booking.admin_agenda_commands c where c.actor_id=actor and c.key=p_key;
  if found and repeat_command.expires_at>clock_timestamp() then
    perform booking.agenda_scope(permission,repeat_command.professional_id);
    if repeat_command.payload_digest is distinct from digest then raise exception using errcode='BK004',message='idempotency_conflict'; end if;
    return repeat_command.result;
  end if;
  delete from booking.admin_agenda_commands c where c.actor_id=actor and c.expires_at<=clock_timestamp();
  result:=case when starts_with(op,'wait-') then booking.change_waiting(p_payload) else booking.change_journey(p_payload) end;
  insert into booking.admin_agenda_commands(actor_id,key,payload_digest,professional_id,result,expires_at)
    values(actor,p_key,digest,(result->>'professionalId')::uuid,result,clock_timestamp()+make_interval(hours=>(booking.test_clinic()).idempotency_hours));
  return result;
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception using errcode='BK005',message='invalid_command_fields';
end;
$$;

alter function booking_api.admin_agenda_read(date,date,uuid,text,text) set schema booking;
alter function booking.admin_agenda_read(date,date,uuid,text,text) rename to agenda_read_v1341;
revoke all on function booking.agenda_read_v1341(date,date,uuid,text,text) from public, anon, authenticated, service_role;

create function booking_api.admin_agenda_read(p_from date, p_through date, p_professional uuid default null,
  p_search text default '', p_status text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb := booking.agenda_read_v1341(p_from,p_through,p_professional,p_search,
    case when p_status in ('confirmado','concluido','recepcao','atendimento','saiu-sem-atendimento') then '' else p_status end);
  may_read boolean := coalesce((booking_api.admin_context()->'permissoes') ? 'reception.read',false);
  selected_date date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  scoped uuid := coalesce((booking_api.admin_context()->>'profissionalId')::uuid,p_professional);
begin
  base:=jsonb_set(base,'{events}',coalesce((
    select jsonb_agg(item order by item->>'startsAt',item->>'id') from (
      select e || case when j.appointment_id is null then '{}'::jsonb else
        jsonb_build_object('status',booking.journey_state(a,j))
        || case when may_read then jsonb_build_object('journey',booking.journey_times(j)) else '{}'::jsonb end end item
      from jsonb_array_elements(base->'events') e
      left join booking.appointments a on a.lineage_id=(e->>'id')::uuid and a.status<>'remarcado' and e->>'kind'='appointment'
      left join booking.reception_journeys j on j.appointment_id=a.id
    ) entries where coalesce(p_status,'')='' or item->>'status'=p_status
  ),'[]'::jsonb));
  if may_read then
    base:=jsonb_set(base,'{metrics}',base->'metrics' || (
      select jsonb_build_object('reception',count(*) filter(where j.started_at is null and j.left_at is null),
        'inProgress',count(*) filter(where j.started_at is not null and j.finished_at is null))
      from booking.reception_journeys j join booking.appointments a on a.id=j.appointment_id
      where (scoped is null or j.professional_id=scoped)
        and a.starts_at >= (selected_date::timestamp at time zone 'America/Sao_Paulo')
        and a.starts_at < ((selected_date+1)::timestamp at time zone 'America/Sao_Paulo')
    ));
  end if;
  return base;
end;
$$;

create function booking_api.admin_operational_read(p_module text, p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  permission text := case p_module when 'reception' then 'reception.read' when 'requests' then 'requests.read'
    when 'waiting' then 'waiting.read' when 'suggestions' then 'waiting.suggest' end;
  resource uuid := (p_filters->>'professional')::uuid;
  selected_service uuid := (p_filters->>'service')::uuid;
  selected_entry uuid := (p_filters->>'entry')::uuid;
  staff uuid;
  profile jsonb;
  zone constant text := 'America/Sao_Paulo';
  current_time_at timestamptz := statement_timestamp();
  today date := (current_time_at at time zone zone)::date;
  first_day date := coalesce((p_filters->>'from')::date,today);
  last_day date := coalesce((p_filters->>'through')::date,first_day);
  scheduled date := (p_filters->>'scheduled')::date;
  term text := coalesce(trim(p_filters->>'search'),'');
  protocol text := coalesce(upper(trim(p_filters->>'protocol')),'');
  desired text := coalesce(p_filters->>'state','');
  origin_filter text := coalesce(p_filters->>'origin','');
  page int := coalesce((p_filters->>'page')::int,0);
  clinic booking.clinic_settings;
  metadata jsonb;
  records jsonb;
  metrics jsonb;
  has_more boolean := false;
begin
  if permission is null or p_filters is null or jsonb_typeof(p_filters)<>'object' or length(p_filters::text)>2048
    or not isfinite(first_day) or not isfinite(last_day)
    or first_day<date '2000-01-01' or last_day>date '2100-12-31'
    or last_day-first_day not between 0 and 92 or page not between 0 and 199
    or length(term)>80 or length(desired)>26 or origin_filter not in ('','web-teste')
    or (protocol<>'' and protocol !~ '^TST-[0-9A-F]{32}$')
    or (scheduled is not null and scheduled not between date '2000-01-01' and date '2100-12-31') then
    raise exception using errcode='BK005',message='invalid_operational_filter';
  end if;
  profile:=booking.agenda_scope(permission,resource);
  staff:=coalesce((profile->>'profissionalId')::uuid,resource);
  if p_module='suggestions' then perform booking.agenda_scope('waiting.read',resource); end if;

  select jsonb_build_object(
    'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name) order by p.display_name,p.id)
      from booking.professionals p where p.active and ((profile->>'profissionalId') is null or p.id=(profile->>'profissionalId')::uuid)),'[]'),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.display_name,'duration',s.duration_minutes,
      'professionals',coalesce((select jsonb_agg(ps.professional_id order by ps.professional_id) from booking.professional_services ps
        join booking.professionals p on p.id=ps.professional_id and p.active where ps.service_id=s.id
        and ((profile->>'profissionalId') is null or p.id=(profile->>'profissionalId')::uuid)),'[]')) order by s.display_name,s.id)
      from booking.services s where s.active),'[]')) into metadata;

  if p_module in ('reception','requests') then
    with scoped as materialized (
      select a.lineage_id id, a.updated_at version, a.professional_id "professionalId",p.display_name professional,
        a.service_id "serviceId",a.starts_at "startsAt",a.ends_at "endsAt", lower(a.occupied) "reservedStart",upper(a.occupied) "reservedEnd",
        coalesce(c.full_name,'Contato anonimizado') title, s.display_name service,
        booking.journey_state(a,j) status, a.status::text "bookingStatus", root.source,
        case when p_module='requests' then root.protocol end protocol,'appointment' kind,root.created_at "receivedAt",
        a.rescheduled_from is not null rescheduled,
        booking.journey_times(j) journey,j.arrived_at,j.started_at,j.finished_at,j.left_at,
        case when p_module='requests' then (select min(h.created_at) from booking.audit_logs h
          where h.agenda_details->>'atendimento'=a.lineage_id::text and h.agenda_details->>'operacao'='confirm') end "confirmedAt"
      from booking.appointments a join booking.appointments root on root.id=a.lineage_id
      join booking.patients c on c.id=a.patient_id join booking.services s on s.id=a.service_id
      join booking.professionals p on p.id=a.professional_id
      left join booking.reception_journeys j on j.appointment_id=a.id
      where a.status<>'remarcado' and (staff is null or a.professional_id=staff)
        and (p_module='reception' and a.starts_at >= (first_day::timestamp at time zone zone)
            and a.starts_at < ((first_day+1)::timestamp at time zone zone)
          or p_module='requests' and root.source='web-teste' and
            (protocol<>'' and root.protocol=protocol or protocol='' and
              root.created_at >= (first_day::timestamp at time zone zone)
              and root.created_at < ((last_day+1)::timestamp at time zone zone)))
        and (selected_service is null or a.service_id=selected_service)
        and (scheduled is null or a.starts_at >= (scheduled::timestamp at time zone zone)
          and a.starts_at < ((scheduled+1)::timestamp at time zone zone))
        and (term='' or strpos(lower(coalesce(c.full_name,'')),lower(term))>0)
    ), listed as (
      select * from scoped
      where desired='' or (p_module='reception' and status=desired) or (p_module='requests' and "bookingStatus"=desired)
      order by case when p_module='reception' then "startsAt" end,
        case when p_module='requests' then ("bookingStatus"='solicitado') end desc,
        "receivedAt" desc,id offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)-'arrived_at'-'started_at'-'finished_at'-'left_at') from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      (select jsonb_build_object('confirmed',count(*) filter(where status='confirmado'),
        'waiting',count(*) filter(where status='recepcao'),'inProgress',count(*) filter(where status='atendimento'),
        'completed',count(*) filter(where status='concluido'),'absent',count(*) filter(where status='nao-compareceu'),
        'departed',count(*) filter(where left_at is not null),'pending',count(*) filter(where "bookingStatus"='solicitado'),
        'requestsConfirmed',count(*) filter(where "bookingStatus" in ('confirmado','concluido','nao-compareceu')),
        'cancelled',count(*) filter(where "bookingStatus"='cancelado'),'rescheduled',count(*) filter(where rescheduled),
        'near',count(*) filter(where "bookingStatus"='solicitado' and "startsAt" between current_time_at and current_time_at+interval '24 hours'),
        'overdue',count(*) filter(where "bookingStatus"='solicitado' and "startsAt"<current_time_at),
        'arrivalLate',count(*) filter(where arrived_at>"startsAt"),
        'startLate',count(*) filter(where started_at>"startsAt"),
        'late',count(*) filter(where (status in ('recepcao','confirmado') and current_time_at>"startsAt")
          or arrived_at>"startsAt" or started_at>"startsAt"),
        'waitAlert',count(*) filter(where status='recepcao' and current_time_at>=arrived_at+interval '15 minutes'),
        'runningOver',count(*) filter(where status='atendimento' and current_time_at>"endsAt"),
        'averageWait',round(avg(extract(epoch from (started_at-arrived_at))/60)),
        'maxWait',round(max(extract(epoch from (current_time_at-arrived_at))/60) filter(where status='recepcao')),
        'averageDuration',round(avg(extract(epoch from (finished_at-started_at))/60)),
        'averageConfirmation',round(avg(extract(epoch from ("confirmedAt"-"receivedAt"))/60))
      ) from scoped)
      into records,has_more,metrics;
    return metadata || jsonb_build_object('today',today,'now',current_time_at,'rows',records,'metrics',metrics,'more',has_more);
  end if;

  if p_module='waiting' then
    with scoped as materialized (
      select w.id,w.updated_at version,coalesce(c.full_name,'Contato anonimizado') title,w.service_id "serviceId",
        s.display_name service,w.professional_id "professionalId",p.display_name professional,w.flexible,
        w.date_from "from",w.date_through "through",w.weekdays,to_char(w.time_from,'HH24:MI') "timeFrom",
        to_char(w.time_through,'HH24:MI') "timeThrough",w.priority,booking.waiting_state(w,today) status,
        w.created_at "createdAt",w.matched_at "matchedAt",w.close_reason reason,w.appointment_id "appointmentId",
        (select a.starts_at from booking.appointments a where a.lineage_id=w.appointment_id and a.status<>'remarcado') "appointmentStart"
      from booking.waiting_list w join booking.patients c on c.id=w.patient_id join booking.services s on s.id=w.service_id
      left join booking.professionals p on p.id=w.professional_id
      where (staff is null or w.professional_id=staff or w.flexible)
        and (selected_service is null or w.service_id=selected_service) and (term='' or strpos(lower(coalesce(c.full_name,'')),lower(term))>0)
        and (selected_entry is null or w.id=selected_entry)
    ), listed as (
      select * from scoped where desired='' or status=desired
      order by "createdAt" desc,id desc offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)) from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      (select jsonb_build_object('active',count(*) filter(where status='aguardando'),
        'matched',count(*) filter(where status='encaixado'),'cancelled',count(*) filter(where status='cancelado'),
        'closed',count(*) filter(where status='encerrado'),'expired',count(*) filter(where status='expirado'),
        'total',count(*)) from scoped) into records,has_more,metrics;
  else
    clinic:=booking.test_clinic();
    if last_day-first_day>13 then raise exception using errcode='BK005',message='invalid_suggestion_range'; end if;
    with candidates as materialized (
      select w from booking.waiting_list w join booking.patients c on c.id=w.patient_id and c.anonymized_at is null
      where w.status='aguardando' and w.date_from<=last_day and w.date_through>=greatest(first_day,today)
        and (selected_entry is null or w.id=selected_entry)
        and (selected_service is null or w.service_id=selected_service)
        and (staff is null or w.flexible or w.professional_id=staff)
    ), services as (
      select distinct (w).service_id id from candidates
    ), slots as materialized (
      select s.id,s.display_name,s.duration_minutes,s.before_minutes,s.after_minutes,a.*
      from services v join booking.services s on s.id=v.id and s.active cross join lateral
        booking.available_slots(s,clinic,first_day,last_day,current_time_at,staff) a
    ), matched as (
      select (w).id,(w).updated_at version,c.full_name title,s.id "serviceId",s.display_name service,
        s.professional_id "professionalId",p.display_name professional,s.day date,s.starts_at "startsAt",s.ends_at "endsAt",
        to_char(s.starts_at at time zone zone,'HH24:MI') time,
        s.duration_minutes duration,s.before_minutes before,s.after_minutes after,(w).created_at "createdAt",
        coalesce((w).professional_id=s.professional_id,false) preferred,(w).flexible,
        (w).priority
      from candidates join slots s on s.id=(w).service_id and booking.waiting_fits(w,s.day,s.starts_at,s.ends_at,s.professional_id)
      join booking.patients c on c.id=(w).patient_id join booking.professionals p on p.id=s.professional_id
    ), listed as (
      select * from matched order by preferred desc,priority desc,"createdAt",id,"startsAt","professionalId" offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)) from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      jsonb_build_object('suggestions',(select count(*) from matched)) into records,has_more,metrics;
  end if;
  return metadata || jsonb_build_object('today',today,'now',current_time_at,'rows',records,'metrics',metrics,'more',has_more);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception using errcode='BK005',message='invalid_operational_filter';
end;
$$;

create function booking_api.admin_operational_history(p_kind text, p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  staff uuid;
begin
  if p_kind='reception' then
    select professional_id into staff from booking.appointments where lineage_id=p_id and status<>'remarcado';
    if not found then raise exception using errcode='BK009',message='event_unavailable'; end if;
    perform booking.agenda_scope('reception.read',staff);
  elsif p_kind='waiting' then
    perform booking.agenda_scope('waiting.read');
  else raise exception using errcode='BK005',message='invalid_history'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.date desc,r.key desc) from (
    select left(replace(id::text,'-',''),12) key,created_at date,
      agenda_details->>'operacao' operation, agenda_details->>'estadoAnterior' previous,
      agenda_details->>'estado' status, agenda_details->>'motivo' reason
    from booking.audit_logs where agenda_details->>'atendimento'=p_id::text
      and agenda_details->>'categoria'=case when p_kind='waiting' then 'espera' else 'recepcao' end
    order by created_at desc,id desc limit 30
  ) r),'[]'::jsonb);
end;
$$;

create or replace function booking_api.admin_agenda_recover(p_key uuid, p_operation text, p_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  permission text := booking.agenda_operation_permission(p_operation);
  actor uuid := auth.uid();
  record booking.admin_agenda_commands;
  retention interval;
begin
  if p_key is null or permission is null or p_started_at is null or not isfinite(p_started_at) then
    raise exception using errcode='BK005', message='invalid_recovery';
  end if;
  perform booking.agenda_scope(permission);
  perform pg_advisory_xact_lock(1212,1);
  perform 1 from booking.admin_users u where u.user_id=actor for share;
  perform booking.agenda_scope(permission);
  if starts_with(permission,'reception.') then perform booking.agenda_scope('reception.read'); end if;
  if starts_with(permission,'waiting.') then perform booking.agenda_scope('waiting.read'); end if;
  retention := make_interval(hours => (booking.test_clinic()).idempotency_hours);
  select * into record from booking.admin_agenda_commands a where a.actor_id=actor and a.key=p_key;
  if found and record.expires_at > clock_timestamp() then
    if record.result->>'operation' is distinct from p_operation then
      raise exception using errcode='BK004', message='idempotency_conflict';
    end if;
    perform booking.agenda_scope(permission,record.professional_id);
    return jsonb_build_object('state','committed','result',record.result);
  end if;
  if p_started_at < clock_timestamp() - retention + interval '5 minutes'
    or p_started_at > clock_timestamp() + interval '5 minutes' then
    return jsonb_build_object('state','unknown');
  end if;
  delete from booking.admin_closed_attempts a where a.actor_id=actor and a.expires_at <= clock_timestamp();
  insert into booking.admin_closed_attempts(actor_id,key,expires_at)
  values(actor,p_key,clock_timestamp()+retention+interval '1 day') on conflict do nothing;
  return jsonb_build_object('state','closed');
end;
$$;

create or replace function booking_api.admin_audit_history(p_kind text default 'agenda', p_operation text default '',
  p_reference text default '', p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  context jsonb := booking_api.admin_context();
begin
  if not coalesce((context->'permissoes') ? 'admin.audit',false) then
    raise exception using errcode='42501', message='admin_access_denied';
  end if;
  if p_kind is null or p_kind not in ('agenda','acesso','recepcao','espera') or p_page is null or p_page not between 0 and 199
    or length(coalesce(p_reference,''))>12 or (p_reference<>'' and p_reference !~ '^[0-9a-f]{8,12}$')
    or (p_operation<>'' and booking.agenda_operation_permission(p_operation) is null) then
    raise exception using errcode='BK005',message='invalid_audit_filter';
  end if;
  return (
    with matches as (
      select a.id, a.created_at, a.action, a.outcome,
        left(replace(a.actor_id::text,'-',''),8) as author,
        a.agenda_details->>'operacao' as operation, a.agenda_details->>'via' as interaction,
        left(replace(a.agenda_details->>'atendimento','-',''),12) as reference
      from booking.audit_logs a
      where (p_kind='acesso' and a.action='admin.access' or
        p_kind<>'acesso' and a.agenda_details is not null and coalesce(a.agenda_details->>'categoria','agenda')=p_kind)
        and (coalesce(p_operation,'')='' or a.agenda_details->>'operacao'=p_operation)
        and (coalesce(p_reference,'')='' or starts_with(replace(a.agenda_details->>'atendimento','-',''),p_reference)
          or starts_with(replace(a.agenda_details->>'consulta','-',''),p_reference))
      order by a.created_at desc, a.id desc
      offset p_page*30 limit 31
    ), page as (
      select * from matches order by created_at desc,id desc limit 30
    )
    select jsonb_build_object('more',(select count(*) from matches)>30,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('key',left(replace(p.id::text,'-',''),12),
        'date',p.created_at,'action',p.action,'operation',p.operation,'author',p.author,
        'via',p.interaction,'reference',p.reference,'outcome',coalesce(p.outcome,'registrado'))
          order by p.created_at desc,p.id desc) from page p),'[]'::jsonb))
  );
end;
$$;


revoke all on function booking_api.admin_context(), booking_api.admin_agenda_read(date,date,uuid,text,text),
  booking_api.admin_operational_read(text,jsonb), booking_api.admin_operational_history(text,uuid)
  from public, anon, authenticated, service_role;
grant execute on function booking_api.admin_context(), booking_api.admin_agenda_read(date,date,uuid,text,text),
  booking_api.admin_operational_read(text,jsonb), booking_api.admin_operational_history(text,uuid) to authenticated;
revoke all on function booking.guard_journey_schedule(), booking.journey_state(booking.appointments,booking.reception_journeys),
  booking.journey_times(booking.reception_journeys), booking.change_journey(jsonb), booking.waiting_state(booking.waiting_list,date),
  booking.waiting_fits(booking.waiting_list,date,timestamptz,timestamptz,uuid), booking.change_waiting(jsonb)
  from public, anon, authenticated, service_role;
