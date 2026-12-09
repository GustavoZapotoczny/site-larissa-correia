-- Keep the historical threshold as the default and bound local operator configuration.
alter table booking.clinic_settings add column no_show_grace_minutes integer not null default 15
  check (no_show_grace_minutes between 0 and 120);

create or replace function booking_api.admin_context()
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
  base := base || jsonb_build_object('noShowGraceMinutes', (
    select clinic.no_show_grace_minutes from booking.clinic_settings clinic where clinic.test_environment
  ));
  return jsonb_set(base,'{permissoes}',base->'permissoes' || coalesce((
    select jsonb_agg(allowed_permission order by allowed_permission)
    from booking.admin_users u cross join unnest(allowed) as permissions(allowed_permission)
    where u.user_id=auth.uid() and allowed_permission=any(u.permissions)
  ), '[]'::jsonb));
end;
$$;

create or replace function booking.agenda_operation_permission(p_operation text)
returns text language sql immutable set search_path = '' as $$
  select case p_operation when 'create' then 'agenda.create' when 'confirm' then 'agenda.confirm'
    when 'cancel' then 'agenda.cancel' when 'move' then 'agenda.reschedule' when 'block' then 'agenda.blocks' when 'unblock' then 'agenda.unblock'
    when 'arrive' then 'reception.arrive' when 'start' then 'reception.start' when 'finish' then 'reception.finish'
    when 'depart' then 'reception.leave' when 'depart-early' then 'reception.leave' when 'no-show' then 'reception.absence' when 'journey-correct' then 'reception.correct'
    when 'wait-create' then 'waiting.create' when 'wait-update' then 'waiting.update' when 'wait-cancel' then 'waiting.close'
    when 'wait-close' then 'waiting.close' when 'wait-match' then 'waiting.match' end;
$$;

create or replace function booking.change_journey(p_payload jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  op text := p_payload->>'op';
  permission text := booking.agenda_operation_permission(op);
  a booking.appointments;
  j booking.reception_journeys;
  previous_times jsonb;
  milestone text := p_payload->>'milestone';
  corrected_at timestamptz;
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
  if op='journey-correct' then
    if j.appointment_id is null or reason is null or reason not in ('erro-de-registro','ajuste-de-horario')
      or milestone is null or milestone not in ('arrival','started','finished','departure')
      or (p_payload->>'localTime') is null or (p_payload->>'localTime') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception using errcode='BK005',message='invalid_journey_correction';
    end if;
    corrected_at := (p_payload->>'localTime')::timestamp at time zone 'America/Sao_Paulo';
    previous_times := booking.journey_times(j);
    if corrected_at>now_at or (previous_times->>milestone) is null
      or corrected_at=(previous_times->>milestone)::timestamptz then
      raise exception using errcode='BK008',message='invalid_journey_correction_time';
    end if;
    case milestone
      when 'arrival' then j.arrived_at:=corrected_at;
      when 'started' then j.started_at:=corrected_at;
      when 'finished' then j.finished_at:=corrected_at;
      when 'departure' then j.left_at:=corrected_at;
    end case;
    if (j.arrived_at at time zone 'America/Sao_Paulo')::date<>(a.starts_at at time zone 'America/Sao_Paulo')::date
      or j.started_at<j.arrived_at or j.finished_at<j.started_at
      or j.left_at<coalesce(j.finished_at,j.arrived_at) then
      raise exception using errcode='BK008',message='invalid_journey_correction_order';
    end if;
    update booking.reception_journeys set arrived_at=j.arrived_at, started_at=j.started_at,
      finished_at=j.finished_at, left_at=j.left_at where appointment_id=a.id returning * into j;
  elsif op='arrive' and prior='confirmado' and (a.starts_at at time zone 'America/Sao_Paulo')::date=today then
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
  elsif op='no-show' and prior='confirmado' and now_at>=greatest(a.starts_at+make_interval(mins=>(booking.test_clinic()).no_show_grace_minutes),upper(a.occupied)) then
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
      'estadoAnterior',prior,'estado',booking.journey_state(a,j),'horario',now_at,'motivo',
      case when op='journey-correct' then reason else j.departure_reason end)
    || case when op='journey-correct' then jsonb_build_object(
      'marco',milestone,'anterior',previous_times->>milestone,'posterior',booking.journey_times(j)->>milestone)
      else '{}'::jsonb end);
  return jsonb_build_object('id',a.lineage_id,'operation',op,'status',booking.journey_state(a,j),'professionalId',a.professional_id);
end;
$$;

create or replace function booking_api.admin_operational_history(p_kind text, p_id uuid)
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
      agenda_details->>'estado' status, agenda_details->>'motivo' reason,
      agenda_details->>'marco' milestone, agenda_details->>'anterior' before, agenda_details->>'posterior' after
    from booking.audit_logs where agenda_details->>'atendimento'=p_id::text
      and agenda_details->>'categoria'=case when p_kind='waiting' then 'espera' else 'recepcao' end
    order by created_at desc,id desc limit 30
  ) r),'[]'::jsonb);
end;
$$;
