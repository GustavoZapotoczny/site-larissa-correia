-- All mutations that affect capacity take this lock before reading the schedule.
create function booking.lock_schedule() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(1212, 1);
  return null;
end;
$$;

do $$
declare
  name text;
begin
  foreach name in array array[
    'clinic_settings', 'professionals', 'services', 'professional_services',
    'working_hours', 'schedule_blocks', 'appointments', 'admin_users'
  ] loop
    execute format('create trigger lock_schedule before insert or update or delete on booking.%I for each statement execute function booking.lock_schedule()', name);
  end loop;
end;
$$;

create function booking.test_clinic() returns booking.clinic_settings
language plpgsql stable set search_path = '' as $$
declare
  clinic booking.clinic_settings;
begin
  select * into clinic from booking.clinic_settings;
  if not found or not clinic.test_environment or not clinic.booking_enabled then
    raise exception using errcode = 'BK001', message = 'booking_closed';
  end if;
  return clinic;
end;
$$;

create function booking.online_service(service_slug text) returns booking.services
language plpgsql stable set search_path = '' as $$
declare
  service booking.services;
begin
  select * into service from booking.services as s
    where s.slug = service_slug and s.active and s.online;
  if not found then
    raise exception using errcode = 'BK002', message = 'service_unavailable';
  end if;
  return service;
end;
$$;

create function booking.available_slots(
  service booking.services, clinic booking.clinic_settings, first_day date, last_day date,
  reference_time timestamptz, only_professional uuid default null, except_appointment uuid default null
)
returns table (day date, starts_at timestamptz, ends_at timestamptz, occupied tstzrange, professional_id uuid)
language sql stable set search_path = '' as $$
  with days as (
    select first_day + offset_days as day
    from generate_series(0, last_day - first_day) as offset_days
    where first_day + offset_days between (reference_time at time zone clinic.timezone)::date
      and (reference_time at time zone clinic.timezone)::date + clinic.maximum_days
  ), windows as (
    select d.day, w.professional_id,
      (d.day + w.opens_at) at time zone clinic.timezone as opens_at,
      (d.day + w.closes_at) at time zone clinic.timezone as closes_at
    from days as d
    join booking.working_hours as w on w.active and w.weekday = extract(dow from d.day)
      and w.effective_dates @> d.day
    join booking.professionals as p on p.id = w.professional_id and p.active
    join booking.professional_services as ps on ps.professional_id = p.id and ps.service_id = service.id
    where only_professional is null or p.id = only_professional
  ), candidates as (
    select w.day, g.start_time, w.professional_id,
      g.start_time + make_interval(mins => service.duration_minutes) as finish_time,
      tstzrange(g.start_time - make_interval(mins => service.before_minutes),
        g.start_time + make_interval(mins => service.duration_minutes + service.after_minutes), '[)') as occupancy
    from windows as w
    cross join lateral generate_series(
      w.opens_at, w.closes_at - make_interval(mins => service.duration_minutes + service.after_minutes),
      make_interval(mins => clinic.slot_step_minutes)
    ) as g(start_time)
    where g.start_time >= w.opens_at + make_interval(mins => service.before_minutes)
      and g.start_time >= reference_time + make_interval(mins => clinic.minimum_notice_minutes)
      and g.start_time >= reference_time + make_interval(mins => service.before_minutes)
  )
  select distinct c.day, c.start_time, c.finish_time, c.occupancy, c.professional_id
  from candidates as c
  where not exists (
    select 1 from booking.schedule_blocks as b
    where b.active and b.occupied && c.occupancy
      and (b.professional_id is null or b.professional_id = c.professional_id)
  ) and not exists (
    select 1 from booking.appointments as a
    where a.professional_id = c.professional_id and a.status in ('solicitado', 'confirmado')
      and a.occupied && c.occupancy and a.id is distinct from except_appointment
  );
$$;

create function booking.guard_block() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.active and exists (
    select 1 from booking.appointments as a
    where a.status in ('solicitado', 'confirmado')
      and a.occupied && tstzrange(new.starts_at, new.ends_at, '[)')
      and (new.professional_id is null or a.professional_id = new.professional_id)
  ) then
    raise exception using errcode = 'BK003', message = 'slot_unavailable';
  end if;
  return new;
end;
$$;

create trigger guard_block before insert or update on booking.schedule_blocks
for each row execute function booking.guard_block();

create function booking.guard_appointment() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status <> 'solicitado' then
    raise exception using errcode = 'BK008', message = 'invalid_transition';
  end if;
  if tg_op = 'UPDATE' then
    if (old.patient_id, old.professional_id, old.service_id, old.starts_at, old.ends_at, old.occupied,
        old.protocol, old.source, old.privacy_notice_version, old.rescheduled_from)
      is distinct from
       (new.patient_id, new.professional_id, new.service_id, new.starts_at, new.ends_at, new.occupied,
        new.protocol, new.source, new.privacy_notice_version, new.rescheduled_from) then
      raise exception using errcode = 'BK008', message = 'immutable_appointment';
    end if;
    if new.status <> old.status and not (
      (old.status = 'solicitado' and new.status in ('confirmado', 'recusado', 'cancelado', 'expirado', 'remarcado'))
      or (old.status = 'confirmado' and new.status in ('cancelado', 'remarcado', 'concluido', 'nao-compareceu'))
    ) then
      raise exception using errcode = 'BK008', message = 'invalid_transition';
    end if;
  end if;
  if new.status in ('solicitado', 'confirmado') and exists (
    select 1 from booking.schedule_blocks as b
    where b.active and b.occupied && new.occupied
      and (b.professional_id is null or b.professional_id = new.professional_id)
  ) then
    raise exception using errcode = 'BK003', message = 'slot_unavailable';
  end if;
  return new;
end;
$$;

create trigger guard_appointment before insert or update on booking.appointments
for each row execute function booking.guard_appointment();

create function booking.record_appointment_event() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into booking.appointment_events (appointment_id, next_status, actor_id, event_type)
    values (new.id, new.status, auth.uid(), case when new.rescheduled_from is null then 'criado' else 'remarcacao' end);
  elsif old.status <> new.status then
    insert into booking.appointment_events (appointment_id, previous_status, next_status, actor_id, event_type)
    values (new.id, old.status, new.status, auth.uid(), case when new.status = 'remarcado' then 'remarcacao' else 'status' end);
  end if;
  return null;
end;
$$;

create trigger record_appointment_event after insert or update of status on booking.appointments
for each row execute function booking.record_appointment_event();

create function booking.test_protocol() returns text
language sql volatile set search_path = '' as $$
  select 'TST-' || upper(replace(gen_random_uuid()::text, '-', ''));
$$;

create function booking_api.catalog()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  clinic booking.clinic_settings := booking.test_clinic();
  today date := (statement_timestamp() at time zone clinic.timezone)::date;
begin
  return jsonb_build_object(
    'hoje', today, 'limite', today + clinic.maximum_days, 'avisoVersao', clinic.privacy_notice_version,
    'motivos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.slug, 'label', s.display_name, 'tratamento', s.treatment_slug, 'procedimento', s.treatment_slug is not null
      ) order by s.display_name, s.slug)
      from booking.services as s where s.active and s.online and exists (
        select 1 from booking.professional_services as ps
        join booking.professionals as p on p.id = ps.professional_id and p.active
        where ps.service_id = s.id
      )
    ), '[]'::jsonb)
  );
end;
$$;

create function booking_api.availability(p_service text, p_from date, p_through date, p_days boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  clinic booking.clinic_settings := booking.test_clinic();
  service booking.services := booking.online_service(p_service);
  reference_time timestamptz := statement_timestamp();
  today date := (reference_time at time zone clinic.timezone)::date;
begin
  if p_from is null or p_through is null or p_days is null or not isfinite(p_from) or not isfinite(p_through)
    or p_from > p_through or p_through < today or p_from > today + clinic.maximum_days then
    raise exception using errcode = 'BK005', message = 'invalid_day';
  end if;
  if p_through - p_from > 30 or (not p_days and p_from <> p_through) then
    raise exception using errcode = 'BK005', message = 'invalid_day';
  end if;
  if p_days then
    return coalesce((
      select jsonb_agg(jsonb_build_object('data', p_from + days, 'disponivel', found.day is not null) order by days)
      from generate_series(0, p_through - p_from) as days
      left join (
        select distinct a.day
        from booking.available_slots(service, clinic, p_from, p_through, reference_time) as a
      ) as found on found.day = p_from + days
    ), '[]'::jsonb);
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'inicio', to_char(s.starts_at at time zone clinic.timezone, 'HH24:MI'),
      'duracaoMinutos', service.duration_minutes,
      'padraoIntervaloMinutos', service.before_minutes + service.after_minutes,
      'vagasRestantes', s.capacity
    ) order by s.starts_at)
    from (
      select a.starts_at, count(*) as capacity
      from booking.available_slots(service, clinic, p_from, p_through, reference_time) as a
      group by a.starts_at
    ) as s
  ), '[]'::jsonb);
end;
$$;

create function booking_api.request_appointment(
  p_service text, p_day date, p_start timestamptz, p_full_name text, p_phone text, p_email text,
  p_notice_version text, p_key_digest text, p_request_digest text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  clinic booking.clinic_settings;
  service booking.services;
  existing booking.idempotency_keys;
  slot record;
  patient uuid;
  appointment booking.appointments;
  time_now timestamptz;
begin
  if p_key_digest is null or p_key_digest !~ '^[0-9a-f]{64}$'
    or p_request_digest is null or p_request_digest !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = 'BK004', message = 'invalid_idempotency_key';
  end if;

  perform pg_advisory_xact_lock(1212, 1);
  time_now := clock_timestamp();
  -- A retry can recover the original receipt if the agenda closed after the commit.
  if not exists (select 1 from booking.clinic_settings as c where c.test_environment) then
    raise exception using errcode = 'BK001', message = 'booking_closed';
  end if;
  select * into existing from booking.idempotency_keys as k where k.key_digest = p_key_digest;
  if found and existing.expires_at > time_now then
    if existing.request_digest <> p_request_digest then
      raise exception using errcode = 'BK004', message = 'idempotency_conflict';
    end if;
    select * into strict appointment from booking.appointments as a where a.id = existing.appointment_id;
    return jsonb_build_object('protocolo', appointment.protocol, 'estado', 'solicitado');
  elsif found then
    delete from booking.idempotency_keys as k where k.key_digest = p_key_digest;
  end if;

  clinic := booking.test_clinic();
  service := booking.online_service(p_service);
  if p_notice_version is distinct from clinic.privacy_notice_version then
    raise exception using errcode = 'BK007', message = 'privacy_notice_changed';
  end if;
  p_email := nullif(p_email, '');
  if p_full_name is null or length(p_full_name) not between 5 and 100
    or btrim(p_full_name) <> p_full_name or strpos(p_full_name, ' ') = 0
    or p_phone is null or p_phone !~ '^\+55[1-9][0-9]{9,10}$'
    or (p_email is not null and (length(p_email) > 180 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) then
    raise exception using errcode = 'BK006', message = 'invalid_contact';
  end if;
  if p_day is null or p_start is null or not isfinite(p_day) or not isfinite(p_start)
    or (p_start at time zone clinic.timezone)::date <> p_day
    or p_day not between (time_now at time zone clinic.timezone)::date
      and (time_now at time zone clinic.timezone)::date + clinic.maximum_days then
    raise exception using errcode = 'BK005', message = 'invalid_day';
  end if;

  select * into slot from booking.available_slots(service, clinic, p_day, p_day, time_now) as s
    where s.starts_at = p_start order by s.professional_id limit 1;
  if not found then
    raise exception using errcode = 'BK003', message = 'slot_unavailable';
  end if;

  insert into booking.patients (full_name, phone, email)
    values (p_full_name, p_phone, p_email) returning id into patient;
  insert into booking.appointments (
    patient_id, professional_id, service_id, starts_at, ends_at, occupied, protocol, source, privacy_notice_version
  ) values (
    patient, slot.professional_id, service.id, slot.starts_at, slot.ends_at, slot.occupied,
    booking.test_protocol(), 'web-teste', clinic.privacy_notice_version
  ) returning * into appointment;
  insert into booking.idempotency_keys (key_digest, request_digest, appointment_id, expires_at)
    values (p_key_digest, p_request_digest, appointment.id, time_now + make_interval(hours => clinic.idempotency_hours));
  return jsonb_build_object('protocolo', appointment.protocol, 'estado', 'solicitado');
exception when exclusion_violation then
  raise exception using errcode = 'BK003', message = 'slot_unavailable';
end;
$$;

create function booking_api.consume_rate_limit(p_scope text, p_subject text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  limit_per_minute integer;
  used integer;
begin
  if p_subject is null or p_subject !~ '^[0-9a-f]{64}$' then return false; end if;
  limit_per_minute := case p_scope when 'catalog' then 120 when 'availability' then 120 when 'requests' then 30 end;
  if limit_per_minute is null then return false; end if;
  insert into booking.rate_limits as r (scope, subject_digest, window_start, attempts)
    values (p_scope, p_subject, date_trunc('minute', statement_timestamp()), 1)
  on conflict (scope, subject_digest, window_start) do update
    set attempts = r.attempts + 1 where r.attempts < limit_per_minute
  returning attempts into used;
  return used is not null;
end;
$$;

revoke all on all functions in schema booking from public, anon, authenticated, service_role;
revoke all on all functions in schema booking_api from public, anon, authenticated, service_role;
grant execute on function booking_api.catalog(), booking_api.availability(text, date, date, boolean),
  booking_api.request_appointment(text, date, timestamptz, text, text, text, text, text, text),
  booking_api.consume_rate_limit(text, text) to service_role;
