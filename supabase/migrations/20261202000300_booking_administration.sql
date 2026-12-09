-- Internal operations for the upcoming administrative integration. No API grants.
create function booking.require_admin(p_permission text, p_professional uuid default null)
returns uuid language plpgsql stable set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' or not exists (
    select 1 from booking.admin_users as u where u.user_id = actor and u.active
      and p_permission = any(u.permissions)
      and case u.role
        when 'proprietario' then true
        when 'recepcao' then p_permission in ('agenda.read', 'agenda.status', 'agenda.reschedule', 'agenda.blocks')
        when 'profissional' then u.professional_id = p_professional and p_permission in ('agenda.read', 'agenda.status', 'agenda.blocks')
        when 'operador' then p_permission = 'agenda.read'
      end
  ) then
    raise exception using errcode = '42501', message = 'admin_access_denied';
  end if;
  return actor;
end;
$$;

create function booking.change_status(p_appointment uuid, p_status booking.appointment_status)
returns void language plpgsql set search_path = '' as $$
declare
  item booking.appointments;
  actor uuid;
begin
  perform pg_advisory_xact_lock(1212, 1);
  perform booking.test_clinic();
  select * into item from booking.appointments as a where a.id = p_appointment;
  actor := booking.require_admin('agenda.status', item.professional_id);
  if item.id is null or p_status is null or p_status in ('solicitado', 'remarcado')
    or (p_status in ('concluido', 'nao-compareceu') and item.ends_at > clock_timestamp()) then
    raise exception using errcode = 'BK008', message = 'invalid_transition';
  end if;
  if item.status = p_status then return; end if;
  update booking.appointments as a set status = p_status where a.id = item.id;
  insert into booking.audit_logs (actor_id, action, subject_id) values (actor, 'agenda.status', item.id);
end;
$$;

create function booking.add_block(p_professional uuid, p_start timestamptz, p_end timestamptz, p_kind text)
returns uuid language plpgsql set search_path = '' as $$
declare
  actor uuid;
  block uuid;
begin
  perform pg_advisory_xact_lock(1212, 1);
  perform booking.test_clinic();
  actor := booking.require_admin('agenda.blocks', p_professional);
  insert into booking.schedule_blocks (professional_id, starts_at, ends_at, kind)
    values (p_professional, p_start, p_end, p_kind) returning id into block;
  insert into booking.audit_logs (actor_id, action, subject_id) values (actor, 'agenda.blocks', block);
  return block;
end;
$$;

create function booking.reschedule(p_appointment uuid, p_professional uuid, p_day date, p_start timestamptz)
returns uuid language plpgsql set search_path = '' as $$
declare
  original booking.appointments;
  clinic booking.clinic_settings;
  service booking.services;
  slot record;
  actor uuid;
  replacement uuid;
begin
  perform pg_advisory_xact_lock(1212, 1);
  clinic := booking.test_clinic();
  select * into original from booking.appointments as a where a.id = p_appointment;
  actor := booking.require_admin('agenda.reschedule', original.professional_id);
  perform booking.require_admin('agenda.reschedule', p_professional);
  if original.id is null or original.status not in ('solicitado', 'confirmado') or p_professional is null
    or p_day is null or p_start is null or not isfinite(p_day) or not isfinite(p_start)
    or (p_start at time zone clinic.timezone)::date <> p_day
    or (p_professional = original.professional_id and p_start = original.starts_at) then
    raise exception using errcode = 'BK008', message = 'invalid_reschedule';
  end if;
  select * into service from booking.services as s where s.id = original.service_id and s.active;
  if not found then raise exception using errcode = 'BK002', message = 'service_unavailable'; end if;
  select * into slot
  from booking.available_slots(service, clinic, p_day, p_day, clock_timestamp(), p_professional, original.id) as s
  where s.starts_at = p_start;
  if not found then raise exception using errcode = 'BK003', message = 'slot_unavailable'; end if;

  update booking.appointments as a set status = 'remarcado' where a.id = original.id;
  insert into booking.appointments (
    patient_id, professional_id, service_id, starts_at, ends_at, occupied, protocol, source, privacy_notice_version,
    rescheduled_from
  ) values (
    original.patient_id, slot.professional_id, original.service_id, slot.starts_at, slot.ends_at,
    slot.occupied, booking.test_protocol(), 'remarcacao-teste', original.privacy_notice_version, original.id
  ) returning id into replacement;
  insert into booking.audit_logs (actor_id, action, subject_id) values (actor, 'agenda.reschedule', original.id);
  return replacement;
end;
$$;

create function booking.anonymize_contact(p_patient uuid) returns void
language plpgsql set search_path = '' as $$
declare
  actor uuid;
begin
  perform pg_advisory_xact_lock(1212, 1);
  perform booking.test_clinic();
  actor := booking.require_admin('patients.anonymize');
  if exists (
    select 1 from booking.appointments as a
    where a.patient_id = p_patient and a.status in ('solicitado', 'confirmado')
  ) then
    raise exception using errcode = 'BK008', message = 'active_appointment';
  end if;
  update booking.patients as p set full_name = null, phone = null, email = null, anonymized_at = clock_timestamp()
    where p.id = p_patient and p.anonymized_at is null;
  if not found then return; end if;
  delete from booking.idempotency_keys as k using booking.appointments as a
    where a.id = k.appointment_id and a.patient_id = p_patient;
  insert into booking.audit_logs (actor_id, action, subject_id) values (actor, 'patients.anonymize', p_patient);
end;
$$;

create function booking.purge_expired_keys() returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(1212, 1);
  delete from booking.idempotency_keys where expires_at <= statement_timestamp();
  delete from booking.rate_limits where window_start < statement_timestamp() - interval '1 day';
end;
$$;

revoke all on all functions in schema booking from public, anon, authenticated, service_role;
