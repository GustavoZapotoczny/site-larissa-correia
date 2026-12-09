-- Guard clinical facts at the database boundary, including direct RPC callers.
create function booking.clinical_encounter_is_future(p_id uuid)
returns boolean language sql volatile set search_path='' as $$
  select exists (
    select 1 from booking.appointments a left join booking.reception_journeys j on j.appointment_id=a.id
    where a.id=p_id and a.starts_at>clock_timestamp() and (j.started_at is null or j.started_at>clock_timestamp())
  );
$$;
create function booking.guard_clinical_encounter()
returns trigger language plpgsql set search_path='' as $$
begin
  if booking.clinical_encounter_is_future(new.appointment_id) and (
    new.state='final' or exists(select 1 from booking.clinical_tooth_events t
      where t.record_id=new.id and t.stage in ('observed','performed'))
  ) then raise exception using errcode='BK008',message='clinical_encounter_not_started'; end if;
  return new;
end;
$$;
create trigger clinical_encounter_guard before insert or update on booking.clinical_records
for each row execute function booking.guard_clinical_encounter();

create function booking.guard_clinical_tooth_history()
returns trigger language plpgsql set search_path='' as $$
declare r booking.clinical_records;
begin
  select * into r from booking.clinical_records where id=new.record_id for update;
  if r.state<>'draft' then raise exception using errcode='BK022',message='clinical_history_immutable'; end if;
  if new.stage in ('observed','performed') and booking.clinical_encounter_is_future(r.appointment_id) then
    raise exception using errcode='BK008',message='clinical_encounter_not_started'; end if;
  return new;
end;
$$;
create trigger clinical_tooth_append_draft before insert on booking.clinical_tooth_events
for each row execute function booking.guard_clinical_tooth_history();

alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match',
  'patients.read','patients.write','patients.link','patients.history',
  'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum',
  'documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel'
]);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v15;
revoke all on function booking.admin_context_v15() from public,anon,authenticated,service_role;
create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v15();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'dentista' then array['documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel']
    when 'recepcao' then array['documents.attendance','documents.write','documents.finalize','documents.cancel']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(grant_name order by grant_name) from booking.admin_users u cross join unnest(allowed) grant_name
    where u.user_id=auth.uid() and grant_name=any(u.permissions)
    and (grant_name<>'documents.clinical' or scope->'permissoes' ? 'clinical.read')
  ),'[]'::jsonb));
end;
$$;

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document'
));

create table booking.clinical_documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('prescription','certificate','attendance')),
  patient_id uuid not null references booking.patients(id),
  professional_id uuid not null references booking.professionals(id),
  appointment_id uuid not null references booking.appointments(id),
  record_id uuid references booking.clinical_records(id),
  replaces_id uuid unique references booking.clinical_documents(id),
  author_id uuid not null references auth.users(id),
  state text not null default 'draft' check (state in ('draft','final','cancelled')),
  version integer not null default 1 check (version>0),
  content jsonb not null,
  facts jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  issued_at timestamptz,
  check ((kind='attendance')=(record_id is null)),
  check ((state='draft')=(issued_at is null))
);
create index clinical_documents_history on booking.clinical_documents(professional_id,created_at desc,id);
create table booking.clinical_document_versions (
  document_id uuid not null references booking.clinical_documents(id),
  version integer not null,
  author_id uuid not null references auth.users(id),
  operation text not null check (operation in ('create','revise','finalize','cancel','replace')),
  reason text,
  snapshot jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(document_id,version)
);
alter table booking.clinical_documents enable row level security;
alter table booking.clinical_document_versions enable row level security;
revoke all on booking.clinical_documents,booking.clinical_document_versions from public,anon,authenticated,service_role;
create trigger clinical_document_no_delete before delete on booking.clinical_documents
for each row execute function booking.clinical_immutable();
create trigger clinical_document_versions_immutable before update or delete on booking.clinical_document_versions
for each row execute function booking.clinical_immutable();

create function booking.guard_issued_document()
returns trigger language plpgsql set search_path='' as $$
begin
  if old.state<>'final' or new.state<>'cancelled' or new.version<>old.version+1
    or (to_jsonb(new)-'state'-'version') is distinct from (to_jsonb(old)-'state'-'version') then
    raise exception using errcode='BK022',message='document_immutable';
  end if;
  return new;
end;
$$;
create trigger clinical_document_immutable before update on booking.clinical_documents
for each row when (old.state<>'draft') execute function booking.guard_issued_document();

create function booking.document_permitted(p_scope jsonb,p_kind text,p_professional uuid,p_action text default null)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(p_scope->>'estado'='autorizado'
    and case when p_kind='attendance' then p_scope->'permissoes' ? 'documents.attendance'
      else p_kind in ('prescription','certificate') and p_scope->'permissoes' ? 'documents.clinical' end
    and (p_scope->>'perfil'='recepcao' and p_kind='attendance'
      or p_scope->>'perfil'='dentista' and p_professional=(p_scope->>'profissionalId')::uuid)
    and (p_action is null or p_scope->'permissoes' ? p_action),false);
$$;

create function booking.document_payload_valid(p_kind text,p_content jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; field text;
begin
  if p_kind='attendance' then return coalesce(p_content='{}'::jsonb,false); end if;
  if p_kind='certificate' then
    return booking.clinical_content_valid(p_content,array['leave','notes'],2000)
      and length(btrim(p_content->>'leave')) between 1 and 300;
  end if;
  if not booking.clinical_content_valid(p_content-'medications',array['notes'],2000)
    or jsonb_typeof(p_content->'medications') is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_content->'medications') not between 1 and 16 then return false; end if;
  for item in select value from jsonb_array_elements(p_content->'medications') loop
    if not booking.clinical_content_valid(item,array['name','strength','presentation','instructions','route','duration','quantity'],400)
      then return false; end if;
    foreach field in array array['name','strength','presentation','instructions','route','duration','quantity'] loop
      if length(btrim(item->>field))=0 then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

create function booking.document_facts(p_kind text,p_appointment uuid,p_record uuid)
returns jsonb language plpgsql volatile set search_path='' as $$
declare a booking.appointments; j booking.reception_journeys; patient text; professional text; reference timestamptz;
begin
  select * into a from booking.appointments where id=p_appointment for share;
  if not found or a.status not in ('confirmado','concluido') then
    raise exception using errcode='BK009',message='document_encounter_unavailable'; end if;
  select p.full_name into patient from booking.patients p where p.id=a.patient_id and p.anonymized_at is null for share;
  select f.display_name into professional from booking.professionals f where f.id=a.professional_id and f.active for share;
  if patient is null or professional is null then raise exception using errcode='BK009',message='document_encounter_unavailable'; end if;
  select * into j from booking.reception_journeys where appointment_id=a.id and professional_id=a.professional_id for share;

  if p_kind='attendance' then
    if p_record is not null or j.arrived_at is null or j.left_at is null or j.left_at<j.arrived_at
      or j.left_at>clock_timestamp() then raise exception using errcode='BK008',message='attendance_journey_incomplete'; end if;
    return jsonb_build_object('patient',patient,'professional',professional,'visitDate',
      (j.arrived_at at time zone 'America/Sao_Paulo')::date,'arrival',j.arrived_at,'departure',j.left_at,
      'seconds',trunc(extract(epoch from (j.left_at-j.arrived_at))));
  end if;

  if not exists(select 1 from booking.clinical_records r where r.id=p_record and r.patient_id=a.patient_id
    and r.professional_id=a.professional_id and r.appointment_id=a.id and r.state='final') then
    raise exception using errcode='BK009',message='document_record_unavailable'; end if;
  reference:=j.started_at;
  if reference is null or reference>clock_timestamp() then
    raise exception using errcode='BK008',message='clinical_encounter_not_started'; end if;
  return jsonb_build_object('patient',patient,'professional',professional,'visitDate',
    (reference at time zone 'America/Sao_Paulo')::date);
end;
$$;

create function booking.document_snapshot(d booking.clinical_documents)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('id',d.id,'kind',d.kind,'state',d.state,'version',d.version,'facts',d.facts,
    'content',d.content,'issuedAt',d.issued_at,'replaces',d.replaces_id);
$$;

create function booking.document_assert_portal(p_scope jsonb)
returns void language plpgsql immutable set search_path='' as $$
begin
  if not coalesce(p_scope->>'estado'='autorizado' and p_scope->'permissoes' ?| array['documents.clinical','documents.attendance'],false) then
    raise exception using errcode='42501',message='document_access_denied';
  end if;
end;
$$;

create function booking_api.admin_documents_list(p_filters jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  filter_patient text:=coalesce(p_filters->>'patient','');
  filter_professional text:=coalesce(p_filters->>'professional','');
  filter_kind text:=coalesce(p_filters->>'kind','');
  filter_state text:=coalesce(p_filters->>'state','');
  filter_date date:=(nullif(p_filters->>'date',''))::date;
  filter_page integer:=coalesce((p_filters->>'page')::integer,0);
begin
  perform booking.document_assert_portal(scope);
  if length(filter_patient)>100 or length(filter_professional)>100 or filter_page not between 0 and 100
    or filter_kind not in ('','prescription','certificate','attendance') or filter_state not in ('','draft','final','cancelled') then
    raise exception using errcode='BK005',message='invalid_document_filters'; end if;
  return (
    with results as (
      select d.id,d.kind,d.state,d.version,d.facts->>'patient' as patient,d.facts->>'professional' as professional,
        coalesce(d.issued_at,d.created_at) as date
      from booking.clinical_documents d join booking.patients p on p.id=d.patient_id and p.anonymized_at is null
      where booking.document_permitted(scope,d.kind,d.professional_id)
        and (d.kind='attendance' or exists(select 1 from booking.appointments a
          where a.patient_id=d.patient_id and a.professional_id=d.professional_id and a.status in ('confirmado','concluido')))
        and (filter_kind='' or d.kind=filter_kind) and (filter_state='' or d.state=filter_state)
        and strpos(lower(d.facts->>'patient'),lower(filter_patient))>0
        and strpos(lower(d.facts->>'professional'),lower(filter_professional))>0
        and (filter_date is null or (coalesce(d.issued_at,d.created_at) at time zone 'America/Sao_Paulo')::date=filter_date)
      order by coalesce(d.issued_at,d.created_at) desc,d.id offset filter_page*25 limit 26
    ) select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(v) order by v.date desc,v.id)
      from (select * from results order by date desc,id limit 25) v),'[]'::jsonb),'more',(select count(*)>25 from results))
  );
exception when data_exception then raise exception using errcode='BK005',message='invalid_document_filters';
end;
$$;

create function booking_api.admin_documents_encounters(p_kind text,p_query text,p_lineage uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare scope jsonb:=booking_api.admin_context();
begin
  perform booking.document_assert_portal(scope);
  if p_kind not in ('attendance','prescription','certificate') or p_kind is null
    or p_query is null or length(p_query)>100 then raise exception using errcode='BK005',message='invalid_document_filters'; end if;
  return coalesce((select jsonb_agg(to_jsonb(v) order by v."visitAt" desc,v.appointment) from (
    select a.id as appointment,p.full_name as patient,f.display_name as professional,j.arrived_at as "visitAt",
      case when p_kind='attendance' then '[]'::jsonb else coalesce((
        select jsonb_agg(jsonb_build_object('id',r.id,'date',r.updated_at) order by r.updated_at desc)
        from booking.clinical_records r where r.appointment_id=a.id and r.patient_id=a.patient_id
          and r.professional_id=a.professional_id and r.state='final'),'[]'::jsonb) end as records
    from booking.appointments a
    join booking.patients p on p.id=a.patient_id and p.anonymized_at is null
    join booking.professionals f on f.id=a.professional_id and f.active
    join booking.reception_journeys j on j.appointment_id=a.id and j.professional_id=a.professional_id
    where booking.document_permitted(scope,p_kind,a.professional_id,'documents.write')
      and a.status in ('confirmado','concluido')
      and (p_lineage is null or a.lineage_id=p_lineage)
      and strpos(lower(p.full_name),lower(p_query))>0
      and (p_kind='attendance' and j.left_at>=j.arrived_at and j.left_at<=statement_timestamp()
        or p_kind<>'attendance' and j.started_at<=statement_timestamp()
        and exists(select 1 from booking.clinical_records r where r.appointment_id=a.id and r.patient_id=a.patient_id
          and r.professional_id=a.professional_id and r.state='final'))
    order by j.arrived_at desc,a.id limit 25) v),'[]'::jsonb);
end;
$$;

create function booking_api.admin_document_read(p_id uuid,p_version integer default null,p_pdf boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  d booking.clinical_documents;
  viewed jsonb;
begin
  perform booking.document_assert_portal(scope);
  select * into d from booking.clinical_documents where id=p_id;
  if not found or not booking.document_permitted(scope,d.kind,d.professional_id)
    or not exists(select 1 from booking.patients p where p.id=d.patient_id and p.anonymized_at is null) then
    raise exception using errcode='BK009',message='document_unavailable'; end if;
  if d.kind<>'attendance' then perform booking.clinical_scope('clinical.read',d.patient_id); end if;
  if p_version is null then viewed:=booking.document_snapshot(d);
  else select v.snapshot into viewed from booking.clinical_document_versions v where v.document_id=d.id and v.version=p_version; end if;
  if viewed is null then raise exception using errcode='BK009',message='document_unavailable'; end if;
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(auth.uid(),'clinical.document',d.id,gen_random_uuid(),'permitido',
      jsonb_build_object('categoria','documentos','operacao',case when p_pdf then 'pdf' else 'view' end,'version',viewed->'version'));
  return jsonb_build_object('document',viewed,'current',d.state,
    'successor',(select c.id from booking.clinical_documents c where c.replaces_id=d.id),
    'substituted',exists(select 1 from booking.clinical_documents c where c.replaces_id=d.id and c.state='final'),
    'history',(select jsonb_agg(jsonb_build_object('version',v.version,'operation',v.operation,'reason',v.reason,
      'actor',v.author_id,'date',v.created_at) order by v.version desc) from booking.clinical_document_versions v where v.document_id=d.id));
end;
$$;

create function booking_api.admin_document_write(p_key uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  required_grant text:=case op when 'finalize' then 'documents.finalize' when 'cancel' then 'documents.cancel' else 'documents.write' end;
  kind text:=p_data->>'kind';
  encounter uuid:=(p_data->>'appointment')::uuid;
  record_ref uuid:=(p_data->>'record')::uuid;
  body jsonb:=p_data->'content';
  reason text:=nullif(btrim(p_data->>'reason'),'');
  d booking.clinical_documents;
  prior booking.clinical_documents;
  a booking.appointments;
  next_facts jsonb;
  digest bytea;
  receipt booking.clinical_commands;
begin
  perform booking.document_assert_portal(scope);
  if p_key is null or p_data is null or op is null or op not in ('create','revise','finalize','cancel','replace')
    or octet_length(p_data::text)>49000 then raise exception using errcode='BK005',message='invalid_document_fields'; end if;
  perform 1 from booking.admin_users where user_id=actor for share;
  perform pg_advisory_xact_lock(1501,hashtext(actor::text));
  scope:=booking_api.admin_context();
  if op<>'create' then
    select * into prior from booking.clinical_documents where id=(p_data->>'id')::uuid for update;
    if not found then raise exception using errcode='BK009',message='document_unavailable'; end if;
    kind:=prior.kind; encounter:=prior.appointment_id; record_ref:=prior.record_id;
  end if;
  -- Lock the appointment before its journey, as in Reception Pro's corrections.
  select * into a from booking.appointments where id=encounter for share;
  if not found or not booking.document_permitted(scope,kind,a.professional_id,required_grant) then
    raise exception using errcode='42501',message='document_access_denied'; end if;
  perform 1 from booking.reception_journeys where appointment_id=encounter for share;
  perform 1 from booking.patients where id=a.patient_id and anonymized_at is null for share;
  if not found then raise exception using errcode='BK009',message='document_unavailable'; end if;
  if kind<>'attendance' then perform booking.clinical_scope('clinical.read',a.patient_id); end if;
  digest:=sha256(convert_to('clinical-document:'||p_data::text,'UTF8'));
  delete from booking.clinical_commands where actor_id=actor and expires_at<=now();
  select * into receipt from booking.clinical_commands where actor_id=actor and key=p_key;
  if found then
    if receipt.digest<>digest then raise exception using errcode='BK004',message='document_request_conflict'; end if;
    return receipt.result;
  end if;
  if op<>'create' and prior.version is distinct from (p_data->>'version')::integer then
    raise exception using errcode='BK010',message='document_revision_conflict'; end if;
  if op in ('cancel','replace') and (reason is null or length(reason)>500) then
    raise exception using errcode='BK005',message='document_reason_required'; end if;

  if op='cancel' then
    if prior.state<>'final' then raise exception using errcode='BK022',message='document_immutable'; end if;
    update booking.clinical_documents set state='cancelled',version=version+1 where id=prior.id returning * into d;
  elsif op='finalize' then
    if prior.state<>'draft' then raise exception using errcode='BK022',message='document_immutable'; end if;
    next_facts:=booking.document_facts(kind,encounter,record_ref);
    if next_facts is distinct from prior.facts then raise exception using errcode='BK010',message='document_facts_changed'; end if;
    update booking.clinical_documents set state='final',issued_at=clock_timestamp(),version=version+1 where id=prior.id returning * into d;
  else
    if op='revise' and prior.state<>'draft' or op='replace' and prior.state not in ('final','cancelled') then
      raise exception using errcode='BK022',message='document_immutable'; end if;
    if not booking.document_payload_valid(kind,body) then raise exception using errcode='BK005',message='invalid_document_fields'; end if;
    next_facts:=booking.document_facts(kind,encounter,record_ref);
    if op='revise' then
      update booking.clinical_documents set content=body,facts=next_facts,version=version+1
        where id=prior.id returning * into d;
    else
      insert into booking.clinical_documents(kind,patient_id,professional_id,appointment_id,record_id,replaces_id,author_id,content,facts)
        values(kind,a.patient_id,a.professional_id,encounter,record_ref,prior.id,actor,body,next_facts) returning * into d;
    end if;
  end if;

  insert into booking.clinical_document_versions(document_id,version,author_id,operation,reason,snapshot)
    values(d.id,d.version,actor,op,case when op in ('replace','cancel') then reason end,booking.document_snapshot(d));
  insert into booking.clinical_commands values(actor,p_key,digest,d.id,now()+interval '24 hours');
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(actor,'clinical.document',d.id,gen_random_uuid(),'permitido',
      jsonb_build_object('categoria','documentos','operacao',op,'kind',d.kind,'version',d.version));
  return d.id;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='invalid_document_fields';
when unique_violation then raise exception using errcode='BK010',message='document_substitution_conflict';
end;
$$;

grant execute on function booking_api.admin_context(),booking_api.admin_documents_list(jsonb),
  booking_api.admin_documents_encounters(text,text,uuid),booking_api.admin_document_read(uuid,integer,boolean),
  booking_api.admin_document_write(uuid,jsonb) to authenticated;
