-- V13.4 keeps operational grants explicit. Existing read-only grants stay read-only.
alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read', 'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.unblock', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize',
  'admin.access', 'admin.settings', 'admin.audit', 'admin.finance',
  'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence'
]);

create or replace function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  claims jsonb := auth.jwt();
  session_id text := claims ->> 'session_id';
  member booking.admin_users;
  profile text;
  allowed text[];
begin
  if actor is null or (claims ->> 'aal') is null or session_id is null
    or session_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not exists (select 1 from booking.clinic_settings c where c.test_environment) then
    return null;
  end if;
  if not exists (
    select 1 from auth.sessions s where s.id = session_id::uuid and s.user_id = actor
      and (s.not_after is null or s.not_after > statement_timestamp())
  ) then
    return null;
  end if;
  select * into member from booking.admin_users u
    where u.user_id = actor and u.active and 'admin.access' = any(u.permissions);
  if not found then return null; end if;

  case member.role
    when 'proprietario' then
      profile := 'administrador';
      allowed := array['admin.settings', 'admin.audit', 'admin.finance', 'agenda.read',
        'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.unblock', 'agenda.reschedule', 'agenda.blocks',
        'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence'];
    when 'recepcao' then
      profile := 'recepcao';
      allowed := array['admin.settings', 'agenda.read', 'admin.plan.operations', 'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.unblock', 'agenda.reschedule', 'agenda.blocks'];
    when 'profissional' then
      if not exists (select 1 from booking.professionals p where p.id = member.professional_id and p.active) then
        return null;
      end if;
      profile := 'dentista';
      allowed := array['admin.settings', 'agenda.read', 'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.unblock', 'agenda.blocks', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support'];
    when 'operador' then
      if not ('admin.finance' = any(member.permissions)) then return null; end if;
      profile := 'financeiro';
      allowed := array['admin.settings', 'admin.finance', 'admin.plan.intelligence'];
  end case;

  if claims ->> 'aal' = 'aal1' then return jsonb_build_object('estado', 'mfa'); end if;
  if claims ->> 'aal' <> 'aal2' then return null; end if;
  return jsonb_build_object(
    'estado', 'autorizado', 'perfil', profile,
    'profissionalId', case when profile = 'dentista' then member.professional_id end,
    'permissoes', coalesce((
      select jsonb_agg(permission order by permission) from unnest(allowed) as permission
      where permission = any(member.permissions)
    ), '[]'::jsonb)
  );
end;
$$;

-- A stable logical key preserves existing immutable V12 versions and public receipts.
alter table booking.appointments add column lineage_id uuid;
with recursive series as (
  select id, id as root from booking.appointments where rescheduled_from is null
  union all
  select a.id, s.root from booking.appointments a join series s on a.rescheduled_from = s.id
)
update booking.appointments as a set lineage_id = s.root from series s where a.id = s.id;
alter table booking.appointments alter column lineage_id set not null;
alter table booking.appointments add constraint appointment_lineage_fk
  foreign key (lineage_id) references booking.appointments(id) on delete restrict;
create unique index appointment_lineage_current on booking.appointments(lineage_id) where status <> 'remarcado';

create function booking.set_appointment_lineage() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.lineage_id is distinct from old.lineage_id then
      raise exception using errcode = 'BK008', message = 'immutable_lineage';
    end if;
  elsif new.rescheduled_from is null then
    new.lineage_id := new.id;
  else
    select a.lineage_id into strict new.lineage_id from booking.appointments a where a.id = new.rescheduled_from;
  end if;
  return new;
end;
$$;
create trigger set_appointment_lineage before insert or update of lineage_id on booking.appointments
for each row execute function booking.set_appointment_lineage();

alter table booking.appointments drop constraint appointments_source_check;
alter table booking.appointments add constraint appointments_source_check
  check (source in ('web-teste','remarcacao-teste','seed-teste','admin-teste'));
alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in
  ('admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize'));
alter table booking.audit_logs add column agenda_details jsonb;

create table booking.admin_agenda_commands (
  actor_id uuid not null,
  key uuid not null,
  payload_digest bytea not null check (octet_length(payload_digest) = 32),
  professional_id uuid not null references booking.professionals(id),
  result jsonb not null,
  expires_at timestamptz not null,
  primary key (actor_id,key)
);
alter table booking.admin_agenda_commands enable row level security;
revoke all on booking.admin_agenda_commands from public, anon, authenticated, service_role;

create function booking.agenda_scope(p_permission text, p_professional uuid default null)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  profile jsonb := booking_api.admin_context();
  scoped uuid := (profile->>'profissionalId')::uuid;
begin
  if (profile->>'estado') is distinct from 'autorizado'
    or not coalesce(profile->'permissoes' ? 'agenda.read',false)
    or not coalesce(profile->'permissoes' ? p_permission,false)
    or (scoped is not null and p_professional is not null and scoped <> p_professional) then
    raise exception using errcode = '42501', message = 'agenda_denied';
  end if;
  return profile;
end;
$$;

create function booking_api.admin_agenda_read(p_from date, p_through date, p_professional uuid default null,
  p_search text default '', p_status text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  profile jsonb := booking.agenda_scope('agenda.read',p_professional);
  scoped uuid := coalesce((profile->>'profissionalId')::uuid,p_professional);
  zone constant text := 'America/Sao_Paulo';
  local_now timestamp := statement_timestamp() at time zone zone;
  range_start timestamptz;
  range_end timestamptz;
  items jsonb;
begin
  if p_from is null or p_through is null or not isfinite(p_from) or not isfinite(p_through)
    or p_through-p_from not between 0 and 41 or p_from < date '2000-01-01' or p_through > date '2100-12-31'
    or length(coalesce(p_search,'')) > 80 or length(coalesce(p_status,'')) > 24 then
    raise exception using errcode = 'BK005', message = 'invalid_period';
  end if;
  range_start := p_from::timestamp at time zone zone;
  range_end := (p_through+1)::timestamp at time zone zone;

  select coalesce(jsonb_agg(to_jsonb(e) order by e."startsAt", e.id), '[]') into items from (
    select a.lineage_id id, a.updated_at version, a.professional_id "professionalId", a.service_id "serviceId",
      a.starts_at "startsAt", a.ends_at "endsAt", lower(a.occupied) "reservedStart", upper(a.occupied) "reservedEnd",
      coalesce(c.full_name,'Contato anonimizado') title, s.display_name service,
      a.status::text status, root.source, root.protocol, 'appointment' kind
    from booking.appointments a
    join booking.appointments root on root.id = a.lineage_id
    join booking.patients c on c.id = a.patient_id
    join booking.services s on s.id = a.service_id
    where a.status <> 'remarcado' and a.starts_at >= range_start and a.starts_at < range_end
      and (scoped is null or a.professional_id = scoped)
      and (coalesce(p_status,'') = '' or a.status::text = p_status)
      and (coalesce(p_search,'') = '' or strpos(lower(concat_ws(' ',c.full_name,s.display_name,root.protocol)),lower(p_search)) > 0)
    union all
    select b.id, b.updated_at, b.professional_id, null::uuid, b.starts_at, b.ends_at, b.starts_at,b.ends_at,
      'Bloqueio', b.kind, 'bloqueado', 'admin-teste', null, 'block'
    from booking.schedule_blocks b
    where b.active and b.occupied && tstzrange(range_start,range_end,'[)')
      and (scoped is null or b.professional_id is null or b.professional_id = scoped)
      and coalesce(p_status,'') in ('','bloqueado')
      and (coalesce(p_search,'') = '' or strpos(lower('Bloqueio ' || b.kind),lower(p_search)) > 0)
    limit 1201
  ) e;
  if jsonb_array_length(items) > 1200 then
    raise exception using errcode = 'BK014', message = 'range_too_large';
  end if;

  return jsonb_build_object('source','persistido','today',local_now::date,
    'now',extract(hour from local_now)::int*60+extract(minute from local_now)::int,
    'events',items,
    'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name) order by p.display_name,p.id)
      from booking.professionals p where p.active and ((profile->>'profissionalId') is null or p.id = (profile->>'profissionalId')::uuid)),'[]'),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.display_name,'duration',s.duration_minutes,
      'before',s.before_minutes,'after',s.after_minutes,'professionals', compatible.ids) order by s.display_name,s.id)
      from booking.services s cross join lateral (
        select jsonb_agg(ps.professional_id order by ps.professional_id) ids from booking.professional_services ps
        join booking.professionals p on p.id=ps.professional_id and p.active
        where ps.service_id=s.id and ((profile->>'profissionalId') is null or p.id=(profile->>'profissionalId')::uuid)
      ) compatible where s.active and compatible.ids is not null),'[]'),
    'windows',coalesce((select jsonb_agg(jsonb_build_object('date',d.day,'professionalId',w.professional_id,
      'start',extract(hour from w.opens_at)::int*60+extract(minute from w.opens_at)::int,
      'end',extract(hour from w.closes_at)::int*60+extract(minute from w.closes_at)::int))
      from (select p_from+i as day from generate_series(0,p_through-p_from) i) d
      join booking.working_hours w on w.active and w.weekday=extract(dow from d.day) and w.effective_dates @> d.day
      join booking.professionals p on p.id=w.professional_id and p.active
      where scoped is null or p.id=scoped),'[]'),
    'metrics',(select jsonb_build_object(
      'consultations',count(*) filter (where a.status in ('solicitado','confirmado','concluido')
        and a.starts_at >= (local_now::date::timestamp at time zone zone)
        and a.starts_at < ((local_now::date+1)::timestamp at time zone zone)),
      'pending',count(*) filter(where a.status='solicitado' and a.starts_at >= (local_now::date::timestamp at time zone zone)
        and a.starts_at < ((local_now::date+36)::timestamp at time zone zone)),
      'reception',null,'inProgress',null)
      from booking.appointments a where (scoped is null or a.professional_id=scoped)
        and a.starts_at >= (local_now::date::timestamp at time zone zone)
        and a.starts_at < ((local_now::date+36)::timestamp at time zone zone)));
end;
$$;

create function booking_api.admin_agenda_availability(p_service uuid,p_professional uuid,p_date date,p_event uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  clinic booking.clinic_settings := booking.test_clinic();
  svc booking.services;
  original booking.appointments;
begin
  if p_professional is null or p_date is null or not isfinite(p_date)
    or p_date not between (statement_timestamp() at time zone clinic.timezone)::date
      and (statement_timestamp() at time zone clinic.timezone)::date+clinic.maximum_days then
    raise exception using errcode='BK005', message='invalid_date';
  end if;
  perform booking.agenda_scope(case when p_event is null then 'agenda.create' else 'agenda.reschedule' end,p_professional);
  if p_event is not null then
    select * into original from booking.appointments a where a.lineage_id=p_event and a.status<>'remarcado';
    if not found then raise exception using errcode='BK009',message='event_unavailable'; end if;
    perform booking.agenda_scope('agenda.reschedule',original.professional_id);
    if original.status not in ('solicitado','confirmado') or original.service_id is distinct from p_service then
      raise exception using errcode='BK008', message='invalid_reschedule';
    end if;
  end if;
  select * into svc from booking.services where id=p_service and active;
  if not found then raise exception using errcode='BK002',message='service_unavailable'; end if;
  return coalesce((select jsonb_agg(to_char(s.starts_at at time zone clinic.timezone,'HH24:MI') order by s.starts_at)
    from booking.available_slots(svc,clinic,p_date,p_date,statement_timestamp(),p_professional,original.id) s),'[]');
end;
$$;

-- Only diagnose an unavailable slot after the shared V12 function refuses it.
create function booking.agenda_slot(svc booking.services, clinic booking.clinic_settings,
  day date, starts timestamptz, professional uuid, ignored uuid default null)
returns record language plpgsql set search_path = '' as $$
declare
  slot record;
  reserved tstzrange;
begin
  if not exists (select 1 from booking.professionals p where p.id=professional and p.active) then
    raise exception using errcode='BK016',message='inactive_professional';
  end if;
  if not svc.active or not exists(select 1 from booking.professional_services ps
      where ps.professional_id=professional and ps.service_id=svc.id) then
    raise exception using errcode='BK002',message='incompatible_service';
  end if;
  select * into slot from booking.available_slots(svc,clinic,day,day,clock_timestamp(),professional,ignored) s
    where s.starts_at=starts;
  if found then return slot; end if;
  reserved:=tstzrange(starts-make_interval(mins=>svc.before_minutes),
    starts+make_interval(mins=>svc.duration_minutes+svc.after_minutes),'[)');
  if exists(select 1 from booking.schedule_blocks b where b.active and b.occupied && reserved
      and (b.professional_id is null or b.professional_id=professional)) then
    raise exception using errcode='BK012',message='blocked';
  end if;
  if exists(select 1 from booking.appointments a where a.id is distinct from ignored
      and a.professional_id=professional and a.occupied && reserved and a.status in ('solicitado','confirmado')) then
    raise exception using errcode='BK003',message='overlap';
  end if;
  if not exists(select 1 from booking.working_hours w where w.professional_id=professional
      and w.active and w.weekday=extract(dow from day) and w.effective_dates @> day
      and tstzrange((day+w.opens_at) at time zone clinic.timezone,(day+w.closes_at) at time zone clinic.timezone,'[)') @> reserved) then
    raise exception using errcode='BK013',message='outside_working_hours';
  end if;
  raise exception using errcode='BK017',message='lead_time_or_interval';
end;
$$;

create function booking_api.admin_agenda_command(p_key uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  operation text := p_payload->>'op';
  permission text;
  actor uuid := auth.uid();
  professional uuid;
  subject uuid;
  current_item booking.appointments;
  current_block booking.schedule_blocks;
  clinic booking.clinic_settings;
  repeat_command booking.admin_agenda_commands;
  fingerprint bytea;
  service booking.services;
  slot record;
  patient uuid;
  event_id uuid;
  replacement uuid;
  requested_date date;
  starts timestamptz;
  ends timestamptz;
  outcome jsonb;
  detail jsonb;
  action text;
  audit_id uuid;
  interaction text := 'painel';
begin
  permission := case operation when 'create' then 'agenda.create' when 'confirm' then 'agenda.confirm'
    when 'cancel' then 'agenda.cancel' when 'move' then 'agenda.reschedule'
    when 'block' then 'agenda.blocks' when 'unblock' then 'agenda.unblock' end;
  if p_key is null or permission is null or length(p_payload::text)>4096 then
    raise exception using errcode='BK005',message='invalid_command';
  end if;
  perform booking.agenda_scope(permission);
  perform pg_advisory_xact_lock(1212,1);
  perform 1 from booking.admin_users u where u.user_id=actor for share;
  perform booking.agenda_scope(permission);
  clinic:=booking.test_clinic();
  fingerprint:=sha256(convert_to(p_payload::text,'UTF8'));
  select * into repeat_command from booking.admin_agenda_commands c where c.actor_id=actor and c.key=p_key;
  if found and repeat_command.expires_at > clock_timestamp() then
    perform booking.agenda_scope(permission,repeat_command.professional_id);
    if repeat_command.payload_digest <> fingerprint then
      raise exception using errcode='BK004',message='idempotency_conflict';
    end if;
    return repeat_command.result;
  end if;
  delete from booking.admin_agenda_commands c where c.actor_id=actor and c.expires_at <= clock_timestamp();

  subject := (p_payload->>'id')::uuid;
  professional := (p_payload->>'professionalId')::uuid;
  if operation in ('confirm','cancel','move') then
    select * into current_item from booking.appointments a where a.lineage_id=subject and a.status<>'remarcado';
    if not found then raise exception using errcode='BK009',message='event_unavailable'; end if;
    perform booking.agenda_scope(permission,current_item.professional_id);
    if (p_payload->>'version')::timestamptz is distinct from current_item.updated_at then
      raise exception using errcode='BK010',message='stale_event';
    end if;
    if current_item.status='cancelado' then
      raise exception using errcode='BK011',message='already_cancelled';
    end if;
    if (operation='confirm' and current_item.status<>'solicitado')
      or (operation<>'confirm' and current_item.status not in ('solicitado','confirmado')) then
      raise exception using errcode='BK008',message='invalid_state';
    end if;
  elsif operation='unblock' then
    select * into current_block from booking.schedule_blocks b where b.id=subject and b.professional_id is not null;
    if not found then raise exception using errcode='BK009',message='event_unavailable'; end if;
    professional:=current_block.professional_id;
    perform booking.agenda_scope(permission,professional);
    if (p_payload->>'version')::timestamptz is distinct from current_block.updated_at then
      raise exception using errcode='BK010',message='stale_event';
    end if;
    if not current_block.active then raise exception using errcode='BK008',message='inactive_block'; end if;
  end if;

  if operation in ('create','move','block') then
    if professional is null then raise exception using errcode='BK005',message='professional_required'; end if;
    perform booking.agenda_scope(permission,professional);
    if not exists(select 1 from booking.professionals p where p.id=professional and p.active) then
      raise exception using errcode='BK016',message='inactive_professional';
    end if;
    requested_date:=(p_payload->>'date')::date;
    if requested_date is null or not isfinite(requested_date) or requested_date not between
      (clock_timestamp() at time zone clinic.timezone)::date and (clock_timestamp() at time zone clinic.timezone)::date+clinic.maximum_days
      or coalesce(p_payload->>'time','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception using errcode='BK005',message='invalid_time';
    end if;
    starts:=(requested_date+(p_payload->>'time')::time) at time zone clinic.timezone;
  end if;

  if operation='create' then
    select * into service from booking.services where id=(p_payload->>'serviceId')::uuid;
    if not found then raise exception using errcode='BK002',message='service_unavailable'; end if;
    select * into slot from booking.agenda_slot(service,clinic,requested_date,starts,professional)
      as s(day date,starts_at timestamptz,ends_at timestamptz,occupied tstzrange,professional_id uuid);
    if coalesce(length(trim(p_payload->>'name')),0) not between 5 and 100
      or strpos(trim(p_payload->>'name'),' ')=0 or coalesce(p_payload->>'phone','') !~ '^\+55[1-9][0-9]{9,10}$' then
      raise exception using errcode='BK006',message='invalid_contact';
    end if;
    insert into booking.patients (full_name,phone) values (trim(p_payload->>'name'),p_payload->>'phone') returning id into patient;
    insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
      values(patient,professional,service.id,slot.starts_at,slot.ends_at,slot.occupied,booking.test_protocol(),'admin-teste',clinic.privacy_notice_version)
      returning id into event_id;
    update booking.appointments set status='confirmado' where id=event_id;
    subject:=event_id;
    action:='agenda.create';
    ends:=slot.ends_at;
  elsif operation='move' then
    interaction:=case when p_payload->>'via'='arraste' then 'arraste' else 'painel' end;
    select * into service from booking.services where id=current_item.service_id;
    if not found or service.duration_minutes*60<>extract(epoch from current_item.ends_at-current_item.starts_at)
      or service.before_minutes*60<>extract(epoch from current_item.starts_at-lower(current_item.occupied))
      or service.after_minutes*60<>extract(epoch from upper(current_item.occupied)-current_item.ends_at) then
      raise exception using errcode='BK002',message='duration_changed';
    end if;
    if current_item.professional_id=professional and starts=current_item.starts_at then
      raise exception using errcode='BK008',message='unchanged_slot';
    end if;
    select * into slot from booking.agenda_slot(service,clinic,requested_date,starts,professional,current_item.id)
      as s(day date,starts_at timestamptz,ends_at timestamptz,occupied tstzrange,professional_id uuid);
    replacement:=booking.reschedule(current_item.id,professional,requested_date,starts);
    if current_item.status='confirmado' then
      update booking.appointments set status='confirmado' where id=replacement;
    end if;
    ends:=slot.ends_at;
    action:='agenda.reschedule';
  elsif operation in ('confirm','cancel') then
    professional:=current_item.professional_id;
    starts:=current_item.starts_at;
    ends:=current_item.ends_at;
    perform booking.change_status(current_item.id,case operation when 'confirm' then 'confirmado'::booking.appointment_status else 'cancelado'::booking.appointment_status end);
    action:='agenda.status';
  elsif operation='block' then
    if coalesce(p_payload->>'end','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception using errcode='BK005',message='invalid_end';
    end if;
    ends:=(requested_date+(p_payload->>'end')::time) at time zone clinic.timezone;
    if starts>=ends or starts<clock_timestamp() or coalesce(p_payload->>'reason','') not in ('folga','ferias','indisponibilidade') then
      raise exception using errcode='BK005',message='invalid_block';
    end if;
    if exists(select 1 from booking.schedule_blocks b where b.active and b.occupied && tstzrange(starts,ends,'[)')
      and (b.professional_id is null or b.professional_id=professional)) then
      raise exception using errcode='BK012',message='blocked';
    end if;
    subject:=booking.add_block(professional,starts,ends,p_payload->>'reason');
    action:='agenda.blocks';
  else
    starts:=current_block.starts_at;
    ends:=current_block.ends_at;
    update booking.schedule_blocks set active=false where id=current_block.id;
    action:='agenda.unblock';
  end if;

  detail:=jsonb_build_object('operacao',operation,'via',interaction,'atendimento',subject,
    'inicioAnterior',coalesce(current_item.starts_at,current_block.starts_at),'inicio',starts,'fim',ends,
    'profissionalAnterior',coalesce(current_item.professional_id,current_block.professional_id),'profissional',professional,
    'estadoAnterior',coalesce(current_item.status::text,case when current_block.id is not null then 'bloqueado' end),
    'estado',case operation when 'confirm' then 'confirmado' when 'create' then 'confirmado' when 'cancel' then 'cancelado'
      when 'move' then current_item.status::text when 'block' then 'bloqueado' else 'liberado' end);
  if operation in ('move','confirm','cancel','block') then
    select a.id into strict audit_id from booking.audit_logs a
      where a.actor_id=actor and a.action=action and a.subject_id=coalesce(current_item.id,subject)
        and a.correlation_id is null and a.created_at>=transaction_timestamp()
      order by a.created_at desc,a.id desc limit 1;
    update booking.audit_logs set correlation_id=gen_random_uuid(),outcome='permitido',agenda_details=detail where id=audit_id;
  else
    insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
      values(actor,action,subject,gen_random_uuid(),'permitido',detail);
  end if;
  outcome:=jsonb_build_object('id',subject,'operation',operation,'status',detail->>'estado');
  insert into booking.admin_agenda_commands(actor_id,key,payload_digest,professional_id,result,expires_at)
    values(actor,p_key,fingerprint,professional,outcome,clock_timestamp()+make_interval(hours=>clinic.idempotency_hours));
  return outcome;
end;
$$;

revoke all on function booking.set_appointment_lineage(), booking.agenda_scope(text,uuid),
  booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)
  from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_agenda_read(date,date,uuid,text,text),
  booking_api.admin_agenda_availability(uuid,uuid,date,uuid),booking_api.admin_agenda_command(uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_agenda_read(date,date,uuid,text,text),
  booking_api.admin_agenda_availability(uuid,uuid,date,uuid),booking_api.admin_agenda_command(uuid,jsonb) to authenticated;
