alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.unblock','agenda.status','agenda.reschedule','agenda.blocks','patients.anonymize',
  'admin.access','admin.settings','admin.audit','admin.finance',
  'admin.plan.operations','admin.plan.clinical','admin.plan.documents','admin.plan.support','admin.plan.intelligence',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match',
  'patients.read','patients.write','patients.link','patients.history',
  'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum',
  'documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel',
  'procedures.write','plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel',
  'finance.read','finance.receivables','finance.create','finance.receive','finance.pay',
  'finance.adjust','finance.reverse','finance.cancel','finance.manage',
  'controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export',
  'inventory.read','inventory.manage','inventory.purchase','inventory.receive','inventory.consume','inventory.adjust','inventory.payable',
  'lab.read','lab.manage','lab.request','lab.operate','lab.receive','lab.inspect','lab.install','lab.finance','lab.schedule',
  'crm.read','crm.write','crm.assign','crm.values','crm.care','crm.privacy','crm.campaign'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change','inventory.change','lab.change','crm.change'
));

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v20;
revoke all on function booking.admin_context_v20() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v20();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'administrador' then array['crm.read','crm.write','crm.assign','crm.values','crm.privacy','crm.campaign']
    when 'recepcao' then array['crm.read','crm.write','crm.values','crm.privacy']
    when 'dentista' then array['crm.read','crm.care']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions) and scope->'permissoes' ? 'patients.read'
      and (scope->>'perfil'<>'dentista' or scope->'permissoes' ? 'clinical.read')
  ),'[]'::jsonb));
end;
$$;
revoke all on function booking_api.admin_context() from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context() to authenticated;

create type booking.crm_stage as enum ('new','contacted','scheduled','evaluated','presented','negotiation','converted','lost');
create type booking.crm_source as enum ('website','instagram','whatsapp','phone','referral','other');
create type booking.crm_channel as enum ('website','instagram','whatsapp','phone','email','sms','in_person','other');
create type booking.crm_priority as enum ('normal','high','urgent');

-- Identity is either the canonical patient or a temporary lead-only contact.
create table booking.crm_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 3 and 100),
  phone text check(phone ~ '^\+55[1-9][0-9]{9,10}$'),
  email text check(length(email)<=180 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  check(phone is not null or email is not null)
);
create unique index crm_contact_phone on booking.crm_contacts(phone) where phone is not null;
create unique index crm_contact_email on booking.crm_contacts(email) where email is not null;

create table booking.crm_opportunities (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid references booking.patients,
  contact_id uuid references booking.crm_contacts,
  appointment_root uuid unique references booking.appointments,
  budget_id uuid unique references booking.treatment_budgets,
  owner uuid not null references booking.admin_users(user_id),
  origin booking.crm_source not null,
  channel booking.crm_channel not null,
  interest text not null check(length(interest) between 2 and 160),
  priority booking.crm_priority not null default 'normal',
  next_action text check(length(next_action)<=160),
  estimate bigint check(estimate between 0 and 10000000000),
  stage booking.crm_stage not null default 'new',
  version int not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(patient_id,contact_id)=1)
);
create unique index crm_open_patient on booking.crm_opportunities(patient_id) where stage not in ('lost','converted');
create unique index crm_open_contact on booking.crm_opportunities(contact_id) where stage not in ('lost','converted');
create index crm_opportunities_pipe on booking.crm_opportunities(owner,stage,updated_at desc,id);

create table booking.crm_history (
  opportunity_id uuid not null references booking.crm_opportunities,
  version int not null,
  operation text not null check(operation in ('create','edit','identity','move','link')),
  stage booking.crm_stage not null,
  actor uuid not null references booking.admin_users(user_id),
  owner uuid not null references booking.admin_users(user_id),
  reason text check(length(reason)<=300),
  snapshot jsonb not null,
  happened_at timestamptz not null default clock_timestamp(),
  primary key(opportunity_id,version)
);
create index crm_history_stage on booking.crm_history(stage,happened_at,opportunity_id);

create table booking.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references booking.crm_opportunities,
  owner uuid not null references booking.admin_users(user_id),
  kind text not null check(kind in ('contact','budget','no_show','care','reactivation')),
  purpose text not null check(purpose in ('relationship','care','promotion')),
  appointment_id uuid references booking.appointments,
  channel booking.crm_channel,
  title text not null check(length(title) between 2 and 120),
  due_on date not null check(isfinite(due_on)),
  remind_on date not null check(isfinite(remind_on) and remind_on<=due_on),
  priority booking.crm_priority not null,
  state text not null default 'open' check(state in ('open','done','cancelled')),
  version int not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  check((kind='care')=(purpose='care')),
  check((purpose='promotion')=(kind='reactivation')),
  check(purpose<>'promotion' or (channel is not null and channel in ('whatsapp','email','sms')))
);
create index crm_task_due on booking.crm_tasks(owner,state,due_on,id);
create table booking.crm_task_history (
  task_id uuid references booking.crm_tasks,
  version int not null,
  state text not null,
  actor uuid not null references booking.admin_users(user_id),
  detail text check(length(detail)<=300),
  due_on date not null,
  remind_on date not null,
  priority booking.crm_priority not null,
  happened_at timestamptz not null default clock_timestamp(),
  primary key(task_id,version)
);
create table booking.crm_interactions (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references booking.crm_opportunities,
  task_id uuid references booking.crm_tasks,
  actor uuid not null references booking.admin_users(user_id),
  channel booking.crm_channel not null,
  purpose text not null check(purpose in ('relationship','care','promotion')),
  outcome text not null check(outcome in ('reached','unanswered','declined','requested_return')),
  happened_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp()
);
create index crm_interactions_history on booking.crm_interactions(opportunity_id,happened_at desc,id);

create table booking.crm_preferences (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients,
  channel booking.crm_channel,
  action text not null check(action in ('consent','revoke','block','unblock')),
  legal_basis text not null check(legal_basis in ('consent','data_subject_request')),
  source_note text not null check(length(source_note) between 3 and 160),
  actor uuid not null references booking.admin_users(user_id),
  recorded_at timestamptz not null default clock_timestamp(),
  check((action in ('consent','revoke') and channel is not null and channel in ('whatsapp','email','sms')) or
    (action in ('block','unblock') and channel is null)),
  check((action='consent')=(legal_basis='consent'))
);
create index crm_preferences_latest on booking.crm_preferences(patient_id,channel,recorded_at desc,id);

create table booking.crm_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 3 and 100),
  purpose text not null check(length(purpose) between 3 and 160),
  legal_basis text not null check(legal_basis='consent'),
  channel booking.crm_channel not null check(channel in ('whatsapp','email','sms')),
  origin booking.crm_source,
  template text not null check(length(template) between 3 and 1600),
  state text not null check(state in ('draft','planned','archived')),
  version int not null default 1
);
create table booking.crm_campaign_history (
  campaign_id uuid references booking.crm_campaigns,
  version int not null,
  snapshot jsonb not null,
  actor uuid not null references booking.admin_users(user_id),
  happened_at timestamptz not null default clock_timestamp(),
  primary key(campaign_id,version)
);
create table booking.crm_commands (
  actor uuid references booking.admin_users(user_id),
  key uuid,
  fingerprint text not null,
  result jsonb not null,
  primary key(actor,key)
);
do $$
declare obj text;
begin
  foreach obj in array array['crm_contacts','crm_opportunities','crm_history','crm_tasks','crm_task_history',
    'crm_interactions','crm_preferences','crm_campaigns','crm_campaign_history','crm_commands'] loop
    execute format('alter table booking.%I enable row level security',obj);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',obj);
  end loop;
  foreach obj in array array['crm_history','crm_task_history','crm_interactions','crm_preferences','crm_campaign_history','crm_commands'] loop
    execute format('create trigger %I before update or delete on booking.%I for each row execute function booking.clinical_immutable()',obj||'_immutable',obj);
  end loop;
end;
$$;

create function booking.crm_visible(p_scope jsonb,p_owner uuid,p_patient uuid) returns boolean
language sql stable set search_path='' as $$
  select (p_scope->>'perfil' in ('administrador','dentista') or p_owner=auth.uid()) and
    (p_patient is null or booking.treatment_active_patient(p_patient)) and
    (p_scope->>'perfil'<>'dentista' or exists(
      select 1 from booking.appointments a where a.patient_id=p_patient and a.professional_id=(p_scope->>'profissionalId')::uuid
        and a.status in ('confirmado','concluido')));
$$;

create function booking.crm_latest_preference(p_patient uuid,p_channel booking.crm_channel) returns text
language sql stable set search_path='' as $$
  select action from booking.crm_preferences e where e.patient_id=p_patient and e.channel is not distinct from p_channel
  order by recorded_at desc,id desc limit 1;
$$;

create function booking.crm_promotional_allowed(p_patient uuid,p_channel booking.crm_channel) returns boolean
language sql stable set search_path='' as $$
  select coalesce(booking.crm_latest_preference(p_patient,p_channel)='consent',false)
    and booking.crm_latest_preference(p_patient,null) is distinct from 'block'
    and exists(select 1 from booking.patients p where p.id=p_patient and p.anonymized_at is null
      and case when p_channel='email' then p.email is not null else p.phone is not null end);
$$;

-- Appointment lineage and immutable budget revisions are evidence from their owning modules.
create function booking.crm_agenda(p_root uuid) returns booking.appointments
language sql stable set search_path='' as $$
  select a from booking.appointments a where a.lineage_id=p_root and a.status<>'remarcado'
    order by a.created_at desc,a.id limit 1;
$$;

create function booking.crm_budget(p_budget uuid)
returns table(id uuid,status text,presented_at timestamptz,approved_at timestamptz,approved bigint)
language sql stable set search_path='' as $$
  select b.id,booking.treatment_effective_status(b.status,v.terms),
    (select min(h.created_at) from booking.treatment_budget_versions h where h.budget_id=b.id and h.status='presented'),
    case when b.status in ('partial','approved') then v.created_at end,
    case when b.status in ('partial','approved') then (v.acceptance->>'total')::bigint end
  from booking.treatment_budgets b join booking.treatment_budget_versions v on v.budget_id=b.id and v.version=b.version
  where b.id=p_budget and b.superseded_by is null;
$$;

create function booking.crm_duplicates(p_name text,p_phone text,p_email text) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'patients',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',full_name) order by full_name,id) from (
      select id,full_name from booking.patients p where p.anonymized_at is null and
        (p.phone=p_phone or lower(p.email)=p_email or (length(p_name)>=5 and lower(p.full_name)=lower(p_name)))
      order by full_name,id limit 10) p),'[]'),
    'existingLead',exists(select 1 from booking.crm_contacts c where c.phone=p_phone or c.email=p_email
      or (length(p_name)>=5 and lower(c.name)=lower(p_name))));
$$;

create function booking_api.admin_crm_write(p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  requested_version int:=(p_data->>'version')::int;
  owner_id uuid:=(p_data->>'owner')::uuid;
  patient uuid:=(p_data->>'patient')::uuid;
  root uuid:=(p_data->>'appointment')::uuid;
  quote uuid:=(p_data->>'budget')::uuid;
  who text:=nullif(btrim(p_data->>'name'),'');
  phone_number text:=nullif(btrim(p_data->>'phone'),'');
  mail text:=nullif(lower(btrim(p_data->>'email')),'');
  reason_text text:=nullif(btrim(p_data->>'reason'),'');
  next_stage booking.crm_stage:=(p_data->>'stage')::booking.crm_stage;
  channel_value booking.crm_channel:=(p_data->>'channel')::booking.crm_channel;
  task_kind text:=p_data->>'kind';
  task_purpose text:=p_data->>'purpose';
  preference text:=p_data->>'preference';
  due date:=(p_data->>'due')::date;
  reminder date:=(p_data->>'remind')::date;
  occurred timestamptz:=(p_data->>'occurred')::timestamptz;
  opp booking.crm_opportunities;
  person booking.crm_contacts;
  task booking.crm_tasks;
  campaign booking.crm_campaigns;
  visit booking.appointments;
  budget_fact record;
  previous booking.crm_commands;
  fingerprint text;
  result_id uuid;
  view_result jsonb;
  allowed boolean;
begin
  perform booking.treatment_require(scope,'crm.read');
  perform booking.treatment_require(scope,case
    when op='campaign' then 'crm.campaign'
    when op='preference' then 'crm.privacy'
    when op in ('task','task-edit','contact') and task_purpose='care' then 'crm.care'
    else 'crm.write' end);
  if p_key is null or op is null or coalesce(jsonb_typeof(p_data),'')<>'object'
    or length(p_data::text)>12000 or length(reason_text)>300 then
    raise exception using errcode='BK005',message='invalid_crm_command';
  end if;
  perform pg_advisory_xact_lock(2100,0);
  fingerprint:=encode(sha256(convert_to(p_data::text,'UTF8')),'hex');
  select * into previous from booking.crm_commands c where c.actor=actor_id and c.key=p_key;
  if found then
    if previous.fingerprint<>fingerprint then raise exception using errcode='BK004',message='crm_reused_key'; end if;
    return previous.result;
  end if;

  if op in ('create','edit') and p_data ? 'estimate' then perform booking.treatment_require(scope,'crm.values'); end if;

  if op='campaign' then
    if position('{{' in replace(p_data->>'template','{{clinica}}',''))>0 or position('}}' in replace(p_data->>'template','{{clinica}}',''))>0 then
      raise exception using errcode='BK005',message='invalid_crm_template';
    end if;
    if target is null then
      if p_data->>'state'<>'draft' then raise exception using errcode='BK008',message='crm_campaign_state'; end if;
      insert into booking.crm_campaigns(name,purpose,legal_basis,channel,origin,template,state)
      values(who,btrim(p_data->>'purpose'),p_data->>'basis',channel_value,(p_data->>'origin')::booking.crm_source,btrim(p_data->>'template'),p_data->>'state')
      returning * into campaign;
    else
      select * into campaign from booking.crm_campaigns c where c.id=target for update;
      if not found then raise exception using errcode='BK009',message='crm_campaign_missing'; end if;
      if campaign.version is distinct from requested_version then raise exception using errcode='BK010',message='crm_stale_campaign'; end if;
      if campaign.state='archived' then raise exception using errcode='BK008',message='crm_campaign_archived'; end if;
      update booking.crm_campaigns set name=who,purpose=btrim(p_data->>'purpose'),legal_basis=p_data->>'basis',
        channel=channel_value,origin=(p_data->>'origin')::booking.crm_source,template=btrim(p_data->>'template'),state=p_data->>'state',
        version=version+1 where id=target returning * into campaign;
    end if;
    insert into booking.crm_campaign_history(campaign_id,version,snapshot,actor) values(campaign.id,campaign.version,to_jsonb(campaign),actor_id);
    result_id:=campaign.id;

  elsif op='create' then
    if owner_id is null then owner_id:=actor_id; end if;
    if owner_id<>actor_id then perform booking.treatment_require(scope,'crm.assign'); end if;
    if not exists(select 1 from booking.admin_users u where u.user_id=owner_id and active and
      role in ('proprietario','recepcao') and permissions @> array['crm.read','patients.read']) then
      raise exception using errcode='BK009',message='crm_owner_unavailable';
    end if;
    if root is not null then
      perform booking.treatment_require(scope,'requests.read');
      select * into visit from booking.crm_agenda(root);
      if visit.id is null or not exists(select 1 from booking.appointments a where a.id=root and a.source='web-teste' and a.lineage_id=a.id)
        or (patient is not null and visit.patient_id is distinct from patient) then
        raise exception using errcode='BK009',message='crm_website_request_missing'; end if;
      patient:=visit.patient_id;
    elsif (p_data->>'origin'='website' or channel_value='website') then
      raise exception using errcode='BK005',message='crm_website_requires_request';
    end if;

    if patient is not null then
      perform booking.treatment_require(scope,'patients.link');
      if not booking.treatment_active_patient(patient) then raise exception using errcode='BK009',message='crm_patient_unavailable'; end if;
    else
      if who is null or (phone_number is null and mail is null) then raise exception using errcode='BK005',message='crm_contact_missing'; end if;
      select * into person from booking.crm_contacts c where c.phone=phone_number or c.email=mail order by c.id limit 1;
      if exists(select 1 from booking.patients p where p.anonymized_at is null and (p.phone=phone_number or lower(p.email)=mail)) then
        raise exception using errcode='BK004',message='crm_existing_patient'; end if;
      if person.id is not null then
        if not exists(select 1 from booking.crm_opportunities o where o.contact_id=person.id and booking.crm_visible(scope,o.owner,null))
          or exists(select 1 from booking.crm_contacts c where c.id<>person.id and (c.phone=phone_number or c.email=mail)) then
          raise exception using errcode='BK004',message='crm_existing_contact'; end if;
      else
        if p_data->>'reviewed' is distinct from 'true' and (exists(select 1 from booking.patients p where p.anonymized_at is null and lower(p.full_name)=lower(who))
          or exists(select 1 from booking.crm_contacts c where lower(c.name)=lower(who))) then
          raise exception using errcode='BK004',message='crm_review_possible_duplicate';
        end if;
        insert into booking.crm_contacts(name,phone,email) values(who,phone_number,mail) returning * into person;
      end if;
    end if;
    insert into booking.crm_opportunities(patient_id,contact_id,appointment_root,owner,origin,channel,interest,priority,next_action,estimate)
    values(patient,person.id,root,owner_id,
      case when root is not null then 'website' else p_data->>'origin' end::booking.crm_source,
      coalesce(case when root is not null then 'website'::booking.crm_channel end,channel_value),
      btrim(p_data->>'interest'),(p_data->>'priority')::booking.crm_priority,nullif(btrim(p_data->>'nextAction'),''),(p_data->>'estimate')::bigint)
    returning * into opp;

  else
    if op='task-edit' then
      select * into task from booking.crm_tasks t where t.id=target for update;
      if not found then raise exception using errcode='BK009',message='crm_task_missing'; end if;
      target:=task.opportunity_id;
    end if;
    select * into opp from booking.crm_opportunities o where o.id=target for update;
    if not found or not (booking.crm_visible(scope,opp.owner,opp.patient_id)
      or (booking.crm_visible(scope,actor_id,opp.patient_id) and (
        (op='task-edit' and task.owner=actor_id) or (op='contact' and exists(
          select 1 from booking.crm_tasks t where t.id=(p_data->>'task')::uuid and t.opportunity_id=opp.id and t.owner=actor_id
        ))
      ))) then raise exception using errcode='BK009',message='crm_opportunity_missing'; end if;
    if op in ('edit','move','link','identity') and opp.version is distinct from requested_version then
      raise exception using errcode='BK010',message='crm_stale_opportunity';
    end if;

    case op
    when 'edit' then
      if owner_id is null then owner_id:=opp.owner; end if;
      if owner_id<>opp.owner then
        perform booking.treatment_require(scope,'crm.assign');
        if not exists(select 1 from booking.admin_users u where u.user_id=owner_id and active and role in ('proprietario','recepcao')
          and permissions @> array['crm.read','patients.read']) then raise exception using errcode='BK009',message='crm_owner_unavailable'; end if;
      end if;
      update booking.crm_opportunities set owner=owner_id,interest=btrim(p_data->>'interest'),
        priority=(p_data->>'priority')::booking.crm_priority,next_action=nullif(btrim(p_data->>'nextAction'),''),
        estimate=case when p_data ? 'estimate' then (p_data->>'estimate')::bigint else estimate end,
        version=version+1,updated_at=clock_timestamp() where id=target returning * into opp;
    when 'identity' then
      perform booking.treatment_require(scope,'patients.link');
      if opp.contact_id is null or not booking.treatment_active_patient(patient) or coalesce(length(reason_text),0)<3 then
        raise exception using errcode='BK008',message='crm_identity_unavailable'; end if;
      select * into person from booking.crm_contacts c where c.id=opp.contact_id;
      if not exists(select 1 from booking.patients p where p.id=patient and (p.phone=person.phone or lower(p.email)=person.email)) then
        raise exception using errcode='BK008',message='crm_identity_confirmation'; end if;
      update booking.crm_opportunities set patient_id=patient,contact_id=null,version=version+1,updated_at=clock_timestamp()
        where id=target returning * into opp;
      delete from booking.crm_contacts c where c.id=person.id and not exists(select 1 from booking.crm_opportunities o where o.contact_id=c.id);
    when 'link' then
      if opp.patient_id is null or (root is null and quote is null) or opp.stage in ('converted','lost') then
        raise exception using errcode='BK008',message='crm_evidence_unavailable'; end if;
      if root is not null then
        perform booking.treatment_require(scope,'agenda.read');
        select * into visit from booking.crm_agenda(root);
        if visit.patient_id is distinct from opp.patient_id then raise exception using errcode='BK009',message='crm_appointment_missing'; end if;
      end if;
      if quote is not null then
        perform booking.treatment_require(scope,'budgets.read');
        if not exists(select 1 from booking.treatment_budgets b join booking.treatment_plans p on p.id=b.plan_id
          where b.id=quote and b.superseded_by is null and p.patient_id=opp.patient_id) then
          raise exception using errcode='BK009',message='crm_budget_missing'; end if;
      end if;
      update booking.crm_opportunities set appointment_root=coalesce(root,appointment_root),budget_id=coalesce(quote,budget_id),
        version=version+1,updated_at=clock_timestamp() where id=target returning * into opp;
    when 'move' then
      allowed:=case opp.stage
        when 'new' then next_stage in ('contacted','lost')
        when 'contacted' then next_stage in ('scheduled','evaluated','lost')
        when 'scheduled' then next_stage in ('contacted','evaluated','lost')
        when 'evaluated' then next_stage in ('presented','lost')
        when 'presented' then next_stage in ('negotiation','converted','lost')
        when 'negotiation' then next_stage in ('presented','converted','lost')
        when 'lost' then next_stage='contacted'
        else false end;
      if not coalesce(allowed,false) or ((opp.stage='lost' or next_stage='lost') and coalesce(length(reason_text),0)<3) then
        raise exception using errcode='BK008',message='crm_stage_unavailable'; end if;
      if next_stage in ('scheduled','evaluated') then
        perform booking.treatment_require(scope,'agenda.read');
        visit:=booking.crm_agenda(opp.appointment_root);
        if visit.id is null or (next_stage='scheduled' and visit.status<>'confirmado') or (next_stage='evaluated' and visit.status<>'concluido') then
          raise exception using errcode='BK008',message='crm_agenda_evidence_required'; end if;
      end if;
      if next_stage in ('presented','negotiation','converted') then
        perform booking.treatment_require(scope,'budgets.read');
        select * into budget_fact from booking.crm_budget(opp.budget_id);
        if (next_stage='converted' and budget_fact.approved_at is null)
          or (next_stage<>'converted' and (budget_fact.presented_at is null or budget_fact.status not in ('presented','approved','partial'))) then
          raise exception using errcode='BK008',message='crm_budget_evidence_required'; end if;
      end if;
      update booking.crm_opportunities set stage=next_stage,version=version+1,updated_at=clock_timestamp()
        where id=target returning * into opp;
    when 'preference' then
      if opp.patient_id is null then raise exception using errcode='BK008',message='crm_canonical_patient_required'; end if;
      insert into booking.crm_preferences(patient_id,channel,action,legal_basis,source_note,actor)
      values(opp.patient_id,channel_value,preference,case when preference='consent' then 'consent' else 'data_subject_request' end,
        btrim(p_data->>'evidence'),actor_id) returning id into result_id;
    when 'task' then
      if task_kind='care' then
        visit:=booking.crm_agenda(root);
        if visit.patient_id is distinct from opp.patient_id or visit.id is null or visit.status<>'concluido'
          or visit.professional_id is distinct from booking.clinical_scope('clinical.read',opp.patient_id) then
          raise exception using errcode='BK008',message='crm_care_evidence_required'; end if;
        who:='Retorno assistencial autorizado';
      elsif task_kind='no_show' then
        perform booking.treatment_require(scope,'agenda.read');
        visit:=booking.crm_agenda(opp.appointment_root);
        if visit.id is null or visit.status<>'nao-compareceu' then
          raise exception using errcode='BK008',message='crm_absence_evidence_required'; end if;
      elsif task_kind='budget' then
        perform booking.treatment_require(scope,'budgets.read');
        if not exists(select 1 from booking.crm_budget(opp.budget_id) b where b.status='presented') then
          raise exception using errcode='BK008',message='crm_pending_budget_required'; end if;
      elsif task_kind='reactivation' then
        if opp.patient_id is null or not exists(select 1 from booking.appointments a where a.patient_id=opp.patient_id and a.status='concluido') then
          raise exception using errcode='BK008',message='crm_prior_visit_required'; end if;
      end if;
      if task_purpose='promotion' and not booking.crm_promotional_allowed(opp.patient_id,channel_value) then
        raise exception using errcode='BK008',message='crm_promotion_blocked'; end if;
      owner_id:=coalesce(owner_id,case when task_purpose='care' then actor_id else opp.owner end);
      if task_purpose<>'care' and owner_id<>opp.owner then perform booking.treatment_require(scope,'crm.assign'); end if;
      if (task_purpose='care' and owner_id<>actor_id) or not exists(select 1 from booking.admin_users u
        where u.user_id=owner_id and active and 'crm.read'=any(permissions)) then
        raise exception using errcode='BK009',message='crm_owner_unavailable'; end if;
      insert into booking.crm_tasks(opportunity_id,owner,kind,purpose,appointment_id,channel,title,due_on,remind_on,priority)
      values(opp.id,owner_id,task_kind,task_purpose,visit.id,channel_value,who,due,reminder,(p_data->>'priority')::booking.crm_priority)
      returning * into task;
    when 'task-edit' then
      if task.purpose is distinct from task_purpose or task.state<>'open' or
        (task.owner<>actor_id and scope->>'perfil'<>'administrador') then
        raise exception using errcode='BK008',message='crm_task_unavailable'; end if;
      if task.version is distinct from requested_version then raise exception using errcode='BK010',message='crm_stale_task'; end if;
      if task.purpose='promotion' and p_data->>'state'<>'cancelled' and not booking.crm_promotional_allowed(opp.patient_id,task.channel) then
        raise exception using errcode='BK008',message='crm_promotion_blocked'; end if;
      update booking.crm_tasks set state=p_data->>'state',due_on=coalesce(due,due_on),remind_on=coalesce(reminder,remind_on),
        priority=coalesce((p_data->>'priority')::booking.crm_priority,priority),version=version+1 where id=task.id returning * into task;
    when 'contact' then
      if occurred is null or not isfinite(occurred) or occurred>statement_timestamp() or occurred<opp.created_at-interval '365 days' then
        raise exception using errcode='BK005',message='crm_contact_date'; end if;
      if p_data ? 'task' then
        select * into task from booking.crm_tasks t where t.id=(p_data->>'task')::uuid and t.opportunity_id=opp.id
          and t.purpose=task_purpose and (t.owner=actor_id or scope->>'perfil'='administrador');
        if not found then raise exception using errcode='BK009',message='crm_contact_task_missing'; end if;
      end if;
      if task_purpose='care' and task.id is null then raise exception using errcode='BK008',message='crm_care_task_required'; end if;
      if task_purpose='promotion' and not booking.crm_promotional_allowed(opp.patient_id,channel_value) then
        raise exception using errcode='BK008',message='crm_promotion_blocked'; end if;
      insert into booking.crm_interactions(opportunity_id,task_id,actor,channel,purpose,outcome,happened_at)
      values(opp.id,task.id,actor_id,channel_value,task_purpose,p_data->>'outcome',occurred) returning id into result_id;
    else raise exception using errcode='BK005',message='invalid_crm_command';
    end case;
  end if;

  if op in ('create','edit','identity','move','link') then
    insert into booking.crm_history(opportunity_id,version,operation,stage,actor,owner,reason,snapshot)
    values(opp.id,opp.version,op,opp.stage,actor_id,opp.owner,reason_text,
      to_jsonb(opp)-array['patient_id','contact_id','id','updated_at','created_at']);
    result_id:=opp.id;
  elsif op in ('task','task-edit') then
    insert into booking.crm_task_history(task_id,version,state,actor,detail,due_on,remind_on,priority)
    values(task.id,task.version,task.state,actor_id,case when task.purpose<>'care' then reason_text end,task.due_on,task.remind_on,task.priority);
    result_id:=task.id;
  end if;
  view_result:=jsonb_build_object('id',result_id);
  insert into booking.crm_commands values(actor_id,p_key,fingerprint,view_result);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(actor_id,'crm.change',result_id,p_key,'permitido',jsonb_build_object('categoria','crm','operacao',op));
  return view_result;
exception
  when unique_violation then raise exception using errcode='BK004',message='crm_duplicate';
  when data_exception or check_violation or not_null_violation or foreign_key_violation
    then raise exception using errcode='BK005',message='invalid_crm_command';
end;
$$;

create function booking_api.admin_crm_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  selected_owner uuid:=(p_data->>'owner')::uuid;
  chosen_origin booking.crm_source:=(p_data->>'origin')::booking.crm_source;
  chosen_stage booking.crm_stage:=(p_data->>'stage')::booking.crm_stage;
  term text:=lower(btrim(coalesce(p_data->>'search','')));
  page_no int:=coalesce((p_data->>'page')::int,0);
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  day_from date:=coalesce((p_data->>'from')::date,today-29);
  day_to date:=coalesce((p_data->>'to')::date,today);
  start_time timestamptz:=day_from::timestamp at time zone 'America/Sao_Paulo';
  end_time timestamptz:=(day_to+1)::timestamp at time zone 'America/Sao_Paulo';
  opp booking.crm_opportunities;
  visit booking.appointments;
  campaign booking.crm_campaigns;
  amounts boolean:=scope->'permissoes' ? 'crm.values';
  quotes boolean:=scope->'permissoes' ? 'budgets.read' and scope->>'perfil'<>'dentista';
  reception_data boolean:=scope->>'perfil'<>'dentista';
  care boolean:=scope->'permissoes' ? 'crm.care';
  audience bigint;
begin
  perform booking.treatment_require(scope,'crm.read');
  if coalesce(jsonb_typeof(p_data),'')<>'object' or length(term)>120 or page_no not between 0 and 10000
    or not isfinite(day_from) or not isfinite(day_to) or day_to-day_from not between 0 and 3660 then
    raise exception using errcode='BK005',message='invalid_crm_query'; end if;

  case op
  when 'recover' then
    perform pg_advisory_xact_lock(2100,0);
    return (select result from booking.crm_commands c where c.actor=actor_id and c.key=target);
  when 'people' then
    perform booking.treatment_require(scope,'crm.write');
    perform booking.treatment_require(scope,'patients.link');
    return coalesce((select jsonb_agg(to_jsonb(a) order by a.name,a.id) from (
      select p.id,p.full_name as name from booking.patients p where p.anonymized_at is null and length(term)>=2
        and strpos(lower(p.full_name),term)>0 order by p.full_name,p.id limit 25
    ) a),'[]');
  when 'duplicates' then
    perform booking.treatment_require(scope,'crm.write');
    perform booking.treatment_require(scope,'patients.link');
    return booking.crm_duplicates(nullif(btrim(p_data->>'name'),''),nullif(btrim(p_data->>'phone'),''),nullif(lower(btrim(p_data->>'email')),''));
  when 'owners' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',u.user_id,'label',
      coalesce(nullif(p.display_name,''),case u.role when 'proprietario' then 'Administrador' when 'recepcao' then 'Recepção' else 'Dentista' end)
      || ' · ' ||left(u.user_id::text,8)) order by u.role,u.user_id)
      from booking.admin_users u left join booking.professionals p on p.id=u.professional_id
      where u.active and 'crm.read'=any(u.permissions) and
        (u.user_id=actor_id or (scope->'permissoes' ? 'crm.assign' and u.role in ('proprietario','recepcao')))),'[]');
  when 'inbox' then
    perform booking.treatment_require(scope,'crm.write');
    perform booking.treatment_require(scope,'requests.read');
    return coalesce((select jsonb_agg(to_jsonb(r) order by r.received desc,r.id) from (
      select a.id,p.full_name as name,a.protocol,a.created_at as received,(booking.crm_agenda(a.id)).status as status
      from booking.appointments a join booking.patients p on p.id=a.patient_id
      where a.source='web-teste' and a.lineage_id=a.id and p.anonymized_at is null
        and (term='' or strpos(lower(p.full_name||' '||a.protocol),term)>0)
        and not exists(select 1 from booking.crm_opportunities o where o.appointment_root=a.id)
      order by a.created_at desc,a.id offset page_no*25 limit 26
    ) r),'[]');
  when 'list','board' then
    return (
      with matched as (
        select o.id,o.stage,o.priority,o.origin,o.owner,o.version,o.updated_at,
          coalesce(p.full_name,c.name) name,case when reception_data then o.interest end interest,
          case when reception_data then o.next_action end as "nextAction",case when amounts then o.estimate end estimate
        from booking.crm_opportunities o left join booking.crm_contacts c on c.id=o.contact_id left join booking.patients p on p.id=o.patient_id
        where booking.crm_visible(scope,o.owner,o.patient_id) and (chosen_stage is null or o.stage=chosen_stage)
          and (chosen_origin is null or o.origin=chosen_origin) and (selected_owner is null or o.owner=selected_owner)
          and (term='' or strpos(lower(coalesce(p.full_name,c.name)),term)>0 or (reception_data and strpos(lower(o.interest),term)>0))
      ), ranked as (
        select m.*,row_number() over(partition by case when op='board' then m.stage end order by m.updated_at desc,m.id) as pos
        from matched m
      )
      select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)-'pos' order by r.updated_at desc,r.id)
        from ranked r where pos between page_no*25+1 and (page_no+1)*25),'[]'),
        'more',exists(select 1 from ranked where pos>(page_no+1)*25),
        'counts',coalesce((select jsonb_object_agg(stage,total) from (select stage,count(*) total from matched group by stage) s),'{}'))
    );
  when 'opportunity','evidence' then
    select * into opp from booking.crm_opportunities o where o.id=target;
    if not found or not (booking.crm_visible(scope,opp.owner,opp.patient_id)
      or (booking.crm_visible(scope,actor_id,opp.patient_id) and exists(select 1 from booking.crm_tasks t
        where t.opportunity_id=opp.id and t.owner=actor_id and t.state='open' and t.purpose<>'care'))) then
      raise exception using errcode='BK009',message='crm_opportunity_missing'; end if;
    if op='evidence' then
      return jsonb_build_object(
        'appointments',coalesce((select jsonb_agg(to_jsonb(a) order by a.starts desc,a.id) from (
          select a.lineage_id id,a.protocol,a.starts_at starts,a.status
          from booking.appointments a where a.patient_id=opp.patient_id and a.status<>'remarcado'
            and scope->'permissoes' ? 'agenda.read'
            and (reception_data or a.professional_id=(scope->>'profissionalId')::uuid)
          order by a.starts_at desc,a.id limit 50
        ) a),'[]'),
        'budgets',coalesce((select jsonb_agg(to_jsonb(b) order by b.created desc,b.id) from (
          select d.id,b.created_at created,d.status from booking.treatment_budgets b
          join booking.treatment_plans p on p.id=b.plan_id join lateral booking.crm_budget(b.id) d on true
          where quotes and p.patient_id=opp.patient_id order by b.created_at desc,b.id limit 50
        ) b),'[]'));
    end if;
    if scope->'permissoes' ? 'agenda.read' then visit:=booking.crm_agenda(opp.appointment_root); end if;
    return jsonb_build_object('id',opp.id,'version',opp.version,'stage',opp.stage,'origin',opp.origin,'channel',opp.channel,
      'owner',opp.owner,'patient',opp.patient_id,'priority',opp.priority,'created',opp.created_at,
      'interest',case when reception_data then opp.interest end,'nextAction',case when reception_data then opp.next_action end,
      'name',coalesce((select p.full_name from booking.patients p where p.id=opp.patient_id),(select c.name from booking.crm_contacts c where c.id=opp.contact_id)),
      'phone',case when reception_data then coalesce((select p.phone from booking.patients p where p.id=opp.patient_id),(select c.phone from booking.crm_contacts c where c.id=opp.contact_id)) end,
      'email',case when reception_data then coalesce((select p.email from booking.patients p where p.id=opp.patient_id),(select c.email from booking.crm_contacts c where c.id=opp.contact_id)) end,
      'estimate',case when amounts then opp.estimate end,
      'appointment',case when visit.id is not null and (reception_data or visit.professional_id=(scope->>'profissionalId')::uuid)
        then jsonb_build_object('id',visit.lineage_id,'status',visit.status,'starts',visit.starts_at) end,
      'budget',case when quotes then (select to_jsonb(b)-case when amounts then '' else 'approved' end from booking.crm_budget(opp.budget_id) b) end,
      'history',coalesce((select jsonb_agg(jsonb_build_object('version',h.version,'operation',h.operation,'stage',h.stage,
          'actor',h.actor,'owner',h.owner,'reason',case when reception_data then h.reason end,'date',h.happened_at,
          'snapshot',case when reception_data then h.snapshot-array['appointment_root','budget_id']-
            case when amounts then '' else 'estimate' end end) order by h.version desc)
        from (select * from booking.crm_history v where v.opportunity_id=opp.id order by v.version desc offset page_no*25 limit 25) h),'[]'),
      'interactions',coalesce((select jsonb_agg(to_jsonb(i) order by i.happened_at desc,i.id) from (
        select i.id,i.channel,i.purpose,i.outcome,i.actor,i.happened_at from booking.crm_interactions i
        where i.opportunity_id=opp.id and ((reception_data and i.purpose<>'care') or (care and i.actor=actor_id and i.purpose='care'))
        order by i.happened_at desc,i.id offset page_no*25 limit 25
      ) i),'[]'),
      'preferences',case when scope->'permissoes' ? 'crm.privacy' then jsonb_build_object(
        'blocked',coalesce(booking.crm_latest_preference(opp.patient_id,null)='block',false),
        'channels',jsonb_build_object('whatsapp',booking.crm_promotional_allowed(opp.patient_id,'whatsapp'),
          'email',booking.crm_promotional_allowed(opp.patient_id,'email'),'sms',booking.crm_promotional_allowed(opp.patient_id,'sms')),
        'history',coalesce((select jsonb_agg(to_jsonb(p) order by p.recorded_at desc,p.id) from (
          select p.id,p.channel,p.action,p.legal_basis,p.source_note,p.actor,p.recorded_at from booking.crm_preferences p where p.patient_id=opp.patient_id
          order by p.recorded_at desc,p.id offset page_no*25 limit 25
        ) p),'[]')) end);

  when 'tasks' then
    return coalesce((select jsonb_agg(to_jsonb(t) order by t.due,t.id) from (
      select t.id,t.version,t.owner,t.opportunity_id as opportunity,t.purpose,t.kind,t.title,t.state,t.due_on as due,t.remind_on as remind,
        t.priority,coalesce(p.full_name,c.name) name,t.channel,
        (t.state='open' and t.due_on<today) overdue,(t.state='open' and t.remind_on<=today) reminder,
        (t.purpose='promotion' and not booking.crm_promotional_allowed(o.patient_id,t.channel)) blocked
      from booking.crm_tasks t join booking.crm_opportunities o on o.id=t.opportunity_id
      left join booking.patients p on p.id=o.patient_id left join booking.crm_contacts c on c.id=o.contact_id
      where (target is null or t.opportunity_id=target) and (p_data->>'state' is null or t.state=p_data->>'state')
        and (term='' or strpos(lower(t.title||' '||coalesce(p.full_name,c.name)),term)>0)
        and booking.crm_visible(scope,t.owner,o.patient_id)
        and ((t.owner=actor_id and ((care and t.purpose='care') or (reception_data and t.purpose<>'care')))
          or (scope->>'perfil'='administrador' and t.purpose<>'care'))
      order by t.due_on,t.id offset page_no*25 limit 26
    ) t),'[]');
  when 'task-history' then
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.version desc) from (
      select h.version,h.state,h.actor,h.detail,h.due_on as due,h.remind_on as remind,h.priority,h.happened_at
      from booking.crm_task_history h join booking.crm_tasks t on t.id=h.task_id
      join booking.crm_opportunities o on o.id=t.opportunity_id
      where h.task_id=target and booking.crm_visible(scope,t.owner,o.patient_id)
        and ((t.owner=actor_id and ((care and t.purpose='care') or (reception_data and t.purpose<>'care')))
          or (scope->>'perfil'='administrador' and t.purpose<>'care'))
      order by h.version desc offset page_no*25 limit 26
    ) v),'[]');

  when 'campaigns' then
    perform booking.treatment_require(scope,'crm.campaign');
    return coalesce((select jsonb_agg(to_jsonb(a) order by a.name,a.id) from (
      select c.* from booking.crm_campaigns c where term='' or strpos(lower(c.name),term)>0
      order by c.name,c.id offset page_no*25 limit 26
    ) a),'[]');
  when 'preview' then
    perform booking.treatment_require(scope,'crm.campaign');
    select * into campaign from booking.crm_campaigns c where c.id=target;
    if not found then raise exception using errcode='BK009',message='crm_campaign_missing'; end if;
    select count(*) into audience from booking.patients p
    where campaign.state<>'archived' and booking.crm_promotional_allowed(p.id,campaign.channel)
      and (campaign.origin is null or exists(select 1 from booking.crm_opportunities o where o.patient_id=p.id and o.origin=campaign.origin));
    return jsonb_build_object('audience',audience,'message',replace(campaign.template,'{{clinica}}','ICON Smile Clinic'),
      'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.version desc) from (
        select h.version,h.actor,h.happened_at,h.snapshot from booking.crm_campaign_history h where h.campaign_id=target
        order by h.version desc offset page_no*25 limit 25
      ) h),'[]'));

  when 'metrics' then
    if not reception_data then raise exception using errcode='42501',message='crm_metrics_denied'; end if;
    return (
      with visible as materialized (
        select o.* from booking.crm_opportunities o where booking.crm_visible(scope,o.owner,o.patient_id)
          and (chosen_origin is null or o.origin=chosen_origin) and (selected_owner is null or o.owner=selected_owner)
      ), cohort as (
        select * from visible o where o.created_at>=start_time and o.created_at<end_time
      ), moves as (
        select h.opportunity_id,h.stage,min(h.happened_at) as first_on from booking.crm_history h
        join cohort o on o.id=h.opportunity_id where h.happened_at<end_time group by h.opportunity_id,h.stage
      ), period_budget as (
        select b.* from visible o join lateral booking.crm_budget(o.budget_id) b on quotes
      ), closed as (
        select o.id,o.owner,o.stage,h.reason,h.happened_at from visible o
        join lateral (select v.reason,v.happened_at from booking.crm_history v where v.opportunity_id=o.id and v.operation='move'
          and v.stage=o.stage order by v.version desc limit 1) h on true
        where o.stage in ('lost','converted') and h.happened_at>=start_time and h.happened_at<end_time
      ), reactivation as (
        select count(distinct o.patient_id) as patients,count(distinct o.patient_id) filter(where t.state='done') as done
        from visible o join booking.crm_tasks t on t.opportunity_id=o.id and t.kind='reactivation'
        where t.created_at>=start_time and t.created_at<end_time
      )
      select jsonb_build_object('cohort',(select count(*) from cohort),
        'origins',coalesce((select jsonb_object_agg(origin,total) from (select origin,count(*) total from cohort group by origin) s),'{}'),
        'stages',coalesce((select jsonb_object_agg(stage,total) from (select stage,count(*) total from moves group by stage) s),'{}'),
        'meanDays',(select round(avg(extract(epoch from(m.first_on-o.created_at))/86400),2)
          from cohort o join moves m on m.opportunity_id=o.id and m.stage='converted'),
        'open',(select count(*) from visible where stage not in ('lost','converted')),
        'lost',(select count(*) from closed where stage='lost'),
        'lossReasons',coalesce((select jsonb_agg(to_jsonb(r) order by r.total desc,r.reason) from (
          select reason,count(*) total from closed where stage='lost' group by reason order by total desc,reason limit 25
        ) r),'[]'),
        'presented',case when quotes then (select count(*) from period_budget where presented_at>=start_time and presented_at<end_time) end,
        'approved',case when quotes then (select count(*) from period_budget where approved_at>=start_time and approved_at<end_time) end,
        'approvedValue',case when amounts and quotes then (select coalesce(sum(approved),0) from period_budget where approved_at>=start_time and approved_at<end_time) end,
        'estimatedValue',case when amounts then (select coalesce(sum(estimate),0) from visible where stage not in ('lost','converted')) end,
        'overdue',(select count(*) from booking.crm_tasks t join visible o on o.id=t.opportunity_id
          where t.purpose<>'care' and t.state='open' and t.due_on<today and (t.owner=actor_id or scope->>'perfil'='administrador')),
        'owners',coalesce((select jsonb_agg(to_jsonb(x) order by x.owner) from (
          select o.owner,count(*) filter(where o.created_at>=start_time and o.created_at<end_time) as acquired,
            count(*) filter(where c.stage='converted') as converted,count(*) filter(where c.stage='lost') as lost,
            count(*) filter(where o.stage not in ('converted','lost')) as open
          from visible o left join closed c on c.id=o.id group by o.owner order by o.owner offset page_no*25 limit 25
        ) x),'[]'),
        'reactivation',(select to_jsonb(r) from reactivation r))
    );
  else raise exception using errcode='BK005',message='invalid_crm_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='invalid_crm_query';
end;
$$;

revoke all on function booking.crm_visible(jsonb,uuid,uuid),booking.crm_latest_preference(uuid,booking.crm_channel),
  booking.crm_promotional_allowed(uuid,booking.crm_channel),booking.crm_agenda(uuid),booking.crm_budget(uuid),
  booking.crm_duplicates(text,text,text) from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_crm_query(jsonb),booking_api.admin_crm_write(uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_crm_query(jsonb),booking_api.admin_crm_write(uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
