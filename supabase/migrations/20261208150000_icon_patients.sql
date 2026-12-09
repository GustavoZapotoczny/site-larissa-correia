-- Extend the existing contact identity without rewriting historical foreign keys.
alter table booking.patients
  add column social_name text,
  add column birth_date date,
  add column cpf text,
  add column address text,
  add column postal_code text,
  add column guardian_name text,
  add column guardian_phone text,
  add column contact_preference text not null default 'none',
  add column administrative_notes text,
  add column active boolean not null default true,
  add column registration_completed_at timestamptz;

create function booking.valid_cpf(value text)
returns boolean language plpgsql immutable strict set search_path = '' as $$
declare
  total integer;
  check_digit integer;
begin
  if value !~ '^[0-9]{11}$' or value=repeat(left(value,1),11) then return false; end if;
  for digit_position in 10..11 loop
    total:=0;
    for position in 1..(digit_position-1) loop
      total:=total+substring(value,position,1)::int*(digit_position+1-position);
    end loop;
    check_digit:=((total*10)%11)%10;
    if check_digit<>substring(value,digit_position,1)::int then return false; end if;
  end loop;
  return true;
end;
$$;

alter table booking.patients
  add constraint patients_cpf_check check (cpf is null or booking.valid_cpf(cpf)),
  add constraint patients_registration_check check (
    (birth_date is null or (isfinite(birth_date) and birth_date >= date '1900-01-01'))
    and length(social_name)<=100 is not false
    and length(address)<=220 is not false
    and (postal_code is null or postal_code ~ '^[0-9]{8}$')
    and length(guardian_name)<=100 is not false
    and (guardian_phone is null or guardian_phone ~ '^\+55[1-9][0-9]{9,10}$')
    and (guardian_phone is null or guardian_name is not null)
    and contact_preference in ('none','phone','whatsapp','email')
    and (contact_preference<>'email' or email is not null)
    and length(administrative_notes)<=500 is not false
    and (registration_completed_at is null or birth_date is not null)
    and (anonymized_at is null or
      num_nonnulls(social_name,birth_date,cpf,address,postal_code,guardian_name,guardian_phone,administrative_notes,registration_completed_at)=0)
  );
create unique index patients_cpf_lookup on booking.patients(cpf) where cpf is not null;
create index patients_phone_lookup on booking.patients(phone) where anonymized_at is null;
create index patients_email_lookup on booking.patients(lower(email)) where anonymized_at is null and email is not null;
create index waiting_patient_lookup on booking.waiting_list(patient_id);

create function booking.clear_patient_registration()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.social_name:=null;
  new.birth_date:=null;
  new.cpf:=null;
  new.address:=null;
  new.postal_code:=null;
  new.guardian_name:=null;
  new.guardian_phone:=null;
  new.contact_preference:='none';
  new.administrative_notes:=null;
  new.registration_completed_at:=null;
  new.active:=false;
  return new;
end;
$$;
create trigger patients_clear_registration before update of anonymized_at on booking.patients
for each row when (new.anonymized_at is not null) execute function booking.clear_patient_registration();

alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match',
  'patients.read','patients.write','patients.link','patients.history'
]);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v136;
revoke all on function booking.admin_context_v136() from public, anon, authenticated, service_role;
create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb:=booking.admin_context_v136();
  allowed text[];
begin
  if base->>'estado' is distinct from 'autorizado' then return base; end if;
  allowed:=case base->>'perfil'
    when 'administrador' then array['patients.read','patients.write','patients.link','patients.history']
    when 'recepcao' then array['patients.read','patients.write','patients.link']
    when 'dentista' then array['patients.read']
    else array[]::text[] end;
  return jsonb_set(base,'{permissoes}',base->'permissoes' || coalesce((
    select jsonb_agg(item order by item) from booking.admin_users u cross join unnest(allowed) item
    where u.user_id=auth.uid() and item=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create function booking.patient_visible(p_id uuid, p_staff uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_staff is null or exists(select 1 from booking.appointments a
    where a.patient_id=p_id and a.professional_id=p_staff and a.status<>'remarcado');
$$;

create function booking.link_active_patient(p_id uuid)
returns uuid language plpgsql set search_path = '' as $$
begin
  perform booking.agenda_scope('patients.read');
  perform booking.agenda_scope('patients.link');
  if not exists(select 1 from booking.patients p where p.id=p_id and p.active and p.anonymized_at is null) then
    raise exception using errcode='BK009',message='patient_unavailable';
  end if;
  return p_id;
end;
$$;

create function booking_api.admin_patient_list(p_search text default '', p_state text default '', p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  staff uuid;
  term text:=lower(btrim(coalesce(p_search,'')));
begin
  perform booking.agenda_scope('patients.read');
  staff:=(booking_api.admin_context()->>'profissionalId')::uuid;
  if length(term)>80 or p_page is null or p_page<0 or p_page>199
    or p_state is null or p_state not in ('','active','inactive','incomplete') then
    raise exception using errcode='BK005',message='invalid_patient_filters';
  end if;
  return (
    with selected as (
      select p.id,p.full_name as "name",p.social_name as "socialName",p.active,p.registration_completed_at is not null as complete,
        p.created_at as "createdAt",p.updated_at as "updatedAt"
      from booking.patients p
      where p.anonymized_at is null and booking.patient_visible(p.id,staff)
        and (p_state='' or p_state='active' and p.active or p_state='inactive' and not p.active
          or p_state='incomplete' and p.registration_completed_at is null)
        and (term='' or strpos(lower(concat_ws(' ',p.full_name,p.social_name)),term)>0
          or staff is null and (strpos(coalesce(lower(p.email),''),term)>0
            or term ~ '^[+0-9 ().-]+$' and length(regexp_replace(term,'[^0-9]','','g'))>=4
              and strpos(p.phone,regexp_replace(term,'[^0-9]','','g'))>0))
      order by lower(p.full_name),p.id offset p_page*20 limit 21
    ), page as (
      select * from selected order by lower(name),id limit 20
    )
    select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(page) order by lower(name),id) from page),'[]'::jsonb),
      'more',(select count(*)>20 from selected))
  );
end;
$$;

create function booking_api.admin_patient_profile(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p booking.patients;
  profile jsonb:=booking_api.admin_context();
  staff uuid:=(profile->>'profissionalId')::uuid;
  result jsonb;
begin
  perform booking.agenda_scope('patients.read');
  select * into p from booking.patients where id=p_id and anonymized_at is null;
  if not found or not booking.patient_visible(p.id,staff) then
    raise exception using errcode='BK009',message='patient_unavailable';
  end if;
  result:=jsonb_build_object('id',p.id,'name',p.full_name,'socialName',p.social_name,'active',p.active,
    'complete',p.registration_completed_at is not null,'createdAt',p.created_at,'updatedAt',p.updated_at);
  if staff is null then
    result:=result || jsonb_build_object('details',jsonb_build_object(
      'birthDate',p.birth_date,'cpf',p.cpf,'phone',p.phone,'email',p.email,'address',p.address,'postalCode',p.postal_code,
      'guardianName',p.guardian_name,'guardianPhone',p.guardian_phone,'contactPreference',p.contact_preference,
      'administrativeNotes',p.administrative_notes));
  end if;
  if profile->'permissoes' ? 'agenda.read' then
    result:=result || jsonb_build_object('appointments',(
      with entries as (
        select a.id,a.starts_at as "startsAt",s.display_name service,f.display_name professional,
          booking.journey_state(a,j) status,case when profile->'permissoes' ? 'reception.read' and j.appointment_id is not null
            then booking.journey_times(j) end as journey,
          a.starts_at>=statement_timestamp() and booking.journey_state(a,j) in ('solicitado','confirmado','recepcao','atendimento') as upcoming
        from booking.appointments a
        join booking.services s on s.id=a.service_id join booking.professionals f on f.id=a.professional_id
        left join booking.reception_journeys j on j.appointment_id=a.id
        where a.patient_id=p.id and (staff is null or staff=a.professional_id)
      ), upcoming_entries as (
        select * from entries where upcoming order by "startsAt",id limit 20
      ), history_entries as (
        select * from entries where not upcoming order by "startsAt" desc,id limit 30
      ), timeline as (
        select * from upcoming_entries union all select * from history_entries
      )
      select coalesce(jsonb_agg(to_jsonb(timeline) order by "startsAt" desc,id),'[]'::jsonb) from timeline
    ));
  end if;
  if staff is null and profile->'permissoes' ? 'waiting.read' then
    result:=result || jsonb_build_object('waiting',(
      select coalesce(jsonb_agg(to_jsonb(w) order by "createdAt" desc,id),'[]'::jsonb) from (
        select l.id,s.display_name service,booking.waiting_state(l,(statement_timestamp() at time zone 'America/Sao_Paulo')::date) status,
          l.created_at as "createdAt",l.date_from as "dateFrom",l.date_through as "dateThrough"
        from booking.waiting_list l join booking.services s on s.id=l.service_id
        where l.patient_id=p.id order by l.created_at desc,l.id limit 20
      ) w
    ));
  end if;
  if staff is null and profile->'permissoes' ? 'patients.history' then
    result:=result || jsonb_build_object('audit',(
      select coalesce(jsonb_agg(to_jsonb(v) order by "date" desc,id),'[]'::jsonb) from (
        select l.id,l.created_at as "date",l.agenda_details->>'operacao' operation,
          left(replace(l.actor_id::text,'-',''),8) author
        from booking.audit_logs l
        where (l.action='patient.registration' and l.subject_id=p.id)
          or (l.action='reception.journey' or l.action in ('agenda.create','agenda.status','agenda.reschedule'))
            and exists(select 1 from booking.appointments a where a.patient_id=p.id and l.subject_id in (a.id,a.lineage_id))
          or (l.action='waiting.change' and exists(select 1 from booking.waiting_list w where w.patient_id=p.id and w.id=l.subject_id))
        order by l.created_at desc,l.id limit 30
      ) v
    ));
  end if;
  return result;
end;
$$;

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration'
));

create table booking.patient_registration_commands (
  actor_id uuid not null references auth.users(id) on delete cascade,
  key uuid not null,
  payload_digest bytea not null,
  result jsonb not null,
  expires_at timestamptz not null,
  primary key (actor_id,key)
);
alter table booking.patient_registration_commands enable row level security;
revoke all on booking.patient_registration_commands from public,anon,authenticated,service_role;

create function booking_api.admin_patient_save(p_key uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p booking.patients;
  receipt booking.patient_registration_commands;
  actor uuid:=auth.uid();
  target uuid:=(p_data->>'id')::uuid;
  digest bytea:=sha256(convert_to(p_data::text,'UTF8'));
  data booking.patients;
  duplicates jsonb;
  result jsonb;
  now_at timestamptz:=clock_timestamp();
  today date:=(now_at at time zone 'America/Sao_Paulo')::date;
begin
  perform booking.agenda_scope('patients.read');
  perform booking.agenda_scope('patients.write');
  perform pg_advisory_xact_lock(1212,1);
  perform 1 from booking.admin_users u where u.user_id=actor for share;
  perform booking.agenda_scope('patients.read');
  perform booking.agenda_scope('patients.write');
  if (booking_api.admin_context()->>'profissionalId') is not null then
    raise exception using errcode='42501',message='patient_write_denied';
  end if;
  if p_key is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>4096 then
    raise exception using errcode='BK005',message='invalid_patient';
  end if;
  select * into receipt from booking.patient_registration_commands c
  where c.actor_id=actor and c.key=p_key and c.expires_at>now_at;
  if found then
    if receipt.payload_digest<>digest then raise exception using errcode='BK004',message='idempotency_conflict'; end if;
    return receipt.result;
  end if;
  if target is not null then
    select * into p from booking.patients where id=target and anonymized_at is null for update;
    if not found then raise exception using errcode='BK009',message='patient_unavailable'; end if;
    if p.updated_at is distinct from (p_data->>'version')::timestamptz then
      raise exception using errcode='BK010',message='stale_patient';
    end if;
  end if;

  data.full_name:=btrim(p_data->>'name');
  data.social_name:=nullif(btrim(p_data->>'socialName'),'');
  data.birth_date:=(p_data->>'birthDate')::date;
  data.cpf:=nullif(p_data->>'cpf','');
  data.phone:=p_data->>'phone';
  data.email:=nullif(lower(btrim(p_data->>'email')),'');
  data.address:=nullif(btrim(p_data->>'address'),'');
  data.postal_code:=nullif(p_data->>'postalCode','');
  data.guardian_name:=nullif(btrim(p_data->>'guardianName'),'');
  data.guardian_phone:=nullif(p_data->>'guardianPhone','');
  data.contact_preference:=p_data->>'contactPreference';
  data.administrative_notes:=nullif(btrim(p_data->>'administrativeNotes'),'');
  data.active:=(p_data->>'active')::boolean;
  if coalesce(length(data.full_name),0) not between 5 and 100 or strpos(data.full_name,' ')=0
    or data.phone is null or data.phone !~ '^\+55[1-9][0-9]{9,10}$'
    or data.birth_date is null or not isfinite(data.birth_date) or data.birth_date not between date '1900-01-01' and today
    or (data.birth_date>today-interval '18 years' and data.guardian_name is null)
    or (data.email is not null and (length(data.email)>180 or data.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'))
    or data.active is null or data.contact_preference is null then
    raise exception using errcode='BK005',message='invalid_patient';
  end if;

  if not coalesce((p_data->>'allowDuplicate')::boolean,false) then
    select coalesce(jsonb_agg(to_jsonb(d)),'[]'::jsonb) into duplicates from (
      select v.id,v.full_name as "name",v.social_name as "socialName",v.active,
        coalesce(data.cpf is not null and v.cpf=data.cpf,false) as "sameCpf"
      from booking.patients v
      where v.anonymized_at is null and v.id is distinct from target
        and (data.cpf is not null and v.cpf=data.cpf
          or v.phone=data.phone or data.email is not null and lower(v.email)=data.email
          or lower(v.full_name)=lower(data.full_name) and (v.birth_date is null or v.birth_date=data.birth_date))
      order by (data.cpf is not null and v.cpf=data.cpf) desc nulls last,v.active desc,v.id limit 10
    ) d;
    if jsonb_array_length(duplicates)>0 then
      return jsonb_build_object('state','duplicates','rows',duplicates);
    end if;
  end if;

  if target is null then
    insert into booking.patients(full_name,social_name,birth_date,cpf,phone,email,address,postal_code,guardian_name,
      guardian_phone,contact_preference,administrative_notes,active,registration_completed_at)
    values(data.full_name,data.social_name,data.birth_date,data.cpf,data.phone,data.email,data.address,data.postal_code,
      data.guardian_name,data.guardian_phone,data.contact_preference,data.administrative_notes,data.active,now_at)
    returning id into target;
  else
    update booking.patients set full_name=data.full_name,social_name=data.social_name,birth_date=data.birth_date,cpf=data.cpf,
      phone=data.phone,email=data.email,address=data.address,postal_code=data.postal_code,guardian_name=data.guardian_name,
      guardian_phone=data.guardian_phone,contact_preference=data.contact_preference,administrative_notes=data.administrative_notes,
      active=data.active,registration_completed_at=coalesce(p.registration_completed_at,now_at) where id=target;
  end if;
  result:=jsonb_build_object('state','saved','id',target);
  delete from booking.patient_registration_commands c where c.actor_id=actor and c.expires_at<=now_at;
  insert into booking.patient_registration_commands values(actor,p_key,digest,result,now_at+interval '24 hours');
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(actor,'patient.registration',target,gen_random_uuid(),'permitido',jsonb_build_object(
    'categoria','pacientes','operacao',case when p.id is null then 'patient-create' else 'patient-edit' end,
    'estadoAnterior',p.active,'estado',data.active));
  return result;
exception when unique_violation then
  raise exception using errcode='BK023',message='cpf_already_registered';
when data_exception or check_violation then
  raise exception using errcode='BK005',message='invalid_patient_fields';
end;
$$;

revoke all on function booking.valid_cpf(text),booking.clear_patient_registration(),booking.patient_visible(uuid,uuid),
  booking.link_active_patient(uuid) from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_context(),booking_api.admin_patient_list(text,text,integer),
  booking_api.admin_patient_profile(uuid),booking_api.admin_patient_save(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.admin_patient_list(text,text,integer),
  booking_api.admin_patient_profile(uuid),booking_api.admin_patient_save(uuid,jsonb) to authenticated;

-- Keep both operational paths on the existing command ledgers and reservation lock.
create or replace function booking.agenda_command_v134(p_key uuid,p_payload jsonb)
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
  if operation='create' and p_payload ? 'patientId' then
    perform booking.agenda_scope('patients.read');
    perform booking.agenda_scope('patients.link');
  end if;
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
    if p_payload ? 'patientId' then
      patient:=booking.link_active_patient((p_payload->>'patientId')::uuid);
    else
      if coalesce(length(trim(p_payload->>'name')),0) not between 5 and 100
        or strpos(trim(p_payload->>'name'),' ')=0 or coalesce(p_payload->>'phone','') !~ '^\+55[1-9][0-9]{9,10}$' then
        raise exception using errcode='BK006',message='invalid_contact';
      end if;
      insert into booking.patients (full_name,phone) values (trim(p_payload->>'name'),p_payload->>'phone') returning id into patient;
    end if;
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

create or replace function booking.change_waiting(p_payload jsonb)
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
      if p_payload ? 'patientId' then
        current_contact:=booking.link_active_patient((p_payload->>'patientId')::uuid);
      else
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
        if not exists(select 1 from booking.patients p where p.id=current_contact and p.active) then
          raise exception using errcode='BK009',message='patient_unavailable';
        end if;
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
    if not exists(select 1 from booking.patients where id=w.patient_id and anonymized_at is null and active) then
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
  if op='wait-create' and p_payload ? 'patientId' then
    perform booking.agenda_scope('patients.read');
    perform booking.agenda_scope('patients.link');
  end if;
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

create or replace function booking.waiting_fits(w booking.waiting_list, p_day date, p_starts timestamptz, p_ends timestamptz, p_professional uuid)
returns boolean language sql stable set search_path = '' as $$
  select p_day between w.date_from and w.date_through and extract(dow from p_day)::integer=any(w.weekdays)
    and (p_starts at time zone 'America/Sao_Paulo')::time >= w.time_from
    and (p_ends at time zone 'America/Sao_Paulo')::date=p_day
    and (p_ends at time zone 'America/Sao_Paulo')::time <= w.time_through
    and (w.flexible or w.professional_id=p_professional)
    and exists(select 1 from booking.patients p where p.id=w.patient_id and p.active and p.anonymized_at is null);
$$;
