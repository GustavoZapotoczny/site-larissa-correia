-- Internal staff operations depend on a test clinic, independently of public booking.
-- The public catalog, availability and request RPCs keep booking.test_clinic().
create function booking.admin_test_clinic() returns booking.clinic_settings
language plpgsql stable set search_path = '' as $$
declare clinic booking.clinic_settings;
begin
  select * into clinic from booking.clinic_settings where test_environment;
  if not found then
    raise exception using errcode='BK001',message='admin_test_clinic_unavailable';
  end if;
  return clinic;
end;
$$;
revoke all on function booking.admin_test_clinic() from public, anon, authenticated, service_role;

-- Patch only the named administrative definitions in place, retaining their ACLs,
-- security modes, schedule locks, and the deployed private-edition restrictions.
do $$
declare
  entry record;
  source text;
  rewritten text;
begin
  for entry in
    select * from (values
      ('booking.agenda_command_v134(uuid,jsonb)', 'if found and repeat_command.expires_at > clock_timestamp() then'),
      ('booking.reschedule(uuid,uuid,date,timestamptz)', null),
      ('booking.change_status(uuid,booking.appointment_status)', null),
      ('booking.add_block(uuid,timestamptz,timestamptz,text)', null),
      ('booking.change_journey(jsonb)', null),
      ('booking.change_waiting(jsonb)', null),
      ('booking_api.admin_agenda_command(uuid,jsonb)', 'if found and repeat_command.expires_at>clock_timestamp() then'),
      ('booking_api.admin_agenda_availability(uuid,uuid,date,uuid)', null),
      ('booking_api.admin_operational_read(text,jsonb)', null)
    ) as targets(signature,receipt_guard)
  loop
    source:=pg_get_functiondef(to_regprocedure(entry.signature));
    rewritten:=replace(source,'booking.test_clinic()','booking.admin_test_clinic()');
    if source is null or length(rewritten)-length(source)
      <> length('booking.admin_test_clinic()')-length('booking.test_clinic()') then
      raise exception 'Unexpected clinic guard in %', entry.signature;
    end if;
    if entry.receipt_guard is not null then
      source:=rewritten;
      rewritten:=replace(source,entry.receipt_guard,'if found then');
      if length(source)-length(rewritten)<>length(entry.receipt_guard)-length('if found then') then
        raise exception 'Unexpected receipt guard in %', entry.signature;
      end if;
    end if;
    execute rewritten;
  end loop;
end;
$$;

create or replace function booking_api.admin_agenda_recover(p_key uuid, p_operation text, p_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  permission text := booking.agenda_operation_permission(p_operation);
  actor uuid := auth.uid();
  receipt booking.admin_agenda_commands;
  retention interval;
  checked_at timestamptz;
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

  retention:=make_interval(hours=>(booking.admin_test_clinic()).idempotency_hours);
  checked_at:=clock_timestamp();
  select * into receipt from booking.admin_agenda_commands a where a.actor_id=actor and a.key=p_key;
  if found then
    if receipt.result->>'operation' is distinct from p_operation then
      raise exception using errcode='BK004', message='idempotency_conflict';
    end if;
    perform booking.agenda_scope(permission,receipt.professional_id);
    return jsonb_build_object('state','committed','result',receipt.result);
  end if;

  -- A prior verification remains conclusive for as long as its seal exists.
  if exists (select 1 from booking.admin_closed_attempts a where a.actor_id=actor and a.key=p_key) then
    return jsonb_build_object('state','closed');
  end if;
  if p_started_at < checked_at-retention+interval '5 minutes'
    or p_started_at > checked_at+interval '5 minutes' then
    return jsonb_build_object('state','unknown');
  end if;
  delete from booking.admin_closed_attempts a where a.actor_id=actor and a.expires_at<=checked_at;
  insert into booking.admin_closed_attempts(actor_id,key,expires_at)
  values(actor,p_key,checked_at+retention+interval '1 day') on conflict do nothing;
  return jsonb_build_object('state','closed');
end;
$$;
