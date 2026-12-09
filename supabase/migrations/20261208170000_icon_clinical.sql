-- Clinical records reuse the booking patient and consultation identifiers.
alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match',
  'patients.read','patients.write','patients.link','patients.history',
  'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum'
]);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v14;
revoke all on function booking.admin_context_v14() from public, anon, authenticated, service_role;
create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  base jsonb:=booking.admin_context_v14();
  allowed text[];
begin
  if base->>'estado' is distinct from 'autorizado' then return base; end if;
  if base->>'perfil' <> 'dentista' or base->>'profissionalId' is null then return base; end if;
  allowed:=array['clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum'];
  return jsonb_set(base,'{permissoes}',base->'permissoes' || coalesce((
    select jsonb_agg(item order by item) from booking.admin_users u cross join unnest(allowed) item
    where u.user_id=auth.uid() and item=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create table booking.clinical_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients(id),
  professional_id uuid not null references booking.professionals(id),
  appointment_id uuid references booking.appointments(id),
  author_id uuid not null references auth.users(id),
  parent_id uuid references booking.clinical_records(id),
  state text not null check (state in ('draft','final','addendum')),
  version integer not null default 1 check (version > 0),
  content jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((parent_id is not null) = (state = 'addendum'))
);
create index clinical_records_patient_professional on booking.clinical_records(patient_id, professional_id, created_at desc);

create table booking.clinical_record_versions (
  record_id uuid not null references booking.clinical_records(id),
  version integer not null,
  operation text not null,
  author_id uuid not null references auth.users(id),
  content jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key (record_id, version)
);

create table booking.clinical_anamneses (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients(id),
  professional_id uuid not null references booking.professionals(id),
  author_id uuid not null references auth.users(id),
  version integer not null check (version > 0),
  schema_version integer not null default 1 check (schema_version = 1),
  content jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (patient_id, professional_id, version)
);

create table booking.clinical_tooth_events (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references booking.clinical_records(id),
  author_id uuid not null references auth.users(id),
  tooth integer not null check (tooth between 11 and 48 and tooth%10 between 1 and 8
    or tooth between 51 and 85 and tooth%10 between 1 and 5),
  surfaces text[] not null,
  stage text not null check (stage in ('observed','planned','performed')),
  condition text not null check (condition in ('caries','restoration','missing','implant','prosthesis','endodontics','extraction')),
  notes text not null check (length(notes)<=400),
  created_at timestamptz not null default clock_timestamp(),
  check (surfaces <@ array['M','D','V','L','O','I']
    and (not ('O'=any(surfaces)) or tooth%10>=4)
    and (not ('I'=any(surfaces)) or tooth%10<=3)
    and (condition not in ('missing','implant','extraction') or cardinality(surfaces)=0))
);
create index clinical_tooth_events_record on booking.clinical_tooth_events(record_id,created_at desc);

create table booking.clinical_commands (
  actor_id uuid not null references auth.users(id),
  key uuid not null,
  digest bytea not null,
  result uuid not null,
  expires_at timestamptz not null,
  primary key (actor_id,key)
);

alter table booking.clinical_records enable row level security;
alter table booking.clinical_record_versions enable row level security;
alter table booking.clinical_anamneses enable row level security;
alter table booking.clinical_tooth_events enable row level security;
alter table booking.clinical_commands enable row level security;
revoke all on booking.clinical_records, booking.clinical_record_versions, booking.clinical_anamneses,
  booking.clinical_tooth_events, booking.clinical_commands from public,anon,authenticated,service_role;

create function booking.clinical_immutable()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception using errcode='BK022',message='clinical_history_immutable';
end;
$$;
create trigger clinical_no_delete before delete on booking.clinical_records
for each row execute function booking.clinical_immutable();
create trigger clinical_final_immutable before update on booking.clinical_records
for each row when (old.state <> 'draft') execute function booking.clinical_immutable();
create trigger clinical_revisions_immutable before update or delete on booking.clinical_record_versions
for each row execute function booking.clinical_immutable();
create trigger clinical_anamneses_immutable before update or delete on booking.clinical_anamneses
for each row execute function booking.clinical_immutable();
create trigger clinical_teeth_immutable before update or delete on booking.clinical_tooth_events
for each row execute function booking.clinical_immutable();

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read'
));

create function booking.clinical_scope(p_permission text,p_patient uuid default null)
returns uuid language plpgsql stable set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  staff uuid:=(scope->>'profissionalId')::uuid;
begin
  if scope->>'estado' is distinct from 'autorizado' or scope->>'perfil' is distinct from 'dentista'
    or staff is null or not coalesce((scope->'permissoes') ?& array['clinical.read',p_permission],false) then
    raise exception using errcode='42501',message='clinical_access_denied';
  end if;
  if p_patient is not null and not exists(
    select 1 from booking.appointments a join booking.patients p on p.id=a.patient_id
    where a.patient_id=p_patient and a.professional_id=staff and a.status in ('confirmado','concluido') and p.anonymized_at is null
  ) then raise exception using errcode='BK009',message='clinical_subject_unavailable'; end if;
  return staff;
end;
$$;

create function booking_api.admin_clinical_list(p_query text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare staff uuid:=booking.clinical_scope('clinical.read');
begin
  if p_query is null or length(p_query)>100 then raise exception using errcode='BK005',message='invalid_clinical_query'; end if;
  return coalesce((select jsonb_agg(to_jsonb(v)) from (
    select p.id, p.full_name as name, p.social_name as "socialName"
    from booking.patients p where p.anonymized_at is null
    and exists(select 1 from booking.appointments a where a.patient_id=p.id and a.professional_id=staff
      and a.status in ('confirmado','concluido'))
    and (p_query='' or strpos(lower(p.full_name),lower(p_query))>0
      or strpos(lower(p.social_name),lower(p_query))>0)
    order by p.full_name,p.id limit 50
  ) v),'[]'::jsonb);
end;
$$;

create function booking_api.admin_clinical_access(p_patient uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
  if p_patient is null then return false; end if;
  perform booking.clinical_scope('clinical.read',p_patient);
  return true;
exception when sqlstate 'BK009' or insufficient_privilege then
  return false;
end;
$$;

create function booking_api.admin_clinical_subject(p_appointment uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare
  staff uuid:=booking.clinical_scope('clinical.read');
  patient uuid;
begin
  select a.patient_id into patient from booking.appointments a
    where a.lineage_id=p_appointment and a.professional_id=staff and a.status in ('confirmado','concluido')
    order by a.starts_at desc limit 1;
  if patient is null then raise exception using errcode='BK009',message='clinical_subject_unavailable'; end if;
  perform booking.clinical_scope('clinical.read',patient);
  return patient;
end;
$$;

create function booking_api.admin_clinical_read(p_patient uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare staff uuid:=booking.clinical_scope('clinical.read',p_patient);
begin
  if p_patient is null then raise exception using errcode='BK005',message='invalid_clinical_subject'; end if;
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(auth.uid(),'clinical.read',p_patient,gen_random_uuid(),'permitido',jsonb_build_object('categoria','clinica'));
  return jsonb_build_object(
    'patient',(select jsonb_build_object('id',p.id,'name',p.full_name,'socialName',p.social_name) from booking.patients p where p.id=p_patient),
    'professional',(select display_name from booking.professionals where id=staff),
    'appointments',coalesce((select jsonb_agg(to_jsonb(v)) from (
      select a.id,a.lineage_id,a.starts_at,s.display_name as service from booking.appointments a
      join booking.services s on s.id=a.service_id
      where a.patient_id=p_patient and a.professional_id=staff and a.status in ('confirmado','concluido')
      order by a.starts_at desc,a.id
    ) v),'[]'::jsonb),
    'records',coalesce((select jsonb_agg(to_jsonb(v)) from (
      select r.id,r.appointment_id,r.author_id,r.parent_id,r.state,r.version,r.content,r.created_at,r.updated_at,
        (select jsonb_agg(to_jsonb(h) order by h.version desc) from (
          select version,operation,author_id,content,created_at
          from booking.clinical_record_versions where record_id=r.id
        ) h) as history
      from booking.clinical_records r where r.patient_id=p_patient and r.professional_id=staff
      order by r.created_at desc,r.id
    ) v),'[]'::jsonb),
    'anamneses',coalesce((select jsonb_agg(to_jsonb(v)) from (
      select id,version,schema_version,author_id,content,created_at from booking.clinical_anamneses
      where patient_id=p_patient and professional_id=staff order by version desc
    ) v),'[]'::jsonb),
    'teeth',coalesce((select jsonb_agg(to_jsonb(v)) from (
      select t.* from booking.clinical_tooth_events t join booking.clinical_records r on r.id=t.record_id
      where r.patient_id=p_patient and r.professional_id=staff order by t.created_at desc,t.id
    ) v),'[]'::jsonb)
  );
end;
$$;

create function booking.clinical_content_valid(p_content jsonb,p_keys text[],p_limit integer)
returns boolean language sql immutable set search_path='' as $$
  select case when jsonb_typeof(p_content)='object' then
    p_content ?& p_keys and not exists(
      select 1 from jsonb_each(p_content) as item(field,value)
      where not (field=any(p_keys)) or jsonb_typeof(value)<>'string'
        or length(value#>>'{}')>p_limit
    ) else false end;
$$;

create function booking_api.admin_clinical_write(p_patient uuid,p_key uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  op text:=p_data->>'op';
  permitted text:=case op when 'edit' then 'clinical.draft.edit' when 'finalize' then 'clinical.finalize'
    when 'addendum' then 'clinical.addendum' else 'clinical.create' end;
  staff uuid;
  digest bytea;
  saved booking.clinical_commands;
  encounter uuid;
  record_id uuid;
  prior booking.clinical_records;
  next_record booking.clinical_records;
  prior_version integer;
  body jsonb:=p_data->'content';
  result uuid;
  surfaces text[];
  tooth_number integer;
  required_fields text[]:=array['complaint','history','assessment','diagnoses','procedures','evolution','observations'];
  questionnaire text[]:=array['health','allergies','medications','cardiovascular','diabetes','hypertension','coagulation',
    'surgeries','dental','habits','pregnancy','notes'];
begin
  perform booking.clinical_scope(permitted,p_patient);
  if p_patient is null or p_key is null or p_data is null or jsonb_typeof(p_data)<>'object'
    or op is null or op not in ('create','edit','finalize','addendum','anamnesis','tooth')
    or octet_length(p_data::text)>51000 then raise exception using errcode='BK005',message='invalid_clinical_fields'; end if;
  -- Lock grants and tie receipts to this actor, and serialize revisions for the patient.
  perform 1 from booking.admin_users where user_id=actor for share;
  perform pg_advisory_xact_lock(1501,hashtext(actor::text));
  perform pg_advisory_xact_lock(1502,hashtext(p_patient::text));
  staff:=booking.clinical_scope(permitted,p_patient);
  perform 1 from booking.professionals where id=staff and active for share;
  if not found then raise exception using errcode='42501',message='clinical_access_denied'; end if;
  perform 1 from booking.patients where id=p_patient and anonymized_at is null for share;
  if not found then raise exception using errcode='BK009',message='clinical_subject_unavailable'; end if;
  perform 1 from booking.appointments
    where patient_id=p_patient and professional_id=staff and status in ('confirmado','concluido')
    order by id limit 1 for share;
  if not found then raise exception using errcode='BK009',message='clinical_subject_unavailable'; end if;
  digest:=sha256(convert_to(p_patient::text||p_data::text,'UTF8'));
  delete from booking.clinical_commands where actor_id=actor and expires_at<=now();
  select * into saved from booking.clinical_commands where actor_id=actor and key=p_key;
  if found then
    if saved.digest<>digest then raise exception using errcode='BK004',message='clinical_request_conflict'; end if;
    return saved.result;
  end if;

  if op in ('edit','finalize','addendum','tooth') then
    select * into prior from booking.clinical_records where id=(p_data->>'record')::uuid
      and patient_id=p_patient and professional_id=staff for update;
    if not found then raise exception using errcode='BK009',message='clinical_record_unavailable'; end if;
    record_id:=prior.id;
  end if;

  if op in ('create','edit') then
    if not booking.clinical_content_valid(body,required_fields,1600) then
      raise exception using errcode='BK005',message='invalid_clinical_fields'; end if;
    if nullif(p_data->>'appointment','') is not null then
      select id into encounter from booking.appointments
        where id=(p_data->>'appointment')::uuid and patient_id=p_patient and professional_id=staff
        and status in ('confirmado','concluido') for share;
      if not found then raise exception using errcode='BK009',message='clinical_appointment_unavailable'; end if;
    end if;
  end if;

  if op='create' then
    insert into booking.clinical_records(patient_id,professional_id,appointment_id,author_id,state,content)
      values(p_patient,staff,encounter,actor,'draft',body) returning * into next_record;
  elsif op in ('edit','finalize') then
    if prior.state<>'draft' or prior.version is distinct from (p_data->>'version')::integer then
      raise exception using errcode='BK010',message='clinical_revision_conflict'; end if;
    if op='finalize' and (not exists(select 1 from jsonb_each_text(prior.content) where length(btrim(value))>0)
      or prior.appointment_id is not null and not exists(select 1 from booking.appointments
        where id=prior.appointment_id and patient_id=p_patient and professional_id=staff and status in ('confirmado','concluido')
        for share)) then
      raise exception using errcode='BK005',message='clinical_finalization_unavailable'; end if;
    update booking.clinical_records set
      content=case when op='edit' then body else prior.content end,
      appointment_id=case when op='edit' then encounter else prior.appointment_id end,
      state=case when op='edit' then 'draft' else 'final' end,
      version=prior.version+1,updated_at=clock_timestamp() where id=record_id returning * into next_record;
  elsif op='addendum' then
    if prior.state<>'final' or not booking.clinical_content_valid(body,array['reason','text'],1600)
      or length(btrim(body->>'reason'))=0 or length(btrim(body->>'text'))=0 then
      raise exception using errcode='BK005',message='invalid_clinical_addendum'; end if;
    insert into booking.clinical_records(patient_id,professional_id,appointment_id,author_id,parent_id,state,content)
      values(p_patient,staff,prior.appointment_id,actor,prior.id,'addendum',body) returning * into next_record;
  elsif op='anamnesis' then
    if jsonb_typeof(body) is distinct from 'object' or not (body ?& questionnaire)
      or exists(select 1 from jsonb_each(body) item where not (item.key=any(questionnaire))
        or not booking.clinical_content_valid(item.value,array['answer','detail'],500)
        or item.value->>'answer' not in ('sim','nao','nao-informado','nao-aplicavel')) then
      raise exception using errcode='BK005',message='invalid_clinical_anamnesis'; end if;
    select coalesce(max(version),0) into prior_version from booking.clinical_anamneses
      where patient_id=p_patient and professional_id=staff;
    if prior_version is distinct from (p_data->>'version')::integer then
      raise exception using errcode='BK010',message='clinical_revision_conflict'; end if;
    insert into booking.clinical_anamneses(patient_id,professional_id,author_id,version,content)
      values(p_patient,staff,actor,prior_version+1,body) returning id into result;
  else
    if prior.state='addendum' or jsonb_typeof(p_data->'surfaces') is distinct from 'array'
      or jsonb_typeof(p_data->'notes') is distinct from 'string' then
      raise exception using errcode='BK005',message='invalid_clinical_tooth'; end if;
    tooth_number:=(p_data->>'tooth')::integer;
    select array(select distinct value from jsonb_array_elements_text(p_data->'surfaces') as x(value) order by value) into surfaces;
    if array_position(surfaces,null) is not null then raise exception using errcode='BK005',message='invalid_clinical_tooth'; end if;
    insert into booking.clinical_tooth_events(record_id,author_id,tooth,surfaces,stage,condition,notes)
      values(record_id,actor,tooth_number,surfaces,p_data->>'stage',p_data->>'condition',p_data->>'notes') returning id into result;
  end if;

  if next_record.id is not null then
    result:=next_record.id;
    insert into booking.clinical_record_versions(record_id,version,operation,author_id,content)
      values(result,next_record.version,op,actor,jsonb_build_object('fields',next_record.content,
        'appointment',next_record.appointment_id,'state',next_record.state));
  end if;
  insert into booking.clinical_commands values(actor,p_key,digest,result,now()+interval '24 hours');
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(actor,'clinical.change',p_patient,gen_random_uuid(),'permitido',
      jsonb_build_object('categoria','clinica','operacao',op,'referencia',result));
  return result;
exception when data_exception or not_null_violation or check_violation then
  raise exception using errcode='BK005',message='invalid_clinical_fields';
end;
$$;

grant execute on function booking_api.admin_context(),booking_api.admin_clinical_list(text),
  booking_api.admin_clinical_access(uuid),booking_api.admin_clinical_subject(uuid),booking_api.admin_clinical_read(uuid),
  booking_api.admin_clinical_write(uuid,uuid,jsonb) to authenticated;
