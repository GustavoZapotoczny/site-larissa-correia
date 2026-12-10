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
  'lab.read','lab.manage','lab.request','lab.operate','lab.receive','lab.inspect','lab.install','lab.finance','lab.schedule'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change','inventory.change','lab.change'
));

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v19;
revoke all on function booking.admin_context_v19() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb := booking.admin_context_v19();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed := case scope->>'perfil'
    when 'administrador' then array['lab.read','lab.manage','lab.operate','lab.receive','lab.inspect','lab.finance','lab.schedule']
    when 'financeiro' then array['lab.read','lab.finance']
    when 'recepcao' then array['lab.read','lab.operate','lab.receive','lab.schedule']
    when 'dentista' then array['lab.read','lab.request','lab.inspect','lab.install']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
      and (scope->>'perfil'<>'dentista' or scope->'permissoes' ? 'clinical.read')
  ),'[]'::jsonb));
end;
$$;

create table booking.lab_partners (
  supplier_id uuid primary key references booking.finance_catalog
);
create table booking.lab_partner_versions (
  supplier_id uuid not null references booking.lab_partners,
  version integer not null,
  specialties text not null check(length(specialties) between 2 and 200),
  contact text not null check(length(contact)<=160),
  email text not null check(length(email)<=160),
  phone text not null check(length(phone)<=40),
  lead_days integer not null check(lead_days between 1 and 365),
  terms text not null check(length(terms)<=400),
  active boolean not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  primary key(supplier_id,version)
);
create table booking.lab_services (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references booking.lab_partners,
  code text not null check(code ~ '^[A-Z0-9][A-Z0-9._-]{0,39}$'),
  unique(supplier_id,code)
);
create table booking.lab_service_versions (
  service_id uuid not null references booking.lab_services,
  version integer not null,
  name text not null check(length(name) between 2 and 120),
  reference_price bigint not null check(reference_price between 0 and 1000000000),
  lead_days integer not null check(lead_days between 1 and 365),
  active boolean not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  primary key(service_id,version)
);
create table booking.lab_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  patient_id uuid not null references booking.patients,
  professional_id uuid not null references booking.professionals,
  appointment_id uuid not null references booking.appointments,
  plan_id uuid not null references booking.treatment_plans,
  item_id uuid not null references booking.treatment_plan_items,
  clinical_record_id uuid not null references booking.clinical_records,
  service_id uuid not null references booking.lab_services,
  service_version integer not null,
  supplier_id uuid not null references booking.lab_partners,
  state text not null default 'draft' check(state in ('draft','requested','sent','production','proof','adjustment','finished','received','checked','installed','cancelled')),
  version integer not null default 1,
  requested_on date,
  expected_on date not null check(isfinite(expected_on)),
  quantity integer not null check(quantity between 1 and 100),
  unit_cost bigint not null check(unit_cost between 0 and 1000000000),
  total bigint generated always as (quantity*unit_cost) stored,
  created_at timestamptz not null default clock_timestamp(),
  foreign key(service_id,service_version) references booking.lab_service_versions
);
create index lab_orders_patient on booking.lab_orders(patient_id,created_at desc);
create index lab_orders_due on booking.lab_orders(expected_on,state);

create table booking.lab_order_versions (
  order_id uuid not null references booking.lab_orders,
  version integer not null,
  state text not null,
  action text not null,
  effective_on date not null check(isfinite(effective_on)),
  expected_on date not null,
  quantity integer not null,
  unit_cost bigint not null,
  specification jsonb not null,
  performed_at_appointment uuid references booking.appointments,
  note text not null check(length(note)<=500),
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  primary key(order_id,version)
);
create table booking.lab_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references booking.lab_orders,
  kind text not null check(kind in ('proof','divergence','delay','return','rework','warranty','resolved')),
  effective_on date not null check(isfinite(effective_on)),
  reason text not null check(length(reason) between 2 and 500),
  related_id uuid unique references booking.lab_events,
  appointment_id uuid references booking.appointments,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index lab_events_order on booking.lab_events(order_id,created_at desc);
create table booking.lab_agenda_links (
  order_id uuid not null references booking.lab_orders,
  appointment_id uuid primary key references booking.appointments,
  purpose text not null check(purpose in ('proof','installation')),
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index lab_agenda_order on booking.lab_agenda_links(order_id);
create table booking.lab_payables (
  order_id uuid primary key references booking.lab_orders,
  title_id uuid not null unique references booking.finance_titles,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.lab_costs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references booking.lab_orders,
  center_id uuid not null references booking.controller_dimensions,
  effective_on date not null check(isfinite(effective_on)),
  amount bigint not null check(amount>0),
  reason text not null check(length(reason) between 2 and 500),
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index lab_costs_reporting on booking.lab_costs(effective_on,center_id);
create table booking.lab_stock_links (
  order_id uuid not null references booking.lab_orders,
  movement_id uuid primary key references booking.inventory_movements,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.lab_commands (
  actor uuid not null references auth.users,
  key uuid not null,
  digest bytea not null,
  result jsonb not null,
  primary key(actor,key)
);
do $$
declare obj text;
begin
  foreach obj in array array['lab_partners','lab_partner_versions','lab_services','lab_service_versions','lab_orders','lab_order_versions',
    'lab_events','lab_agenda_links','lab_payables','lab_costs','lab_stock_links','lab_commands'] loop
    execute format('alter table booking.%I enable row level security',obj);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',obj);
    if obj<>'lab_orders' then
      execute format('create trigger immutable before update or delete on booking.%I for each row execute function booking.clinical_immutable()',obj);
    else
      execute format('create trigger immutable before delete on booking.%I for each row execute function booking.clinical_immutable()',obj);
    end if;
  end loop;
end;
$$;
create view booking.lab_current_partners with (security_invoker=true) as
select distinct on (supplier_id) * from booking.lab_partner_versions order by supplier_id,version desc;
create view booking.lab_current_services with (security_invoker=true) as
select distinct on (s.id) s.id,s.supplier_id,s.code,v.version,v.name,v.reference_price,v.lead_days,v.active
from booking.lab_services s join booking.lab_service_versions v on v.service_id=s.id order by s.id,v.version desc;
revoke all on booking.lab_current_partners,booking.lab_current_services from public,anon,authenticated,service_role;

create function booking.lab_specification(p_data jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  teeth jsonb:=coalesce(p_data->'teeth','[]');
  arch text:=nullif(p_data->>'arch','');
  refs jsonb:=coalesce(p_data->'references','[]');
  tooth integer;
  ref jsonb;
  material text:=btrim(coalesce(p_data->>'material',''));
  shade text:=btrim(coalesce(p_data->>'shade',''));
  details text:=btrim(coalesce(p_data->>'technical',''));
begin
  if jsonb_typeof(teeth) is distinct from 'array' or jsonb_typeof(refs) is distinct from 'array'
    or length(material) not between 2 and 120 or length(shade)>80 or length(details)>1000 then
    raise exception using errcode='BK005',message='lab_invalid_specification';
  end if;
  if jsonb_array_length(teeth)>32 or jsonb_array_length(refs)>12
    or ((arch is not null)=(jsonb_array_length(teeth)>0)) or (arch is not null and arch not in ('upper','lower','both'))
    or (select count(distinct value) from jsonb_array_elements_text(teeth))<>jsonb_array_length(teeth) then
    raise exception using errcode='BK005',message='lab_invalid_fdi_or_arch';
  end if;
  for tooth in select value::integer from jsonb_array_elements_text(teeth) loop
    if not ((tooth/10 between 1 and 4 and tooth%10 between 1 and 8) or (tooth/10 between 5 and 8 and tooth%10 between 1 and 5)) then
      raise exception using errcode='BK005',message='lab_invalid_tooth';
    end if;
  end loop;
  for ref in select value from jsonb_array_elements(refs) loop
    if coalesce(ref->>'kind','') not in ('impression','digital-model','photo','stl')
      or coalesce(ref->>'code','') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$' then
      raise exception using errcode='BK005',message='lab_invalid_internal_reference';
    end if;
  end loop;
  return jsonb_build_object('material',material,'shade',shade,'technical',details,'teeth',teeth,'arch',arch,
    'references',(select coalesce(jsonb_agg(jsonb_build_object('kind',value->>'kind','code',value->>'code')),'[]') from jsonb_array_elements(refs)));
end;
$$;

create function booking.lab_transition_grant(p_state text,p_next text) returns text
language sql immutable set search_path='' as $$
  select case
    when p_state='draft' and p_next in ('requested','cancelled') then 'lab.request'
    when p_state='requested' and p_next in ('sent','cancelled') then 'lab.operate'
    when p_state='sent' and p_next in ('production','cancelled') then 'lab.operate'
    when p_state='production' and p_next in ('proof','finished','cancelled') then 'lab.operate'
    when p_state='proof' and p_next='adjustment' then 'lab.inspect'
    when p_state='proof' and p_next in ('finished','cancelled') then 'lab.operate'
    when p_state='adjustment' and p_next in ('production','proof','finished','cancelled') then 'lab.operate'
    when p_state='finished' and p_next='received' then 'lab.receive'
    when p_state='received' and p_next='checked' then 'lab.inspect'
    when p_state='received' and p_next='adjustment' then 'lab.inspect'
    when p_state='checked' and p_next='installed' then 'lab.install'
  end;
$$;

create function booking.lab_current_appointment(p_id uuid) returns uuid
language sql stable set search_path='' as $$
  with recursive lineage(id,depth) as (
    select p_id,0 union all
    select a.id,l.depth+1 from booking.appointments a join lineage l on l.id=a.rescheduled_from where l.depth<100
  )
  select id from lineage order by depth desc limit 1;
$$;

create function booking.lab_encounter(p_order booking.lab_orders,p_appointment uuid,p_purpose text)
returns void language plpgsql set search_path='' as $$
begin
  perform 1 from booking.appointments a join booking.reception_journeys j on j.appointment_id=a.id
    and j.professional_id=a.professional_id
  where a.id=p_appointment and a.patient_id=p_order.patient_id and a.professional_id=p_order.professional_id
    and a.status in ('confirmado','concluido') and j.started_at<=statement_timestamp()
    and (a.id=booking.lab_current_appointment(p_order.appointment_id) or exists(
      select 1 from booking.lab_agenda_links l where booking.lab_current_appointment(l.appointment_id)=a.id and l.order_id=p_order.id and l.purpose=p_purpose
    )) for share of a,j;
  if not found then raise exception using errcode='BK009',message='lab_encounter_unavailable'; end if;
end;
$$;

create function booking_api.admin_lab_write(p_key uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking_api.admin_context();
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  supplier uuid:=(p_data->>'supplier')::uuid;
  plan_id uuid:=(p_data->>'plan')::uuid;
  item_id uuid:=(p_data->>'item')::uuid;
  appointment uuid:=(p_data->>'appointment')::uuid;
  service uuid:=(p_data->>'service')::uuid;
  center uuid:=(p_data->>'center')::uuid;
  expected_version integer:=(p_data->>'version')::integer;
  scheduled date:=(p_data->>'date')::date;
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  day date:=today;
  due date:=(p_data->>'due')::date;
  note text:=btrim(coalesce(p_data->>'reason',''));
  next_state text:=p_data->>'state';
  event_kind text:=p_data->>'kind';
  permission text;
  job booking.lab_orders;
  latest booking.lab_order_versions;
  partner booking.lab_current_partners;
  catalog booking.lab_current_services;
  plan booking.treatment_plans;
  plan_item booking.treatment_plan_items;
  related booking.lab_events;
  saved booking.lab_commands;
  spec jsonb;
  payload jsonb;
  result_id uuid;
  result jsonb;
  fingerprint bytea;
  parts integer:=coalesce((p_data->>'parts')::integer,1);
  accepted_on date;
begin
  perform booking.treatment_require(s,'lab.read');
  if p_key is null or octet_length(p_data::text)>16000 or length(note)>500 then
    raise exception using errcode='BK005',message='lab_invalid_command';
  end if;
  permission:=case
    when op in ('partner','service') then 'lab.manage'
    when op in ('create','edit') then 'lab.request'
    when op='schedule' then 'lab.schedule'
    when op in ('payable','cost') then 'lab.finance'
    when op='consume' then 'lab.install'
    when op='event' and event_kind in ('delay','warranty') then 'lab.operate'
    when op='event' and event_kind in ('proof','divergence','resolved') then 'lab.inspect'
    when op='event' and event_kind in ('return','rework') then 'lab.operate'
  end;
  if op<>'transition' then perform booking.treatment_require(s,permission); end if;
  perform 1 from booking.admin_users u where u.user_id=actor_id for share;
  perform pg_advisory_xact_lock(2000,0);
  s:=booking_api.admin_context();
  perform booking.treatment_require(s,'lab.read');
  if op<>'transition' then perform booking.treatment_require(s,permission); end if;
  fingerprint:=sha256(convert_to(p_data::text,'UTF8'));
  select * into saved from booking.lab_commands c where c.actor=actor_id and c.key=p_key;
  if found then
    if saved.digest<>fingerprint then raise exception using errcode='BK004',message='lab_idempotency_conflict'; end if;
    if op='transition' then
      perform booking.treatment_require(s,saved.result->>'grant');
      if s->>'perfil'='dentista' then
        perform booking.treatment_require(s,saved.result->>'grant',(select professional_id from booking.lab_orders where id=target));
      end if;
    end if;
    return saved.result-'grant';
  end if;

  if op='partner' then
    perform booking.finance_catalog_id(supplier,'supplier');
    select * into partner from booking.lab_current_partners where supplier_id=supplier;
    if coalesce(partner.version,0) is distinct from expected_version then raise exception using errcode='BK010',message='lab_stale_partner'; end if;
    if partner.supplier_id is null then insert into booking.lab_partners values(supplier); end if;
    insert into booking.lab_partner_versions(supplier_id,version,specialties,contact,email,phone,lead_days,terms,active,actor)
    values(supplier,expected_version+1,btrim(p_data->>'specialties'),coalesce(btrim(p_data->>'contact'),''),
      coalesce(btrim(p_data->>'email'),''),coalesce(btrim(p_data->>'phone'),''),(p_data->>'days')::integer,
      coalesce(btrim(p_data->>'terms'),''),(p_data->>'active')::boolean,actor_id);
    result_id:=supplier;
  elsif op='service' then
    select * into partner from booking.lab_current_partners where supplier_id=supplier;
    if not found then raise exception using errcode='BK009',message='lab_partner_unavailable'; end if;
    if target is null then
      if expected_version is distinct from 0 then raise exception using errcode='BK010',message='lab_stale_service'; end if;
      insert into booking.lab_services(supplier_id,code) values(supplier,upper(btrim(p_data->>'code'))) returning id into target;
    else
      select * into catalog from booking.lab_current_services where id=target and supplier_id=supplier;
      if not found or catalog.version is distinct from expected_version then raise exception using errcode='BK010',message='lab_stale_service'; end if;
    end if;
    insert into booking.lab_service_versions(service_id,version,name,reference_price,lead_days,active,actor)
    values(target,expected_version+1,btrim(p_data->>'name'),(p_data->>'price')::bigint,(p_data->>'days')::integer,(p_data->>'active')::boolean,actor_id);
    result_id:=target;
  elsif op='create' then
    perform booking.treatment_require(s,'clinical.read');
    select * into plan from booking.treatment_plans p where p.id=plan_id and p.professional_id=(s->>'profissionalId')::uuid;
    select * into plan_item from booking.treatment_plan_items i where i.id=item_id and i.plan_id=plan.id;
    select * into catalog from booking.lab_current_services c where c.id=service and c.active;
    if plan.id is null or plan_item.id is null or catalog.id is null
      or not exists(select 1 from booking.lab_current_partners p where p.supplier_id=catalog.supplier_id and p.active) then
      raise exception using errcode='BK009',message='lab_source_unavailable';
    end if;
    perform booking.clinical_scope('clinical.read',plan.patient_id);
    perform 1 from booking.appointments a where a.id=appointment and a.patient_id=plan.patient_id
      and a.professional_id=plan.professional_id and a.status in ('confirmado','concluido') for share;
    if not found then raise exception using errcode='BK009',message='lab_appointment_unavailable'; end if;
    spec:=booking.lab_specification(p_data);
    if due<today then raise exception using errcode='BK005',message='lab_due_date'; end if;
    insert into booking.lab_orders(patient_id,professional_id,appointment_id,plan_id,item_id,clinical_record_id,service_id,service_version,
      supplier_id,expected_on,quantity,unit_cost)
    values(plan.patient_id,plan.professional_id,appointment,plan.id,plan_item.id,plan.record_id,catalog.id,catalog.version,
      catalog.supplier_id,coalesce(due,today+catalog.lead_days),(p_data->>'quantity')::integer,(p_data->>'price')::bigint) returning * into job;
    result_id:=job.id;
  else
    select * into job from booking.lab_orders where id=target for update;
    if not found then raise exception using errcode='BK009',message='lab_order_unavailable'; end if;
    if s->>'perfil'='dentista' then
      perform booking.treatment_require(s,'clinical.read',job.professional_id);
      perform booking.clinical_scope('clinical.read',job.patient_id);
    end if;
    if job.version is distinct from expected_version then raise exception using errcode='BK010',message='lab_stale_order'; end if;
    select * into latest from booking.lab_order_versions v where v.order_id=job.id and v.version=job.version;
    spec:=latest.specification;
    result_id:=job.id;
    if op in ('edit','transition','event','payable','cost','consume') and length(note)<2 then
      raise exception using errcode='BK005',message='lab_reason_required';
    end if;
    if op='edit' then
      if job.state<>'draft' or due<today then raise exception using errcode='BK008',message='lab_draft_required'; end if;
      spec:=booking.lab_specification(p_data);
      update booking.lab_orders set version=version+1,expected_on=coalesce(due,expected_on),
        quantity=(p_data->>'quantity')::integer,unit_cost=(p_data->>'price')::bigint where id=target returning * into job;
    elsif op='transition' then
      permission:=booking.lab_transition_grant(job.state,next_state);
      if permission is null then raise exception using errcode='BK008',message='lab_invalid_transition'; end if;
      perform booking.treatment_require(s,permission,job.professional_id);
      day:=coalesce(scheduled,today);
      if day>today or day<latest.effective_on or not isfinite(day)
        or (next_state='requested' and (day>job.expected_on or not booking.treatment_active_patient(job.patient_id))) then
        raise exception using errcode='BK005',message='lab_invalid_date';
      end if;
      if next_state='checked' and exists(select 1 from booking.lab_events e where e.order_id=target and e.kind='divergence'
        and not exists(select 1 from booking.lab_events r where r.related_id=e.id)) then
        raise exception using errcode='BK008',message='lab_unresolved_divergence';
      end if;
      if next_state='installed' then
        if p_data->'confirm' is distinct from 'true'::jsonb then raise exception using errcode='BK005',message='lab_explicit_installation'; end if;
        perform booking.lab_encounter(job,appointment,'installation');
        if day<>(select (starts_at at time zone 'America/Sao_Paulo')::date from booking.appointments where id=appointment) then
          raise exception using errcode='BK005',message='lab_installation_date';
        end if;
      end if;
      if next_state='adjustment' then
        insert into booking.lab_events(order_id,kind,effective_on,reason,actor)
        values(target,'rework',day,note,actor_id);
      end if;
      update booking.lab_orders set version=version+1,state=next_state,
        requested_on=case when next_state='requested' then day else requested_on end
        where id=target returning * into job;
    elsif op='event' then
      day:=coalesce(scheduled,today);
      if day>today or not isfinite(day) or day<coalesce(job.requested_on,latest.effective_on) or job.state in ('draft','cancelled')
        or (job.state='installed' and event_kind not in ('warranty','resolved'))
        or (event_kind='warranty' and job.state not in ('checked','installed')) then
        raise exception using errcode='BK008',message='lab_event_unavailable';
      end if;
      if event_kind='proof' then
        if job.state not in ('proof','adjustment') then raise exception using errcode='BK008',message='lab_proof_unavailable'; end if;
        perform booking.lab_encounter(job,appointment,'proof');
        if day<>(select (starts_at at time zone 'America/Sao_Paulo')::date from booking.appointments where id=appointment) then
          raise exception using errcode='BK005',message='lab_proof_date';
        end if;
      end if;
      if event_kind='resolved' then
        select * into related from booking.lab_events e where e.id=(p_data->>'related')::uuid
          and e.order_id=target and e.kind in ('divergence','warranty','rework','return');
        if not found or day<related.effective_on then raise exception using errcode='BK009',message='lab_event_unavailable'; end if;
      end if;
      insert into booking.lab_events(order_id,kind,effective_on,reason,related_id,appointment_id,actor)
      values(target,event_kind,day,note,related.id,case when event_kind='proof' then appointment end,actor_id) returning id into result_id;
    elsif op='schedule' then
      if job.state in ('draft','cancelled','installed') or event_kind not in ('proof','installation')
        or (event_kind='installation' and job.state not in ('received','checked'))
        or exists(select 1 from booking.lab_agenda_links l join booking.appointments a on a.id=booking.lab_current_appointment(l.appointment_id)
          where l.order_id=target and l.purpose=event_kind and a.status in ('solicitado','confirmado') and a.ends_at>statement_timestamp()) then
        raise exception using errcode='BK008',message='lab_schedule_unavailable';
      end if;
      payload:=booking_api.admin_agenda_command(md5('lab-agenda:'||p_key::text)::uuid,
        jsonb_build_object('op','create','professionalId',job.professional_id,'patientId',job.patient_id,
          'serviceId',service,'date',scheduled,'time',p_data->>'time'));
      appointment:=(payload->>'id')::uuid;
      insert into booking.lab_agenda_links(order_id,appointment_id,purpose,actor) values(target,appointment,event_kind,actor_id);
      result_id:=appointment;
    elsif op in ('payable','cost') then
      if job.state not in ('checked','installed') or job.total<=0
        or exists(select 1 from booking.lab_events e where e.order_id=target and e.kind in ('divergence','return')
          and not exists(select 1 from booking.lab_events r where r.related_id=e.id)) then
        raise exception using errcode='BK008',message='lab_acceptance_required';
      end if;
      select max(effective_on) into accepted_on from booking.lab_order_versions where order_id=target and state='checked';
      day:=coalesce(scheduled,today);
      perform booking.controller_lock_month(day);
      if day<accepted_on or day>today then raise exception using errcode='BK005',message='lab_cost_date'; end if;
      if not exists(select 1 from booking.controller_dimensions d where d.id=center and d.kind='center' and d.active) then
        raise exception using errcode='BK005',message='lab_center_unavailable';
      end if;
      if op='payable' then
        perform booking.treatment_require(s,'finance.read');
        perform booking.treatment_require(s,'finance.create');
        if parts not between 1 and least(job.total,48) or due<day then raise exception using errcode='BK005',message='lab_invalid_installments'; end if;
        insert into booking.finance_titles(kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
        values('payable','Serviço laboratorial',job.supplier_id,booking.finance_catalog_id((p_data->>'category')::uuid,'category'),
          job.total,0,0,0,day,actor_id) returning id into result_id;
        perform booking.finance_split(result_id,due,null,booking.treatment_installments(job.total,0,parts),0,job.total);
        insert into booking.lab_payables(order_id,title_id,actor) values(target,result_id,actor_id);
        insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
        select result_id,a.id,center,'Classificação de origem laboratorial',actor_id from booking.controller_dimensions a
        where a.kind='account' and a.code='3.2';
      else
        perform booking.treatment_require(s,'controller.read');
        perform booking.treatment_require(s,'controller.classify');
        insert into booking.lab_costs(order_id,center_id,effective_on,amount,reason,actor)
        values(target,center,day,job.total,note,actor_id) returning id into result_id;
      end if;
    elsif op='consume' then
      if job.state not in ('proof','adjustment','checked','installed') then
        raise exception using errcode='BK008',message='lab_consumption_unavailable';
      end if;
      perform booking.lab_encounter(job,appointment,case when job.state in ('proof','adjustment') then 'proof' else 'installation' end);
      payload:=booking_api.admin_inventory_write(md5('lab-stock:'||p_key::text)::uuid,
        jsonb_build_object('op','move','kind','consume','id',p_data->>'lot','quantity',(p_data->>'quantity')::bigint,'date',scheduled,
          'center',center,'appointment',appointment,'procedure',(select procedure_id from booking.treatment_plan_items where id=job.item_id),
          'confirm',p_data->'confirm','reason',note));
      result_id:=(payload->>'id')::uuid;
      insert into booking.lab_stock_links values(job.id,result_id,actor_id,clock_timestamp());
    end if;
  end if;

  if op in ('create','edit','transition') then
    insert into booking.lab_order_versions(order_id,version,state,action,effective_on,expected_on,quantity,unit_cost,specification,note,actor,performed_at_appointment)
    values(job.id,job.version,job.state,op,day,job.expected_on,job.quantity,job.unit_cost,spec,note,actor_id,
      case when next_state='installed' then appointment end);
  end if;
  result:=jsonb_build_object('id',result_id);
  insert into booking.lab_commands values(actor_id,p_key,fingerprint,result||case when op='transition' then
    jsonb_build_object('grant',permission) else '{}'::jsonb end);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(actor_id,'lab.change',result_id,gen_random_uuid(),'permitido',jsonb_strip_nulls(
    jsonb_build_object('categoria','laboratorio','operacao',op,'ordem',job.id,'etapa',next_state,'tipo',event_kind)));
  return result;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='lab_invalid_fields';
when unique_violation then
  raise exception using errcode='BK010',message='lab_duplicate';
end;
$$;

create function booking_api.admin_lab_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  patient uuid:=(p_data->>'patient')::uuid;
  supplier uuid:=(p_data->>'supplier')::uuid;
  plan_filter uuid:=(p_data->>'plan')::uuid;
  professional uuid:=(s->>'profissionalId')::uuid;
  role_name text:=s->>'perfil';
  can_patient boolean:=role_name<>'financeiro' and s->'permissoes' ? 'patients.read';
  clinical boolean:=role_name='dentista' and s->'permissoes' ? 'clinical.read';
  technical boolean:=clinical or (role_name='administrador' and s->'permissoes' ? 'lab.inspect');
  financial boolean:=s->'permissoes' ?| array['lab.finance','lab.manage','lab.request'];
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  day_from date:=coalesce((p_data->>'from')::date,today-30);
  day_to date:=coalesce((p_data->>'to')::date,today+30);
  state_filter text:=coalesce(p_data->>'state','all');
  q text:=lower(btrim(coalesce(p_data->>'search','')));
  page_no integer:=coalesce((p_data->>'page')::integer,0);
  job booking.lab_orders;
begin
  perform booking.treatment_require(s,'lab.read');
  if role_name='dentista' then perform booking.clinical_scope('clinical.read'); end if;
  if op='recover' then
    perform pg_advisory_xact_lock(2000,0);
    return (select c.result-'grant' from booking.lab_commands c where c.actor=auth.uid() and c.key=target);
  end if;
  if patient is not null then
    if clinical then perform booking.clinical_scope('clinical.read',patient);
    elsif can_patient then
      if not exists(select 1 from booking.patients p where p.id=patient and p.anonymized_at is null) then
        raise exception using errcode='BK009',message='lab_patient_unavailable';
      end if;
    else raise exception using errcode='42501',message='lab_patient_denied';
    end if;
  end if;
  if plan_filter is not null and not clinical then raise exception using errcode='42501',message='lab_plan_denied'; end if;
  if not isfinite(day_from) or not isfinite(day_to) or day_from>day_to or day_to-day_from>3660
    or page_no not between 0 and 10000 or length(q)>120 then
    raise exception using errcode='BK005',message='lab_invalid_filter';
  end if;
  case op
  when 'options' then
    return jsonb_build_object(
      'suppliers',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from (
        select id,name from booking.finance_catalog where kind='supplier' and s->'permissoes' ? 'lab.manage'
      ) c),'[]'),
      'partners',coalesce((select jsonb_agg(jsonb_build_object('id',p.supplier_id,'name',f.name,'version',p.version,
        'active',p.active,'days',p.lead_days,'specialties',p.specialties,
        'contact',case when role_name<>'dentista' then p.contact end,'email',case when role_name<>'dentista' then p.email end,
        'phone',case when role_name<>'dentista' then p.phone end,'terms',case when financial then p.terms end) order by f.name,f.id)
        from booking.lab_current_partners p join booking.finance_catalog f on f.id=p.supplier_id),'[]'),
      'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'supplier',c.supplier_id,'code',c.code,'version',c.version,
        'name',c.name,'price',case when financial then c.reference_price end,'days',c.lead_days,'active',c.active and p.active)
        order by c.name,c.id) from booking.lab_current_services c join booking.lab_current_partners p on p.supplier_id=c.supplier_id),'[]'),
      'categories',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from (
        select id,name from booking.finance_catalog where kind='category' and s->'permissoes' ? 'lab.finance'
      ) c),'[]'),
      'centers',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from (
        select id,name from booking.controller_dimensions where kind='center' and active
          and (s->'permissoes' ? 'lab.finance' or clinical)
      ) c),'[]'),
      'agendaServices',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from (
        select id,display_name as name from booking.services where active and s->'permissoes' ? 'lab.schedule'
      ) c),'[]'),
      'plans',coalesce((select jsonb_agg(to_jsonb(p) order by created_at desc,id) from (
        select p.id,p.title,p.created_at,p.patient_id,coalesce(x.full_name,'Pessoa atendida') as patient,
          (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',t.name) order by i.stage,i.id),'[]')
            from booking.treatment_plan_items i join booking.treatment_procedures t on t.id=i.procedure_id where i.plan_id=p.id) as items,
          (select coalesce(jsonb_agg(to_jsonb(a) order by starts_at desc,id),'[]') from (
            select a.id,a.starts_at,a.protocol from booking.appointments a
            where a.patient_id=p.patient_id and a.professional_id=p.professional_id and a.status in ('confirmado','concluido')
            order by a.starts_at desc,a.id limit 40
          ) a) as appointments
        from booking.treatment_plans p join booking.patients x on x.id=p.patient_id and x.anonymized_at is null
        where clinical and p.professional_id=professional and (patient is null or p.patient_id=patient)
          and (plan_filter is null or p.id=plan_filter)
        order by p.created_at desc,p.id offset page_no*25 limit 25
      ) p),'[]'));
  when 'partner-history' then
    perform booking.treatment_require(s,'lab.manage');
    return jsonb_build_object('partner',coalesce((select jsonb_agg(to_jsonb(v) order by version desc)
      from booking.lab_partner_versions v where v.supplier_id=target),'[]'),
      'catalog',coalesce((select jsonb_agg(to_jsonb(v) order by code,version desc) from (
        select l.code,v.version,v.name,v.reference_price,v.lead_days,v.active,v.actor,v.created_at
        from booking.lab_services l join booking.lab_service_versions v on v.service_id=l.id where l.supplier_id=target
      ) v),'[]'));
  when 'orders','metrics' then
    return (
      with visible as (
        select o.id,o.number,o.state,o.expected_on,o.requested_on,o.version,o.created_at,c.name as work,f.name as laboratory,
          case when can_patient or clinical then p.full_name end as patient,
          case when financial then o.total end as total,
          (o.expected_on<today and o.state not in ('received','checked','installed','cancelled')) as overdue,
          (select min(v.effective_on) from booking.lab_order_versions v where v.order_id=o.id and v.state='sent') as sent_on,
          (select max(v.effective_on) from booking.lab_order_versions v where v.order_id=o.id and v.state='finished') as finished_on,
          (select min(v.effective_on) from booking.lab_order_versions v where v.order_id=o.id and v.state='received') as received_on,
          (select count(*) from booking.lab_events e where e.order_id=o.id and e.kind='rework' and e.effective_on between day_from and day_to) as reworks,
          case when financial then coalesce((select sum(k.amount) from booking.lab_costs k where k.order_id=o.id and k.effective_on between day_from and day_to),0) end as cost
        from booking.lab_orders o join booking.finance_catalog f on f.id=o.supplier_id
        join booking.lab_service_versions c on c.service_id=o.service_id and c.version=o.service_version
        join booking.patients p on p.id=o.patient_id
        where (role_name<>'dentista' or (o.professional_id=professional and p.anonymized_at is null))
          and (patient is null or o.patient_id=patient) and (supplier is null or o.supplier_id=supplier)
          and (plan_filter is null or o.plan_id=plan_filter)
          and (state_filter='all' or state_filter=o.state or (state_filter='overdue' and o.expected_on<today
            and o.state not in ('received','checked','installed','cancelled')))
          and (q='' or strpos(lower('os-'||o.number||' '||f.name||' '||c.name),q)>0
            or ((can_patient or clinical) and strpos(lower(p.full_name),q)>0))
      )
      select case when op='orders' then (select coalesce(jsonb_agg(to_jsonb(v) order by created_at desc,id),'[]') from (
        select v.id,v.number,v.state,v.expected_on,v.requested_on,v.version,v.created_at,v.work,v.laboratory,v.patient,v.total,v.overdue
        from visible v order by v.created_at desc,v.id offset page_no*25 limit 25
      ) v) else jsonb_build_object(
        'stages',coalesce((select jsonb_object_agg(state,total) from (select state,count(*) total from visible group by state) a),'{}'),
        'due',count(*) filter(where expected_on between day_from and day_to and state not in ('received','checked','installed','cancelled')),
        'late',count(*) filter(where overdue),
        'production',round(avg(finished_on-sent_on) filter(where finished_on between day_from and day_to),2),
        'reworks',coalesce(sum(reworks),0),'cost',case when financial then coalesce(sum(cost),0) end,
        'suppliers',coalesce((select jsonb_agg(to_jsonb(t) order by laboratory) from (
          select laboratory,count(*) filter(where received_on between day_from and day_to) as delivered,
            count(*) filter(where received_on between day_from and day_to and received_on<=expected_on) as on_time,
            count(*) filter(where overdue) as late, sum(reworks) as reworks,sum(cost) as cost
          from visible group by laboratory order by laboratory offset page_no*25 limit 25
        ) t),'[]')
      ) end from visible
    );
  when 'order' then
    select * into job from booking.lab_orders where id=target;
    if not found or (role_name='dentista' and job.professional_id is distinct from professional) then
      raise exception using errcode='BK009',message='lab_order_unavailable';
    end if;
    if clinical then perform booking.clinical_scope('clinical.read',job.patient_id); end if;
    return jsonb_build_object('id',job.id,'number',job.number,'version',job.version,'state',job.state,
      'expected_on',job.expected_on,'requested_on',job.requested_on,'quantity',job.quantity,
      'price',case when financial then job.unit_cost end,'total',case when financial then job.total end,
      'work',(select name from booking.lab_service_versions where service_id=job.service_id and version=job.service_version),
      'laboratory',(select name from booking.finance_catalog where id=job.supplier_id),
      'patient',case when can_patient or clinical then (select full_name from booking.patients where id=job.patient_id) end,
      'professional',case when role_name<>'financeiro' then (select display_name from booking.professionals where id=job.professional_id) end,
      'patient_id',case when can_patient or clinical then job.patient_id end,
      'plan',case when clinical then job.plan_id end,
      'origin_appointment',case when technical then booking.lab_current_appointment(job.appointment_id) end,
      'record',case when clinical then job.clinical_record_id end,
      'payable',case when s->'permissoes' ? 'lab.finance' then (select title_id from booking.lab_payables l where l.order_id=job.id) end,
      'cost',case when s->'permissoes' ? 'lab.finance' then (select jsonb_build_object('id',k.id,'date',k.effective_on,'amount',k.amount)
        from booking.lab_costs k where k.order_id=job.id) end,
      'versions',coalesce((select jsonb_agg(jsonb_build_object('version',v.version,'state',v.state,'action',v.action,'date',v.effective_on,
        'expected_on',v.expected_on,'quantity',v.quantity,'price',case when financial then v.unit_cost end,
        'specification',case when technical then v.specification end,
        'note',case when technical then v.note end,
        'appointment',case when technical then v.performed_at_appointment end,'actor',v.actor) order by v.version desc)
        from booking.lab_order_versions v where v.order_id=job.id),'[]'),
      'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'kind',e.kind,'date',e.effective_on,'actor',e.actor,
        'reason',case when technical then e.reason end,'related',e.related_id,
        'resolved',exists(select 1 from booking.lab_events r where r.related_id=e.id))
        order by e.created_at desc,e.id) from booking.lab_events e where e.order_id=job.id),'[]'),
      'appointments',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'purpose',l.purpose,'starts_at',a.starts_at,'status',a.status) order by a.starts_at)
        from booking.lab_agenda_links l join booking.appointments a on a.id=booking.lab_current_appointment(l.appointment_id) where l.order_id=job.id and role_name<>'financeiro'),'[]'),
      'stock',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'date',m.effective_on,'quantity',-m.quantity,'name',t.name,'unit',t.consumption_unit)
        order by m.created_at) from booking.lab_stock_links l join booking.inventory_movements m on m.id=l.movement_id
        join booking.inventory_materials t on t.id=m.material_id where l.order_id=job.id and role_name<>'financeiro'),'[]'));
  else raise exception using errcode='BK005',message='lab_invalid_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='lab_invalid_query';
end;
$$;

create function booking.lab_finance_guard() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from booking.lab_payables where title_id=new.title_id) then
    if tg_table_name='controller_recognition' then
      raise exception using errcode='BK008',message='lab_recognition_has_own_source';
    end if;
    if new.account_id is distinct from (select id from booking.controller_dimensions where kind='account' and code='3.2') then
      raise exception using errcode='BK008',message='lab_cost_classification';
    end if;
  end if;
  return new;
end;
$$;
create trigger lab_finance_guard before insert on booking.controller_recognition for each row execute function booking.lab_finance_guard();
create trigger lab_finance_guard before insert on booking.controller_classifications for each row execute function booking.lab_finance_guard();

revoke all on function booking.lab_specification(jsonb),booking.lab_transition_grant(text,text),booking.lab_encounter(booking.lab_orders,uuid,text),
  booking.lab_finance_guard(),booking.lab_current_appointment(uuid) from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_context(),booking_api.admin_lab_query(jsonb),booking_api.admin_lab_write(uuid,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.admin_lab_query(jsonb),booking_api.admin_lab_write(uuid,jsonb) to authenticated;

-- Laboratory cost enters the accrual DRE once. Its payable remains a cash source.
create or replace function booking.controller_report(p_from date,p_to date,p_regime text,p_center uuid) returns jsonb
language sql stable set search_path='' as $$
  with classified as (
    select a.*,coalesce(d.bucket,'unclassified') as bucket
    from booking.controller_activity a
    left join lateral (select account_id,center_id from booking.controller_classifications
      where title_id=a.title_id order by seq desc limit 1) cl on true
    left join booking.controller_dimensions d on d.id=cl.account_id
    where a.regime=p_regime and a.effective_on between p_from and p_to and (p_center is null or cl.center_id=p_center)
    union all
    select 'accrual',m.effective_on,m.id,null,null,-m.direct_cost,0,0,'direct'
    from booking.inventory_movements m
    where p_regime='accrual' and m.direct_cost<>0 and m.effective_on between p_from and p_to
      and (p_center is null or p_center=m.center_id)
    union all
    select 'accrual',k.effective_on,k.id,null,null,-k.amount,0,0,'direct'
    from booking.lab_costs k
    where p_regime='accrual' and k.effective_on between p_from and p_to
      and (p_center is null or p_center=k.center_id)
  ), totals as (
    select coalesce(sum(amount) filter(where bucket='revenue'),0) as gross,
      coalesce(sum(amount) filter(where bucket='deduction'),0)+coalesce(sum(deduction) filter(where bucket='revenue'),0) as deductions,
      coalesce(sum(amount) filter(where bucket='direct'),0) as direct,
      coalesce(sum(amount) filter(where bucket='admin'),0) as admin,
      coalesce(sum(amount) filter(where bucket='commercial'),0) as commercial,
      coalesce(sum(amount) filter(where bucket='financial'),0)+coalesce(sum(fee),0) as financial,
      coalesce(sum(amount+deduction) filter(where bucket='other'),0) as other,
      coalesce(sum(amount) filter(where bucket='unclassified'),0) as unclassified,
      count(*) filter(where bucket='unclassified') as unclassified_count
    from classified
  ), metrics as (
    select *,gross+deductions as net,gross+deductions+direct as gross_result,
      gross+deductions+direct+admin+commercial as operating,
      gross+deductions+direct+admin+commercial+financial+other as result from totals
  )
  select to_jsonb(metrics)||jsonb_build_object(
    'gross_margin',round(100*gross_result/nullif(net,0),2),
    'operating_margin',round(100*operating/nullif(net,0),2),
    'margin',round(100*result/nullif(net,0),2)) from metrics;
$$;

create or replace function booking_api.admin_controller_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  account uuid:=(p_data->>'account')::uuid;
  center uuid:=(p_data->>'center')::uuid;
  target uuid:=(p_data->>'id')::uuid;
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  month_start date:=booking.controller_month(coalesce((p_data->>'date')::date,today));
  start_date date:=coalesce((p_data->>'from')::date,month_start);
  end_date date:=coalesce((p_data->>'to')::date,(month_start+interval '1 month - 1 day')::date);
  regime text:=coalesce(p_data->>'regime','cash');
  page_no integer:=coalesce((p_data->>'page')::integer,0);
begin
  perform booking.treatment_require(scope,'controller.read');
  if op='recover' then
    perform pg_advisory_xact_lock(1800,0);
    return (select result from booking.controller_commands where actor=auth.uid() and key=target);
  end if;
  if not isfinite(start_date) or not isfinite(end_date) or start_date>end_date
    or end_date-start_date>3660 or page_no not between 0 and 10000 or regime not in ('cash','accrual') then
    raise exception using errcode='BK005',message='controller_invalid_filter';
  end if;
  case op
  when 'options' then
    return jsonb_build_object('dimensions',coalesce((select jsonb_agg(to_jsonb(d) order by kind,code) from booking.controller_dimensions d),'[]'),
      'banks',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name) order by name)
      from booking.finance_catalog where kind='account' and code is distinct from 'cash'),'[]'));
  when 'report','export' then
    if op='export' then perform booking.treatment_require(scope,'controller.export'); end if;
    if center is not null and not exists(select 1 from booking.controller_dimensions where id=center and kind='center') then
      raise exception using errcode='BK009',message='controller_center_unavailable';
    end if;
    return booking.controller_report(start_date,end_date,regime,center)||jsonb_build_object('from',start_date,'to',end_date,'regime',regime,
      'center',(select name from booking.controller_dimensions where id=center and kind='center'),
      'monthly',coalesce((select jsonb_agg(
        jsonb_build_object('month',g.month::date,'goal',case when center is null then
          (select jsonb_build_object('revenue',revenue,'result',result) from booking.controller_goals where month=g.month::date order by seq desc limit 1) end,
          'actual',booking.controller_report(greatest(start_date,g.month::date),least(end_date,(g.month+interval '1 month - 1 day')::date),regime,center)) order by g.month)
        from generate_series(booking.controller_month(start_date)::timestamp,booking.controller_month(end_date)::timestamp,interval '1 month') g(month)),'[]'),
      'without_competence',coalesce((select count(*) from booking.finance_titles t
        left join lateral (select c.center_id from booking.controller_classifications c where c.title_id=t.id order by c.seq desc limit 1) cl on true
        where not exists(select 1 from booking.inventory_payables p where p.title_id=t.id)
        and not exists(select 1 from booking.lab_payables p where p.title_id=t.id)
        and t.competency between start_date and end_date and (center is null or cl.center_id=center)
        and exists(select 1 from booking.finance_balances b where b.title_id=t.id and b.status<>'cancelled')
        and not exists(select 1 from booking.controller_recognition r where r.title_id=t.id and r.reversed_id is null
          and not exists(select 1 from booking.controller_recognition x where x.reversed_id=r.id))),0));
  when 'titles' then
    return (select coalesce(jsonb_agg(to_jsonb(rows) order by competency desc,id),'[]') from (
      select t.id,t.kind,t.description,t.competency,t.total,cl.account_id,cl.center_id,r.id as recognition,
        r.effective_on as recognized_on
      from booking.finance_titles t left join lateral (
        select c.account_id,c.center_id from booking.controller_classifications c where c.title_id=t.id order by seq desc limit 1
      ) cl on true left join lateral (
        select x.id,x.effective_on from booking.controller_recognition x where x.title_id=t.id and x.reversed_id is null
          and not exists(select 1 from booking.controller_recognition y where y.reversed_id=x.id) order by x.created_at desc limit 1
      ) r on true
      where not exists(select 1 from booking.inventory_payables p where p.title_id=t.id)
        and not exists(select 1 from booking.lab_payables p where p.title_id=t.id)
        and t.competency between start_date and end_date and (not coalesce((p_data->>'pending')::boolean,false) or cl.account_id is null or r.id is null)
      order by competency desc,t.id offset page_no*25 limit 25
    ) rows);
  when 'history' then
    return jsonb_build_object(
      'classifications',coalesce((select jsonb_agg(to_jsonb(c) order by seq desc) from booking.controller_classifications c where title_id=target),'[]'),
      'recognitions',coalesce((select jsonb_agg(to_jsonb(r) order by created_at desc,id) from booking.controller_recognition r where title_id=target),'[]'));
  when 'month' then
    return jsonb_build_object('month',month_start,'banks',booking.controller_bank_review(month_start),
      'closed',coalesce((select closed from booking.controller_periods where month=month_start order by seq desc limit 1),false),
      'history',coalesce((select jsonb_agg(to_jsonb(p) order by seq desc) from booking.controller_periods p where month=month_start),'[]'),
      'goals',coalesce((select jsonb_agg(to_jsonb(g) order by seq desc) from booking.controller_goals g where month=month_start),'[]'),
      'unclassified',booking.controller_report(month_start,(month_start+interval '1 month - 1 day')::date,'cash',null)->'unclassified_count');
  when 'bank' then
    perform booking.finance_catalog_id(account,'account');
    return (
      with unmatched_statements as (
        select s.id,s.booked_on,s.amount,s.reference from booking.controller_statement s
        where s.account_id=account and s.booked_on between start_date and end_date
          and not exists(select 1 from booking.controller_active_matches m where m.account_id=account and m.statement_ids @> array[s.id])
        order by s.booked_on,s.id offset page_no*50 limit 50
      ), available_cash as (
        select c.id,c.effective_on,c.amount,c.kind from booking.finance_cash c
        where c.account_id=account and c.amount<>0 and c.kind<>'opening' and c.effective_on between start_date and end_date
          and not exists(select 1 from booking.controller_active_matches m where m.account_id=account and m.cash_ids @> array[c.id])
        order by c.effective_on,c.id offset page_no*50 limit 50
      )
      select jsonb_build_object(
        'statements',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('suggested',(
          select c.id from available_cash c where c.amount=s.amount and abs(c.effective_on-s.booked_on)<=3
          order by (c.id::text=lower(s.reference)) desc,abs(c.effective_on-s.booked_on),c.effective_on,c.id limit 1)) order by booked_on,id) from unmatched_statements s),'[]'),
        'movements',coalesce((select jsonb_agg(to_jsonb(c) order by effective_on,id) from available_cash c),'[]'),
        'history',coalesce((select jsonb_agg(to_jsonb(h) order by created_at desc,id) from (
          select m.*,u.created_at as undone_at,u.reason as undo_reason,u.actor as undo_actor,
            (select sum(s.amount) from booking.controller_statement s where s.id=any(m.statement_ids)) as statement_total,
            (select sum(c.amount) from booking.finance_cash c where c.account_id=m.account_id and c.id=any(m.cash_ids)) as internal_total
          from booking.controller_matches m left join booking.controller_unmatches u on u.match_id=m.id
          where m.account_id=account and exists(select 1 from booking.controller_statement s where s.id=any(m.statement_ids)
            and s.booked_on between start_date and end_date)
          order by m.created_at desc,m.id offset page_no*50 limit 50) h),'[]'),
        'balances',coalesce((select jsonb_agg(to_jsonb(b) order by seq desc) from booking.controller_confirmations b
          where b.account_id=account and b.month=month_start),'[]')
      )
    );
  else raise exception using errcode='BK005',message='controller_invalid_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='controller_invalid_query';
end;
$$;
