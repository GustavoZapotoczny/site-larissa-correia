-- Resolve command audit-column binding explicitly and expose its sanitized detail to the existing audit route.
create or replace function booking_api.admin_agenda_command(p_key uuid,p_payload jsonb)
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
  audit_action text;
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
    audit_action:='agenda.create';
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
    audit_action:='agenda.reschedule';
  elsif operation in ('confirm','cancel') then
    professional:=current_item.professional_id;
    starts:=current_item.starts_at;
    ends:=current_item.ends_at;
    perform booking.change_status(current_item.id,case operation when 'confirm' then 'confirmado'::booking.appointment_status else 'cancelado'::booking.appointment_status end);
    audit_action:='agenda.status';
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
    audit_action:='agenda.blocks';
  else
    starts:=current_block.starts_at;
    ends:=current_block.ends_at;
    update booking.schedule_blocks set active=false where id=current_block.id;
    audit_action:='agenda.unblock';
  end if;

  detail:=jsonb_build_object('operacao',operation,'via',interaction,'atendimento',subject,
    'inicioAnterior',coalesce(current_item.starts_at,current_block.starts_at),'inicio',starts,'fim',ends,
    'profissionalAnterior',coalesce(current_item.professional_id,current_block.professional_id),'profissional',professional,
    'estadoAnterior',coalesce(current_item.status::text,case when current_block.id is not null then 'bloqueado' end),
    'estado',case operation when 'confirm' then 'confirmado' when 'create' then 'confirmado' when 'cancel' then 'cancelado'
      when 'move' then current_item.status::text when 'block' then 'bloqueado' else 'liberado' end);
  if operation in ('move','confirm','cancel','block') then
    select a.id into strict audit_id from booking.audit_logs a
      where a.actor_id=actor and a.action=audit_action and a.subject_id=coalesce(current_item.id,subject)
        and a.correlation_id is null and a.created_at>=transaction_timestamp()
      order by a.created_at desc,a.id desc limit 1;
    update booking.audit_logs set correlation_id=gen_random_uuid(),outcome='permitido',agenda_details=detail where id=audit_id;
  else
    insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
      values(actor,audit_action,subject,gen_random_uuid(),'permitido',detail);
  end if;
  outcome:=jsonb_build_object('id',subject,'operation',operation,'status',detail->>'estado');
  insert into booking.admin_agenda_commands(actor_id,key,payload_digest,professional_id,result,expires_at)
    values(actor,p_key,fingerprint,professional,outcome,clock_timestamp()+make_interval(hours=>clinic.idempotency_hours));
  return outcome;
end;
$$;

create or replace function booking_api.admin_audit_recent()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  context jsonb := booking_api.admin_context();
begin
  if not coalesce((context -> 'permissoes') ? 'admin.audit', false) then
    raise exception using errcode = '42501', message = 'admin_access_denied';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'autor', a.actor_id, 'operacao', a.action,
      'agenda', a.agenda_details, 'resultado', coalesce(a.outcome, 'registrado'), 'data', a.created_at, 'correlacao', a.correlation_id
    ) order by a.created_at desc, a.id)
    from (select * from booking.audit_logs order by created_at desc, id limit 40) a
  ), '[]'::jsonb);
end;
$$;

