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
  'procedures.write','plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel'
]);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v151;
revoke all on function booking.admin_context_v151() from public,anon,authenticated,service_role;
create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v151();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'dentista' then array['plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel']
    when 'recepcao' then array['budgets.read','budgets.write','budgets.decide','budgets.cancel']
    when 'administrador' then array['procedures.write','budgets.read','budgets.write','budgets.decide','budgets.cancel']
    when 'financeiro' then array['budgets.read']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(grant_name order by grant_name) from booking.admin_users u cross join unnest(allowed) grant_name
    where u.user_id=auth.uid() and grant_name=any(u.permissions)
    and (grant_name not in ('plans.read','plans.write') or scope->'permissoes' ? 'clinical.read')
  ),'[]'::jsonb));
end;
$$;

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read'
));

-- Procedure codes are internal. The booking catalog continues to control availability.
create table booking.treatment_procedures (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{1,23}$'),
  name text not null check (length(btrim(name)) between 2 and 120),
  category text not null check (length(btrim(category)) between 2 and 65),
  description text not null check (length(description)<=1500),
  price integer not null check (price between 0 and 100000000),
  minutes integer check (minutes between 1 and 1440),
  active boolean not null default true,
  version integer not null default 1,
  updated_at timestamptz not null default clock_timestamp()
);
create table booking.treatment_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients,
  professional_id uuid not null references booking.professionals,
  record_id uuid not null references booking.clinical_records,
  title text not null check (length(btrim(title)) between 2 and 120),
  version integer not null default 1,
  author_id uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index treatment_plans_patient on booking.treatment_plans(patient_id,professional_id);
create table booking.treatment_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references booking.treatment_plans,
  procedure_id uuid not null references booking.treatment_procedures,
  tooth_event_id uuid references booking.clinical_tooth_events,
  tooth integer check (
    tooth between 11 and 48 and tooth % 10 between 1 and 8
    or tooth between 51 and 85 and tooth % 10 between 1 and 5
  ),
  surfaces text[] not null default '{}',
  stage integer not null check (stage between 1 and 99),
  priority text not null check (priority in ('routine','priority','urgent')),
  quantity integer not null check (quantity between 1 and 99),
  notes text not null check (length(notes)<=1200),
  performed_at timestamptz,
  performed_by uuid references auth.users,
  performance_record_id uuid references booking.clinical_records,
  unique(plan_id,tooth_event_id),
  check (surfaces <@ array['M','D','V','L','O','I']
    and (tooth is not null or cardinality(surfaces)=0)
    and (not ('O'=any(surfaces)) or tooth % 10>=4)
    and (not ('I'=any(surfaces)) or tooth % 10<=3)),
  check ((performed_at is null)=(performed_by is null) and (performed_at is null)=(performance_record_id is null))
);
create index treatment_plan_items_plan on booking.treatment_plan_items(plan_id,stage,id);

create table booking.treatment_budgets (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references booking.treatment_plans,
  replaces_id uuid unique references booking.treatment_budgets,
  superseded_by uuid references booking.treatment_budgets,
  author_id uuid not null references auth.users,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft','presented','partial','approved','declined','expired','cancelled')),
  created_at timestamptz not null default clock_timestamp()
);
create index treatment_budgets_plan on booking.treatment_budgets(plan_id,created_at desc,id);
create table booking.treatment_budget_versions (
  budget_id uuid not null references booking.treatment_budgets,
  version integer not null,
  status text not null,
  terms jsonb not null,
  acceptance jsonb,
  author_id uuid not null references auth.users,
  operation text not null,
  reason text,
  created_at timestamptz not null default clock_timestamp(),
  primary key(budget_id,version)
);
create trigger treatment_budget_versions_immutable before update or delete on booking.treatment_budget_versions
for each row execute function booking.clinical_immutable();
create trigger treatment_budget_no_delete before delete on booking.treatment_budgets
for each row execute function booking.clinical_immutable();

alter table booking.treatment_procedures enable row level security;
alter table booking.treatment_plans enable row level security;
alter table booking.treatment_plan_items enable row level security;
alter table booking.treatment_budgets enable row level security;
alter table booking.treatment_budget_versions enable row level security;
revoke all on booking.treatment_procedures,booking.treatment_plans,booking.treatment_plan_items,
  booking.treatment_budgets,booking.treatment_budget_versions from public,anon,authenticated,service_role;

create function booking.treatment_require(p_scope jsonb,p_grant text,p_professional uuid default null)
returns void language plpgsql stable set search_path='' as $$
begin
  if not coalesce(p_scope->>'estado'='autorizado' and p_scope->'permissoes' ? p_grant,false)
    or (p_professional is not null and p_scope->>'perfil'='dentista'
      and (p_scope->>'profissionalId')::uuid is distinct from p_professional) then
    raise exception using errcode='42501',message='treatment_access_denied';
  end if;
end;
$$;

create function booking.treatment_active_patient(p_id uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from booking.patients where id=p_id and anonymized_at is null);
$$;

create function booking.treatment_plan_scope(p_scope jsonb,p_plan booking.treatment_plans,p_grant text)
returns void language plpgsql stable set search_path='' as $$
begin
  if p_plan.id is null or not booking.treatment_active_patient(p_plan.patient_id) then
    raise exception using errcode='BK009',message='plan_unavailable'; end if;
  perform booking.treatment_require(p_scope,p_grant,p_plan.professional_id);
  if p_grant like 'plans.%' then
    if booking.clinical_scope('clinical.read',p_plan.patient_id) is distinct from p_plan.professional_id then
      raise exception using errcode='42501',message='clinical_scope_denied'; end if;
  end if;
end;
$$;

create function booking.treatment_effective_status(p_status text,p_terms jsonb)
returns text language sql stable set search_path='' as $$
  select case when p_status='presented' and (p_terms->>'validUntil')::date <
    (statement_timestamp() at time zone 'America/Sao_Paulo')::date then 'expired' else p_status end;
$$;

-- Split cents by quotient and remainder so the installments always sum to the exact balance.
create function booking.treatment_installments(p_total bigint,p_entry bigint,p_count integer)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg((p_total-p_entry)/p_count+case when n<=(p_total-p_entry)%p_count then 1 else 0 end order by n),'[]')
  from generate_series(1,p_count) n;
$$;

create function booking.treatment_budget_terms(p_plan uuid,p_data jsonb,p_prior jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  line jsonb; item booking.treatment_plan_items; proc booking.treatment_procedures; previous jsonb;
  unit bigint; qty integer; discount bigint; gross bigint; amount bigint;
  subtotal bigint:=0; discounts bigint:=0; items jsonb:='[]';
  global_discount bigint:=(p_data->>'discount')::bigint;
  entry bigint:=(p_data->>'entry')::bigint;
  installments integer:=(p_data->>'installments')::integer;
  valid_until date:=(p_data->>'validUntil')::date;
  net bigint; total bigint;
begin
  if jsonb_typeof(p_data->'items') is distinct from 'array' or global_discount is null or entry is null
    or installments is null or valid_until is null or not isfinite(valid_until)
    or valid_until < (statement_timestamp() at time zone 'America/Sao_Paulo')::date
    or valid_until > (statement_timestamp() at time zone 'America/Sao_Paulo')::date+730
    or global_discount<0 or entry<0 or installments not between 0 and 48
    or length(coalesce(p_data->>'paymentNotes',''))>500 then
    raise exception using errcode='BK005',message='invalid_budget_terms';
  end if;
  if jsonb_array_length(p_data->'items') not between 1 and 32 then
    raise exception using errcode='BK005',message='invalid_budget_terms'; end if;
  for line in select value from jsonb_array_elements(p_data->'items') loop
    select * into item from booking.treatment_plan_items where id=(line->>'item')::uuid and plan_id=p_plan;
    if not found or exists( select 1 from jsonb_array_elements(items) x where x->>'item'=item.id::text) then
      raise exception using errcode='BK005',message='invalid_budget_item'; end if;
    select * into proc from booking.treatment_procedures where id=item.procedure_id;
    select x into previous from jsonb_array_elements(coalesce(p_prior->'items','[]')) x where x->>'item'=item.id::text;
    if previous is null and not proc.active then raise exception using errcode='BK005',message='inactive_procedure'; end if;
    unit:=coalesce((line->>'unit')::bigint,(previous->>'unit')::bigint,proc.price);
    qty:=(line->>'quantity')::integer;
    discount:=(line->>'discount')::bigint;
    if unit not between 0 and 100000000 or qty is null or qty not between 1 and item.quantity or discount is null
      or discount not between 0 and unit*qty then raise exception using errcode='BK005',message='invalid_budget_item'; end if;
    gross:=unit*qty;
    amount:=gross-discount;
    subtotal:=subtotal+gross;
    discounts:=discounts+discount;
    items:=items||jsonb_build_array(jsonb_build_object('item',item.id,'code',coalesce(previous->>'code',proc.code),
      'name',coalesce(previous->>'name',proc.name),'quantity',qty,'unit',unit,'discount',discount,'amount',amount));
  end loop;
  net:=subtotal-discounts;
  total:=net-global_discount;
  if global_discount>net or entry>total or (total=entry and installments<>0) or (total>entry and installments not between 1 and total-entry)
    then raise exception using errcode='BK005',message='invalid_budget_totals'; end if;
  return jsonb_build_object('items',items,'subtotal',subtotal,'itemDiscounts',discounts,'discount',global_discount,
    'net',net,'total',total,'entry',entry,'installments',booking.treatment_installments(total,entry,installments),
    'validUntil',valid_until,'paymentNotes',coalesce(p_data->>'paymentNotes',''));
end;
$$;

create function booking.treatment_acceptance(p_terms jsonb,p_selected jsonb,p_actor uuid,p_reason text)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  items jsonb; accepted_sum bigint; reduction bigint; total bigint; entry bigint; installments integer;
begin
  if jsonb_typeof(p_selected) is distinct from 'array' or p_reason is null or length(btrim(p_reason)) not between 1 and 500 then
    raise exception using errcode='BK005',message='invalid_acceptance'; end if;
  select jsonb_agg(line order by pos),sum((line->>'amount')::bigint) into items,accepted_sum
    from jsonb_array_elements(p_terms->'items') with ordinality x(line,pos) where p_selected ? (line->>'item');
  if items is null or jsonb_array_length(items)<>jsonb_array_length(p_selected) then
    raise exception using errcode='BK005',message='invalid_acceptance_items'; end if;
  -- Proportional overall discount, rounding half up once on the accepted subtotal.
  reduction:=coalesce(div(2::numeric*(p_terms->>'discount')::bigint*accepted_sum+(p_terms->>'net')::bigint,
    nullif(2*(p_terms->>'net')::bigint,0)),0);
  total:=accepted_sum-reduction;
  entry:=least((p_terms->>'entry')::bigint,total);
  installments:=least(jsonb_array_length(p_terms->'installments'),total-entry);
  return jsonb_build_object('items',items,'discount',reduction,'total',total,'entry',entry,
    'installments',booking.treatment_installments(total,entry,installments),'actor',p_actor,
    'date',clock_timestamp(),'manifestation',btrim(p_reason));
end;
$$;

create function booking_api.admin_treatment_write(p_key uuid,p_data jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  actor uuid:=auth.uid();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  expected integer:=(p_data->>'version')::integer;
  fingerprint bytea;
  saved booking.clinical_commands;
  reason text:=nullif(btrim(p_data->>'reason'),'');
  clinician booking.clinical_records;
  plan booking.treatment_plans;
  proc booking.treatment_procedures;
  item booking.treatment_plan_items;
  event booking.clinical_tooth_events;
  budget booking.treatment_budgets;
  previous booking.treatment_budget_versions;
  result uuid;
  parent uuid;
  active_predecessor uuid;
  grant_name text;
  next_status text;
  terms jsonb;
  next_acceptance jsonb;
  target_tooth integer;
  target_surfaces text[];
begin
  grant_name:=case when op='procedure' then 'procedures.write'
    when op in ('plan-create','plan-item','plan-perform') then 'plans.write'
    when op in ('accept','decline') then 'budgets.decide'
    when op='cancel' then 'budgets.cancel'
    else 'budgets.write' end;
  perform booking.treatment_require(scope,grant_name);
  if p_key is null or op is null or op not in ('procedure','plan-create','plan-item','plan-perform',
    'budget-create','revise','replace','present','accept','decline','expire','cancel')
    or octet_length(p_data::text)>25000 or length(reason)>500 then
    raise exception using errcode='BK005',message='invalid_treatment_fields'; end if;
  if grant_name='plans.write' then perform booking.treatment_require(scope,'plans.read'); end if;
  if grant_name like 'budgets.%' then perform booking.treatment_require(scope,'budgets.read'); end if;
  perform 1 from booking.admin_users where user_id=actor for share;
  perform pg_advisory_xact_lock(1501,hashtext(actor::text));
  scope:=booking_api.admin_context();
  perform booking.treatment_require(scope,grant_name);
  if grant_name='plans.write' then perform booking.treatment_require(scope,'plans.read'); end if;
  if grant_name like 'budgets.%' then perform booking.treatment_require(scope,'budgets.read'); end if;

  if op='plan-create' then
    select * into clinician from booking.clinical_records where id=(p_data->>'record')::uuid and state in ('draft','final');
    if not found then raise exception using errcode='BK009',message='clinical_record_unavailable'; end if;
    if booking.clinical_scope('clinical.read',clinician.patient_id)<>clinician.professional_id then
      raise exception using errcode='42501',message='clinical_scope_denied'; end if;
  elsif op<>'procedure' then
    if op in ('plan-item','plan-perform','budget-create') then parent:=target;
    else select plan_id into parent from booking.treatment_budgets where id=target; end if;
    select * into plan from booking.treatment_plans where id=parent for update;
    perform booking.treatment_plan_scope(scope,plan,grant_name);
  end if;
  if op not in ('procedure','plan-create') then
    perform 1 from booking.patients where id=plan.patient_id and anonymized_at is null for share;
    if not found then raise exception using errcode='BK009',message='plan_unavailable'; end if;
  end if;
  fingerprint:=sha256(convert_to('treatment:'||p_data::text,'UTF8'));
  delete from booking.clinical_commands where actor_id=actor and expires_at<=now();
  select * into saved from booking.clinical_commands where actor_id=actor and key=p_key;
  if found then
    if saved.digest<>fingerprint then raise exception using errcode='BK004',message='treatment_key_conflict'; end if;
    return saved.result;
  end if;

  if op='procedure' then
    if target is not null then
      select * into proc from booking.treatment_procedures where id=target for update;
      if not found then raise exception using errcode='BK009',message='procedure_unavailable'; end if;
      if proc.version is distinct from expected then raise exception using errcode='BK010',message='stale_procedure'; end if;
      update booking.treatment_procedures set code=upper(btrim(p_data->>'code')),name=btrim(p_data->>'name'),
        category=btrim(p_data->>'category'),description=p_data->>'description',price=(p_data->>'price')::integer,
        minutes=(p_data->>'minutes')::integer,active=(p_data->>'active')::boolean,version=version+1,updated_at=clock_timestamp()
      where id=target returning id into result;
    else
      insert into booking.treatment_procedures(code,name,category,description,price,minutes,active)
      values(upper(btrim(p_data->>'code')),btrim(p_data->>'name'),btrim(p_data->>'category'),p_data->>'description',
        (p_data->>'price')::integer,(p_data->>'minutes')::integer,(p_data->>'active')::boolean)
      returning id into result;
    end if;
  elsif op='plan-create' then
    insert into booking.treatment_plans(patient_id,professional_id,record_id,title,author_id)
      values(clinician.patient_id,clinician.professional_id,clinician.id,btrim(p_data->>'title'),actor) returning id into result;
  elsif op in ('plan-item','plan-perform') then
    if plan.version is distinct from expected then raise exception using errcode='BK010',message='stale_plan'; end if;
    if p_data->>'item' is not null then
      select * into item from booking.treatment_plan_items where id=(p_data->>'item')::uuid and plan_id=plan.id for update;
      if not found then raise exception using errcode='BK009',message='plan_item_unavailable'; end if;
    end if;
    if item.performed_at is not null then raise exception using errcode='BK022',message='performed_item_immutable'; end if;
    if op='plan-perform' then
      select * into clinician from booking.clinical_records where id=(p_data->>'record')::uuid and state='final'
        and patient_id=plan.patient_id and professional_id=plan.professional_id;
      if item.id is null or not found or booking.clinical_encounter_is_future(clinician.appointment_id) then
        raise exception using errcode='BK008',message='performance_evolution_required'; end if;
      update booking.treatment_plan_items set performed_at=clock_timestamp(),performed_by=actor,performance_record_id=clinician.id
        where id=item.id;
    else
      if item.id is not null and exists(select 1 from booking.treatment_budget_versions v
        join booking.treatment_budgets b on b.id=v.budget_id where b.plan_id=plan.id
        and v.terms->'items' @> jsonb_build_array(jsonb_build_object('item',item.id))) then
        raise exception using errcode='BK022',message='quoted_item_immutable'; end if;
      select * into proc from booking.treatment_procedures where id=(p_data->>'procedure')::uuid and (active or id=item.procedure_id) for share;
      if not found then raise exception using errcode='BK009',message='procedure_unavailable'; end if;
      if p_data->>'event' is not null then
        select * into event from booking.clinical_tooth_events where id=(p_data->>'event')::uuid
          and record_id=plan.record_id and stage='planned';
        if not found or p_data->'confirmImport' is distinct from 'true'::jsonb then
          raise exception using errcode='BK005',message='planned_event_confirmation_required'; end if;
        target_tooth:=event.tooth;
        target_surfaces:=event.surfaces;
      elsif item.tooth_event_id is not null then
        target_tooth:=item.tooth;
        target_surfaces:=item.surfaces;
      else
        target_tooth:=(p_data->>'tooth')::integer;
        if jsonb_typeof(p_data->'surfaces') is distinct from 'array' then raise exception using errcode='BK005',message='invalid_surfaces'; end if;
        select array(select distinct s from jsonb_array_elements_text(p_data->'surfaces') s order by s) into target_surfaces;
        if array_position(target_surfaces,null) is not null then raise exception using errcode='BK005',message='invalid_surfaces'; end if;
      end if;
      if item.id is null then
        insert into booking.treatment_plan_items(plan_id,procedure_id,tooth_event_id,tooth,surfaces,stage,priority,quantity,notes)
        values(plan.id,proc.id,event.id,target_tooth,target_surfaces,(p_data->>'stage')::integer,p_data->>'priority',
          (p_data->>'quantity')::integer,p_data->>'notes');
      else
        update booking.treatment_plan_items set procedure_id=proc.id,tooth_event_id=coalesce(event.id,item.tooth_event_id),
          tooth=target_tooth,surfaces=target_surfaces,stage=(p_data->>'stage')::integer,
          priority=p_data->>'priority',quantity=(p_data->>'quantity')::integer,notes=p_data->>'notes' where id=item.id;
      end if;
    end if;
    update booking.treatment_plans set version=version+1 where id=plan.id;
    result:=plan.id;
  else
    if op<>'budget-create' then
      select * into budget from booking.treatment_budgets where id=target for update;
      if budget.id is null or budget.version is distinct from expected or budget.superseded_by is not null then
        raise exception using errcode='BK010',message='stale_budget'; end if;
      select * into previous from booking.treatment_budget_versions where budget_id=budget.id and version=budget.version;
    end if;
    next_status:=booking.treatment_effective_status(budget.status,previous.terms);

    if op in ('budget-create','revise','replace') then
      if (op='revise' and next_status<>'draft') or (op='replace' and (next_status='draft' or reason is null)) then
        raise exception using errcode='BK008',message='budget_transition_denied'; end if;
      terms:=booking.treatment_budget_terms(plan.id,p_data->'terms',previous.terms)
        ||jsonb_build_object('patient',(select full_name from booking.patients where id=plan.patient_id),
          'professional',(select display_name from booking.professionals where id=plan.professional_id));
      if op='revise' then
        update booking.treatment_budgets set version=version+1 where id=budget.id returning * into budget;
      else
        insert into booking.treatment_budgets(plan_id,replaces_id,author_id) values(plan.id,budget.id,actor) returning * into budget;
      end if;
    else
      terms:=previous.terms;
      next_acceptance:=previous.acceptance;
      if op='present' and next_status='draft' and (terms->>'validUntil')::date >=
        (statement_timestamp() at time zone 'America/Sao_Paulo')::date then
        next_status:='presented';
      elsif op='accept' and next_status='presented' then
        next_acceptance:=booking.treatment_acceptance(terms,p_data->'items',actor,reason);
        if budget.replaces_id is not null then
          with recursive ancestry as (
            select b.id,b.replaces_id,b.status,b.superseded_by,1 as depth from booking.treatment_budgets b where b.id=budget.replaces_id
            union all
            select b.id,b.replaces_id,b.status,b.superseded_by,ancestry.depth+1 from booking.treatment_budgets b
            join ancestry on ancestry.replaces_id=b.id
          )
          select a.id into active_predecessor from ancestry a
            where a.status in ('partial','approved') and a.superseded_by is null order by a.depth limit 1;
        end if;
        if exists(
          select 1 from booking.treatment_budgets other join booking.treatment_budget_versions v
            on v.budget_id=other.id and v.version=other.version
          cross join lateral jsonb_array_elements(v.acceptance->'items') as approved(line)
          cross join lateral jsonb_array_elements(next_acceptance->'items') as requested(line)
          where other.plan_id=plan.id and other.id is distinct from active_predecessor and other.id<>budget.id
            and other.status in ('partial','approved') and other.superseded_by is null and approved.line->>'item'=requested.line->>'item'
        ) then raise exception using errcode='BK010',message='item_already_accepted'; end if;
        next_status:=case when jsonb_array_length(next_acceptance->'items')=jsonb_array_length(terms->'items') then 'approved' else 'partial' end;
        if budget.replaces_id is not null then
          with recursive ancestry as (
            select b.id,b.replaces_id from booking.treatment_budgets b where b.id=budget.replaces_id
            union all
            select b.id,b.replaces_id from booking.treatment_budgets b join ancestry on ancestry.replaces_id=b.id
          )
          update booking.treatment_budgets b set superseded_by=budget.id
            from ancestry a where a.id=b.id and b.superseded_by is null;
        end if;
      elsif op='decline' and next_status='presented' and reason is not null then next_status:='declined';
      elsif op='cancel' and next_status in ('draft','presented','partial','approved') and reason is not null then next_status:='cancelled';
      elsif op='expire' and budget.status='presented' and next_status='expired' then next_status:='expired';
      else raise exception using errcode='BK008',message='budget_transition_denied'; end if;
      update booking.treatment_budgets set status=next_status,version=version+1 where id=budget.id returning * into budget;
    end if;
    insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation,reason)
      values(budget.id,budget.version,budget.status,terms,next_acceptance,actor,op,case when op in ('replace','cancel','decline') then reason end);
    result:=budget.id;
  end if;
  insert into booking.clinical_commands values(actor,p_key,fingerprint,result,now()+interval '24 hours');
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(actor,'treatment.change',result,gen_random_uuid(),'permitido',
      jsonb_build_object('categoria','planejamento','operacao',op,'version',coalesce(budget.version,plan.version,proc.version)));
  return result;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='invalid_treatment_fields';
when unique_violation then raise exception using errcode='BK010',message='duplicate_treatment_version';
end;
$$;

create function booking_api.admin_treatment_query(p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  staff uuid:=(scope->>'profissionalId')::uuid;
  plan booking.treatment_plans;
  budget booking.treatment_budgets;
  revision booking.treatment_budget_versions;
  pattern text:=lower(coalesce(p_data->>'patient',''));
  practitioner text:=lower(coalesce(p_data->>'professional',''));
  filter_status text:=coalesce(p_data->>'status','');
  page_no integer:=coalesce((p_data->>'page')::integer,0);
  start_date date:=nullif(p_data->>'from','')::date;
  end_date date:=nullif(p_data->>'to','')::date;
  grant_name text;
begin
  if octet_length(p_data::text)>2000 or length(pattern)>100 or length(practitioner)>100 or page_no not between 0 and 100
    or start_date>end_date then raise exception using errcode='BK005',message='invalid_treatment_query'; end if;
  case op
  when 'catalog' then
    if not coalesce(scope->'permissoes' ?| array['procedures.write','plans.write'],false) then
      raise exception using errcode='42501',message='catalog_access_denied'; end if;
    return coalesce((select jsonb_agg(to_jsonb(c) order by c.name,c.code) from booking.treatment_procedures c),'[]');
  when 'sources' then
    perform booking.treatment_require(scope,'plans.write');
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.date desc,v.id) from (
      select r.id,p.full_name as patient,r.created_at as date,r.state from booking.clinical_records r
      join booking.patients p on p.id=r.patient_id and p.anonymized_at is null
      where r.professional_id=staff and r.state in ('draft','final') and (target is null or r.id=target)
        and strpos(lower(p.full_name),pattern)>0 and exists(select 1 from booking.appointments a
          where a.patient_id=r.patient_id and a.professional_id=staff and a.status in ('confirmado','concluido'))
      order by r.created_at desc,r.id limit 40
    ) v),'[]');
  when 'plans','commercial-plans' then
    grant_name:=case when op='plans' then 'plans.read' else 'budgets.read' end;
    perform booking.treatment_require(scope,grant_name);
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.date desc,v.id) from (
      select t.id,t.title,p.full_name as patient,f.display_name as professional,t.created_at as date
      from booking.treatment_plans t join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
      join booking.professionals f on f.id=t.professional_id
      where (staff is null or staff=t.professional_id) and strpos(lower(p.full_name),pattern)>0
        and (op='commercial-plans' or exists(select 1 from booking.appointments a
          where a.patient_id=t.patient_id and a.professional_id=t.professional_id and a.status in ('confirmado','concluido')))
      order by t.created_at desc,t.id limit 50
    ) v),'[]');
  when 'plan','budget-options' then
    grant_name:=case when op='plan' then 'plans.read' else 'budgets.read' end;
    select * into plan from booking.treatment_plans where id=target;
    perform booking.treatment_plan_scope(scope,plan,grant_name);
    return jsonb_build_object('id',plan.id,'version',plan.version,'title',plan.title,
      'patient',(select full_name from booking.patients where id=plan.patient_id),
      'professional',(select display_name from booking.professionals where id=plan.professional_id),
      'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',c.name,'code',c.code,'price',c.price,
        'active',c.active,'quantity',i.quantity) || case when op='plan' then jsonb_build_object(
          'procedure',i.procedure_id,'tooth',i.tooth,'surfaces',i.surfaces,'stage',i.stage,'priority',i.priority,
          'notes',i.notes,'performedAt',i.performed_at,'approvedQuantity',
          coalesce((select sum((line->>'quantity')::int) from booking.treatment_budgets b
            join booking.treatment_budget_versions v on v.budget_id=b.id and v.version=b.version
            cross join lateral jsonb_array_elements(v.acceptance->'items') line
            where b.plan_id=plan.id and b.status in ('partial','approved') and b.superseded_by is null
              and line->>'item'=i.id::text),0),'quoted',exists(select 1 from booking.treatment_budget_versions v
            join booking.treatment_budgets b on b.id=v.budget_id where b.plan_id=plan.id
              and v.terms->'items' @> jsonb_build_array(jsonb_build_object('item',i.id)))) else '{}'::jsonb end
        order by i.stage,i.id) from booking.treatment_plan_items i join booking.treatment_procedures c on c.id=i.procedure_id
        where i.plan_id=plan.id),'[]'),
      'source',case when op='plan' then plan.record_id end,
      'events',case when op='plan' then coalesce((select jsonb_agg(jsonb_build_object(
        'id',e.id,'tooth',e.tooth,'surfaces',e.surfaces,'condition',e.condition) order by e.created_at desc)
        from booking.clinical_tooth_events e where e.record_id=plan.record_id and e.stage='planned'
          and not exists(select 1 from booking.treatment_plan_items i where i.plan_id=plan.id and i.tooth_event_id=e.id)),'[]') else '[]'::jsonb end,
      'evolutions',case when op='plan' then coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'date',r.updated_at) order by r.updated_at desc)
        from booking.clinical_records r where r.patient_id=plan.patient_id and r.professional_id=plan.professional_id
          and r.state='final'),'[]') else '[]'::jsonb end
    );
  when 'budgets' then
    perform booking.treatment_require(scope,'budgets.read');
    return (
      with matches as (
        select b.id,b.version,b.superseded_by,b.created_at as date,t.title,
          booking.treatment_effective_status(b.status,v.terms) as status,v.terms->>'patient' patient,
          v.terms->>'professional' professional,(v.terms->>'total')::bigint total,
          (v.acceptance->>'total')::bigint approved
        from booking.treatment_budgets b join booking.treatment_plans t on t.id=b.plan_id
        join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
        join booking.treatment_budget_versions v on v.budget_id=b.id and v.version=b.version
        where (staff is null or staff=t.professional_id) and strpos(lower(v.terms->>'patient'),pattern)>0
          and strpos(lower(v.terms->>'professional'),practitioner)>0
          and (filter_status='' or booking.treatment_effective_status(b.status,v.terms)=filter_status)
          and (start_date is null or (b.created_at at time zone 'America/Sao_Paulo')::date>=start_date)
          and (end_date is null or (b.created_at at time zone 'America/Sao_Paulo')::date<=end_date)
        order by b.created_at desc,b.id offset page_no*25 limit 26
      ) select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(rows) order by date desc,id)
        from (select * from matches order by date desc,id limit 25) rows),'[]'),'more',(select count(*)>25 from matches))
    );
  when 'budget','pdf' then
    perform booking.treatment_require(scope,'budgets.read');
    select * into budget from booking.treatment_budgets where id=target for share;
    select * into plan from booking.treatment_plans where id=budget.plan_id;
    perform booking.treatment_plan_scope(scope,plan,'budgets.read');
    select * into revision from booking.treatment_budget_versions where budget_id=budget.id
      and version=coalesce((p_data->>'version')::integer,budget.version);
    if not found then raise exception using errcode='BK009',message='budget_version_unavailable'; end if;
    if op='pdf' then
      insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
        values(auth.uid(),'treatment.read',budget.id,gen_random_uuid(),'permitido',
          jsonb_build_object('categoria','planejamento','operacao','budget-pdf','version',revision.version));
    end if;
    return jsonb_build_object('id',budget.id,'plan',plan.id,'title',plan.title,'replaces',budget.replaces_id,
      'supersededBy',budget.superseded_by,'successor',(select id from booking.treatment_budgets where replaces_id=budget.id),
      'version',revision.version,'status',booking.treatment_effective_status(revision.status,revision.terms),
      'current',booking.treatment_effective_status(budget.status,
        (select terms from booking.treatment_budget_versions where budget_id=budget.id and version=budget.version)),
      'storedStatus',budget.status,'terms',revision.terms,'acceptance',revision.acceptance,
      'history',coalesce((select jsonb_agg(jsonb_build_object('version',v.version,'date',v.created_at,'operation',v.operation,
        'actor',v.author_id,'reason',v.reason) order by v.version desc)
        from booking.treatment_budget_versions v where v.budget_id=budget.id),'[]'));
  else raise exception using errcode='BK005',message='invalid_treatment_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='invalid_treatment_query';
end;
$$;

grant execute on function booking_api.admin_context(),booking_api.admin_treatment_query(jsonb),
  booking_api.admin_treatment_write(uuid,jsonb) to authenticated;
