-- V25.4: explicit SQL types and a valuation guard for stock counts without a cost basis.
alter function booking.lab_specification(jsonb) stable;

create or replace function booking.treatment_budget_terms(p_plan uuid,p_data jsonb,p_prior jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  line jsonb; item booking.treatment_plan_items; proc booking.treatment_procedures; previous jsonb;
  unit bigint; qty integer; discount bigint; gross bigint; amount bigint;
  subtotal bigint:=0::bigint; discounts bigint:=0::bigint; items jsonb:='[]'::jsonb;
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

create or replace function booking.intelligence_snapshot(p_scope jsonb,p_query jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  section_name text:=p_query->>'section';
  selected text:=p_query->>'metric';
  window_name text:=p_query->>'period';
  regime_name text:=p_query->>'regime';
  all_sources text[]:=booking.intelligence_sources(p_scope);
  selected_sources text[];
  scope_staff uuid:=(p_scope->>'profissionalId')::uuid;
  s text;
  canonical jsonb;
  facts jsonb:='[]'::jsonb;
  slim jsonb;
  available jsonb:='[]'::jsonb;
  range_date date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  clinic booking.clinic_settings;
  svc booking.services;
begin
  if jsonb_typeof(p_query) is distinct from 'object' or length(p_query::text)>600 or exists(
    select 1 from jsonb_object_keys(p_query) k where k not in ('section','metric','period','regime','from','to'))
    or section_name is null or window_name is null or window_name not in ('month','previous','quarter','year','custom')
    or regime_name is null or regime_name not in ('accrual','cash') then
    raise exception using errcode='BK005',message='intelligence_invalid_query';
  end if;
  if section_name='executive' then
    selected_sources:=all_sources;
  elsif section_name=any(all_sources) then
    selected_sources:=array[section_name];
  else raise exception using errcode='42501',message='intelligence_source_denied'; end if;
  if cardinality(selected_sources)=0 then raise exception using errcode='42501',message='intelligence_source_denied'; end if;
  if selected is not null and not (selected=any(booking.intelligence_keys(section_name))
    or (selected='availability' and section_name='operations') or (selected='goals' and section_name='executive')) then
    raise exception using errcode='BK005',message='intelligence_invalid_metric';
  end if;
  if window_name='custom' and ((p_query->>'from') is null or (p_query->>'to') is null
    or (p_query->>'to')::date-(p_query->>'from')::date not between 0 and 365) then
    raise exception using errcode='BK005',message='intelligence_invalid_period';
  end if;
  foreach s in array selected_sources loop
    canonical:=booking_api.admin_bi_query(jsonb_build_object('op','report','section',s,'summary',true,'regime',regime_name,
      'period',case when window_name='previous' then 'month' else window_name end,
      'anchor',case when window_name='previous' then (date_trunc('month',range_date)::date-1) else range_date end,
      'from',case when window_name='custom' then p_query->>'from' end,'to',case when window_name='custom' then p_query->>'to' end));
    slim:=jsonb_build_object('section',s,'from',canonical->'from','to',canonical->'to',
      'previousFrom',canonical->'previousFrom','previousTo',canonical->'previousTo',
      'metrics',booking.intelligence_metrics(canonical->'metrics',booking.intelligence_keys(s)),
      'previous',booking.intelligence_metrics(canonical->'previous',booking.intelligence_keys(s)),
      'goals',coalesce((select jsonb_agg(jsonb_build_object('month',x->>'month','key',x->>'key','target',(x->>'target')::int))
        from jsonb_array_elements(canonical->'goals') x where x->>'key'=any(booking.intelligence_keys(s))),'[]'));
    facts:=facts||jsonb_build_array(slim);
  end loop;
  if selected='availability' then
    clinic:=booking.test_clinic();
    select * into svc from booking.services where treatment_slug='avaliacao-geral' and online and active;
    if svc.id is not null then
      select coalesce(jsonb_agg(jsonb_build_object('day',v.day,'times',v.times) order by v.day),'[]') into available
      from (select a.day,jsonb_agg(distinct to_char(a.starts_at at time zone clinic.timezone,'HH24:MI')
        order by to_char(a.starts_at at time zone clinic.timezone,'HH24:MI')) times
        from booking.available_slots(svc,clinic,range_date,range_date+6,statement_timestamp(),scope_staff) a group by a.day) v;
    end if;
  end if;
  return jsonb_build_object('sections',facts,'availability',available,'updated',statement_timestamp());
exception when data_exception then raise exception using errcode='BK005',message='intelligence_invalid_query';
end;
$$;

create or replace function booking_api.intelligence_start(p_id uuid,p_query jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking.intelligence_scope();
  actor_id uuid:=auth.uid();
  policy booking.intelligence_policy;
  snapshot jsonb;
  size_bytes int;
  window_at timestamptz;
  counts record;
  fingerprint bytea:=sha256(convert_to(s::text,'UTF8'));
begin
  if p_id is null then raise exception using errcode='BK005',message='intelligence_invalid_query'; end if;
  perform pg_advisory_xact_lock(2400,0);
  select * into policy from booking.intelligence_policy;
  if not policy.enabled then raise exception using errcode='BK008',message='intelligence_disabled'; end if;
  delete from booking.intelligence_history h using booking.intelligence_receipts r
    where h.id=r.id and h.actor=r.actor and r.created_at<statement_timestamp()-make_interval(days=>policy.retention);
  delete from booking.intelligence_receipts r where r.created_at<statement_timestamp()-interval '30 days'
    and not exists(select 1 from booking.intelligence_history h where h.id=r.id and h.actor=r.actor);
  if exists(select 1 from booking.intelligence_receipts r where r.id=p_id and r.actor=actor_id) then raise exception using errcode='BK004',message='intelligence_duplicate'; end if;
  window_at:=statement_timestamp()-make_interval(hours=>policy.hours);
  select count(*) clinic_calls,count(*) filter(where r.actor=actor_id) user_calls,
    coalesce(sum(r.context_bytes),0) clinic_bytes,coalesce(sum(r.context_bytes) filter(where r.actor=actor_id),0) user_bytes,
    count(*) filter(where r.state='pending' and r.created_at>statement_timestamp()-interval '30 seconds') clinic_parallel,
    count(*) filter(where r.state='pending' and r.actor=actor_id and r.created_at>statement_timestamp()-interval '30 seconds') user_parallel
  into counts from booking.intelligence_receipts r where r.created_at>=window_at;
  if counts.clinic_calls>=policy.clinic_calls or counts.user_calls>=policy.user_calls
    or counts.clinic_parallel>=policy.clinic_parallel or counts.user_parallel>=policy.user_parallel
    or counts.clinic_bytes>=policy.clinic_bytes or counts.user_bytes>=policy.user_bytes then
    raise exception using errcode='BK023',message='intelligence_budget';
  end if;
  snapshot:=booking.intelligence_snapshot(s,p_query);
  size_bytes:=octet_length(snapshot::text);
  if size_bytes>policy.request_bytes or counts.clinic_bytes+size_bytes>policy.clinic_bytes or counts.user_bytes+size_bytes>policy.user_bytes then
    raise exception using errcode='BK023',message='intelligence_budget';
  end if;
  insert into booking.intelligence_receipts(id,actor,context_bytes) values(p_id,actor_id,size_bytes);
  insert into booking.intelligence_history values(p_id,actor_id,fingerprint,
    jsonb_strip_nulls(jsonb_build_object(
      'section',p_query->>'section','metric',p_query->>'metric','period',p_query->>'period','regime',p_query->>'regime',
      'from',case when p_query->>'period'='custom' then (p_query->>'from')::date end,
      'to',case when p_query->>'period'='custom' then (p_query->>'to')::date end)),snapshot);
  return jsonb_build_object('id',p_id,'facts',snapshot,'timeout',policy.timeout_ms);
end;
$$;

create or replace function booking.inventory_post(p_lot uuid,p_kind text,p_quantity bigint,p_value bigint,p_date date,p_reason text,
  p_center uuid,p_appointment uuid,p_procedure uuid,p_reverse uuid default null)
returns uuid language plpgsql set search_path='' as $$
declare
  l booking.inventory_lot_balance;
  m booking.inventory_material_balance;
  value_change bigint:=p_value;
  cost bigint:=0;
  original booking.inventory_movements;
  result_id uuid;
begin
  perform booking.controller_lock_month(p_date);
  select * into l from booking.inventory_lot_balance where id=p_lot;
  if not found then raise exception using errcode='BK009',message='inventory_lot_unavailable'; end if;
  select * into m from booking.inventory_material_balance where id=l.material_id;
  if p_quantity is null or p_quantity=0 or abs(p_quantity)>1000000000000 or p_date<m.last_date
    or p_date>(statement_timestamp() at time zone 'America/Sao_Paulo')::date
    or p_quantity+l.balance<0 or m.balance+p_quantity>1000000000000 then
    raise exception using errcode='BK008',message='inventory_stock_or_date';
  end if;
  if p_kind='consume' and (not m.active or l.blocked or l.expires<(statement_timestamp() at time zone 'America/Sao_Paulo')::date
    or l.expires<p_date or exists(select 1 from booking.inventory_lot_balance alt
      where alt.material_id=m.id and alt.balance>0 and not alt.blocked
      and alt.expires>=(statement_timestamp() at time zone 'America/Sao_Paulo')::date and alt.expires<l.expires)) then
    raise exception using errcode='BK008',message='inventory_fefo_or_blocked';
  end if;
  if p_kind='count-adjust' and p_quantity>0 and m.balance=0 and value_change is null then
    raise exception using errcode='BK008',message='inventory_initial_valuation_required';
  end if;
  if value_change is null then
    value_change:=case when m.balance=0 then 0
      when m.balance+p_quantity=0 then -m.inventory_value
      else round(m.inventory_value::numeric*p_quantity/m.balance)::bigint end;
  end if;
  if m.inventory_value+value_change not between 0 and 1000000000000
    or (m.balance+p_quantity=0 and m.inventory_value+value_change<>0) then
    raise exception using errcode='BK008',message='inventory_valuation_conflict';
  end if;
  if p_kind in ('consume','loss','discard','count-adjust') then cost:=-value_change; end if;
  if p_reverse is not null then
    select * into original from booking.inventory_movements where id=p_reverse;
    cost:=-original.direct_cost;
  end if;
  if cost<>0 and not exists(select 1 from booking.controller_dimensions where id=p_center and kind='center' and (active or p_reverse is not null)) then
    raise exception using errcode='BK005',message='inventory_center_unavailable';
  end if;
  insert into booking.inventory_movements(material_id,lot_id,kind,quantity,value,effective_on,reason,appointment_id,procedure_id,
    patient_id,professional_id,center_id,direct_cost,reverses,actor)
  values(m.id,l.id,p_kind,p_quantity,value_change,p_date,p_reason,p_appointment,p_procedure,
    coalesce(original.patient_id,(select patient_id from booking.appointments where id=p_appointment)),
    coalesce(original.professional_id,(select professional_id from booking.appointments where id=p_appointment)),
    p_center,cost,p_reverse,auth.uid())
  returning id into result_id;
  return result_id;
end;
$$;
