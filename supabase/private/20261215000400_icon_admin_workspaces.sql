-- V25.10.4. Instalador manual para a homologação fictícia.
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant in share row exclusive mode;
lock table supabase_migrations.schema_migrations in share row exclusive mode;

do $$
declare clinical_source text:=pg_get_functiondef('booking_api.admin_clinical_read(uuid)'::regprocedure);
begin
  if (select count(*) from supabase_migrations.schema_migrations)<>33
    or not exists(select 1 from supabase_migrations.schema_migrations where version='20261215000300')
    or (select count(*) from booking.homologation_owner_grant)<>1
    or (select count(*) from booking.clinic_settings)<>1
    or not exists(select 1 from booking.clinic_settings where test_environment and not booking_enabled)
    or regexp_count(clinical_source,
      'not[[:space:]]+booking[.]clinical_encounter_is_future\(a[.]id\)[[:space:]]+as[[:space:]]+facts_allowed',1,'i')<>1
    or not exists(select 1 from pg_trigger where tgrelid='booking.clinical_records'::regclass
      and tgname='clinical_encounter_guard' and tgenabled='O')
    or not exists(select 1 from pg_trigger where tgrelid='booking.clinical_tooth_events'::regclass
      and tgname='clinical_tooth_append_draft' and tgenabled='O') then
    raise exception 'V25.10.4: pré-condições da homologação privada ou da leitura clínica não atendidas';
  end if;
end;
$$;

create function booking.admin_available_slots(
  service booking.services, clinic booking.clinic_settings, first_day date, last_day date,
  reference_time timestamptz, only_professional uuid default null, except_appointment uuid default null
)
returns table (day date, starts_at timestamptz, ends_at timestamptz, occupied tstzrange, professional_id uuid)
language sql stable set search_path='' as $$
  -- Remove a antecedência somente da cópia de configuração usada por operações internas.
  select s.* from booking.available_slots(
    service, jsonb_populate_record(clinic,jsonb_build_object('minimum_notice_minutes',0,
      'maximum_days',clinic.maximum_days+((reference_time at time zone clinic.timezone)::date
        -((date_trunc('minute',reference_time)-make_interval(mins=>service.before_minutes)) at time zone clinic.timezone)::date))),
    greatest(first_day,(reference_time at time zone clinic.timezone)::date),
    least(last_day,(reference_time at time zone clinic.timezone)::date+clinic.maximum_days),
    date_trunc('minute',reference_time)-make_interval(mins=>service.before_minutes),
    only_professional,except_appointment
  ) s
  where s.starts_at>=date_trunc('minute',reference_time)
$$;
revoke all on function booking.admin_available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)
  from public,anon,authenticated,service_role;

do $$
declare item text; source text;
begin
  foreach item in array array[
    'booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)',
    'booking.reschedule(uuid,uuid,date,timestamptz)',
    'booking_api.admin_agenda_availability(uuid,uuid,date,uuid)',
    'booking_api.admin_operational_read(text,jsonb)'
  ] loop
    source:=pg_get_functiondef(item::regprocedure);
    if regexp_count(source,'booking[.]available_slots\(')<>1 then
      raise exception 'V25.10.4: definição administrativa incompatível em %',item;
    end if;
    execute replace(replace(source,'booking.available_slots(','booking.admin_available_slots('),
      'lead_time_or_interval','past_or_slot_interval');
  end loop;
end;
$$;

alter table booking.inventory_materials add column reference_price bigint
  check (reference_price between 0 and 1000000000000);

-- A entrada com obrigação usa o mesmo pedido, recebimento e título já existentes.
-- A chave externa registra uma única operação e todas as etapas compartilham a transação.
do $$
declare
  target regprocedure:='booking_api.admin_inventory_write(uuid,jsonb)'::regprocedure;
  source text:=pg_get_functiondef(target);
  pos text:=$old$  if op='material' then$old$;
begin
  if regexp_count(source,'if op=''material'' then')<>1
    or strpos(source,'  elsif op=''material-active'' then')=0
    or strpos(source,'    when op in (''order'',''cancel'')')=0 then
    raise exception 'V25.10.4: gravação de estoque incompatível';
  end if;
  source:=replace(source,'    when op in (''order'',''cancel'')','    when op=''quick-purchase'' then ''inventory.payable''
    when op in (''order'',''cancel'')');
  source:=replace(source,pos,$new$  if op='quick-purchase' then
    select * into stocked from booking.inventory_materials where id=target and active;
    if not found then raise exception using errcode='BK009',message='inventory_material_unavailable'; end if;
    if quantity is null or quantity not between 1 and 1000000000 or (p_data->>'price')::bigint is null
      or (p_data->>'price')::bigint not between 1 and 1000000000000 then
      raise exception using errcode='BK005',message='inventory_invalid_purchase';
    end if;
    result:=booking_api.admin_inventory_write(md5('quick-order:'||p_key)::uuid,
      jsonb_build_object('op','order','supplier',supplier,'expected',day,'freight',0,'reason',reason,
        'items',jsonb_build_array(jsonb_build_object('material',target,'quantity',quantity,
          'price',(p_data->>'price')::bigint,'discount',0))));
    select * into line from booking.inventory_order_items where order_id=(result->>'id')::uuid;
    result:=booking_api.admin_inventory_write(md5('quick-receive:'||p_key)::uuid,
      jsonb_build_object('op','receive','id',line.id,'quantity',line.quantity,'date',day,
        'lotCode',p_data->>'lotCode','expiry',p_data->>'expiry','reason',reason));
    result:=booking_api.admin_inventory_write(md5('quick-payable:'||p_key)::uuid,
      jsonb_build_object('op','payable','id',result->>'id','categoryId',p_data->>'categoryId',
        'due',p_data->>'due','parts',1,'reason',reason));
    result_id:=(result->>'id')::uuid;
  elsif op='material' then$new$);
  source:=replace(source,'  elsif op=''material-active'' then',$price$
    if p_data ? 'referencePrice' then
      update booking.inventory_materials set reference_price=(p_data->>'referencePrice')::bigint where id=result_id;
    end if;
  elsif op='material-active' then$price$);
  execute source;
end;
$$;

do $$
declare source text:=pg_get_functiondef('booking_api.admin_inventory_query(jsonb)'::regprocedure);
begin
  if strpos(source,'      ''suppliers'',coalesce')=0
    or strpos(source,'case when financial then m.inventory_value end as inventory_value,')=0
    or strpos(source,'case when financial then m.value end as value,m.reverses,')=0 then
    raise exception 'V25.10.4: consulta de estoque incompatível';
  end if;
  source:=replace(source,'      ''suppliers'',coalesce','      ''integrated'',true,
      ''suppliers'',coalesce');
  source:=replace(source,'case when financial then m.inventory_value end as inventory_value,',$stock$
        case when financial then m.inventory_value end as inventory_value,
        case when financial then (select reference_price from booking.inventory_materials p where p.id=m.id) end as reference_price,
        case when financial then recent.effective_on end as last_purchase_on,
        case when financial then recent.value end as last_purchase_value,
        case when financial then recent.quantity end as last_purchase_quantity,$stock$);
  source:=replace(source,'from booking.inventory_material_balance m left join booking.finance_catalog supplier on supplier.id=m.supplier_id',
    $join$from booking.inventory_material_balance m left join booking.finance_catalog supplier on supplier.id=m.supplier_id
      left join lateral (
        select v.effective_on,v.value,v.quantity from booking.inventory_movements v
        where financial and v.material_id=m.id and v.kind='purchase'
          and not exists(select 1 from booking.inventory_movements x where x.reverses=v.id)
        order by v.effective_on desc,v.revision desc limit 1
      ) recent on true$join$);
  source:=replace(source,'case when financial then m.value end as value,m.reverses,',$history$
        case when financial then m.value end as value,m.reverses,
        case when financial and m.appointment_id is null or m.actor=auth.uid()
          then case when m.actor=auth.uid() then 'Você' else 'Operador · '||left(m.actor::text,8) end end as operator,$history$);
  execute source;
end;
$$;

do $$
begin
  if not has_function_privilege('authenticated','booking_api.admin_inventory_write(uuid,jsonb)','EXECUTE')
    or has_function_privilege('anon','booking_api.admin_inventory_write(uuid,jsonb)','EXECUTE')
    or has_function_privilege('authenticated',
      'booking.admin_available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)','EXECUTE')
    or not exists(select 1 from pg_class where oid='booking.inventory_materials'::regclass and relrowsecurity) then
    raise exception 'V25.10.4: verificação de permissões falhou';
  end if;
end;
$$;

do $$
declare source text:=pg_get_functiondef('booking_api.admin_finance_query(jsonb)'::regprocedure);
begin
  if strpos(source,'if (op=''titles'' and kind_filter=''receivable'')')=0
    or strpos(source,'where t.kind=kind_filter and (state_filter is null or b.status=state_filter)')=0
    or regexp_count(source,'when ''detail'' then')<>1 then
    raise exception 'V25.10.4: consulta financeira incompatível';
  end if;
  source:=replace(source,'if (op=''titles'' and kind_filter=''receivable'')',
    'if (op in (''titles'',''overview'') and kind_filter=''receivable'')');
  source:=replace(source,'where t.kind=kind_filter and (state_filter is null or b.status=state_filter)', $titles$
    where t.kind=kind_filter and (state_filter is null or b.status=state_filter)
      and (p_data->>'supplier' is null or t.supplier_id=(p_data->>'supplier')::uuid)
      and (p_data->>'subject' is null or t.patient_id=(p_data->>'subject')::uuid and p.anonymized_at is null)$titles$);
  source:=replace(source,'  when ''detail'' then',$totals$
  when 'overview' then
    if kind_filter is null or kind_filter not in ('payable','receivable') then
      raise exception using errcode='BK005',message='invalid_finance_filter';
    end if;
    return (
      with filtered as materialized (
        select b.id,b.due_on,b.balance,b.status
        from booking.finance_balances b join booking.finance_titles t on t.id=b.title_id
        where t.kind=kind_filter
          and (p_data->>'supplier' is null or t.supplier_id=(p_data->>'supplier')::uuid)
          and (p_data->>'subject' is null or t.patient_id=(p_data->>'subject')::uuid
            and booking.treatment_active_patient(t.patient_id))
      ), totals as (
        select coalesce(sum(balance) filter(where status in ('open','partial','overdue')),0) as open,
          coalesce(sum(balance) filter(where due_on=today and status in ('open','partial')),0) as "dueToday",
          coalesce(sum(balance) filter(where status='overdue'),0) as overdue
        from filtered
      ), posted as (
        select coalesce(sum(case when e.kind='reverse' then -e.amount else e.amount end),0) as "postedMonth"
        from booking.finance_events e join filtered f on f.id=e.installment_id
        where e.kind in ('post','reverse') and e.effective_on between booking.controller_month(today) and today
      )
      select to_jsonb(totals)||to_jsonb(posted) from totals cross join posted
    );
  when 'detail' then$totals$);
  execute source;
end;
$$;

do $$
declare source text:=pg_get_functiondef('booking_api.admin_treatment_query(jsonb)'::regprocedure);
begin
  if strpos(source,'and strpos(lower(p.full_name),pattern)>0')=0
    or strpos(source,$budget$and strpos(lower(v.terms->>'patient'),pattern)>0$budget$)=0 then
    raise exception 'V25.10.4: consulta comercial incompatível';
  end if;
  source:=replace(source,'and strpos(lower(p.full_name),pattern)>0',
    $plans$and strpos(lower(p.full_name),pattern)>0
        and (p_data->>'subject' is null or p.id=(p_data->>'subject')::uuid)$plans$);
  source:=replace(source,$budget$and strpos(lower(v.terms->>'patient'),pattern)>0$budget$,
    $quotes$and strpos(lower(v.terms->>'patient'),pattern)>0
          and (p_data->>'subject' is null or p.id=(p_data->>'subject')::uuid)$quotes$);
  execute source;
end;
$$;

create or replace function booking.treatment_plan_scope(p_scope jsonb,p_plan booking.treatment_plans,p_grant text)
returns void language plpgsql stable set search_path='' as $$
begin
  if p_plan.id is null or not booking.treatment_active_patient(p_plan.patient_id) then
    raise exception using errcode='BK009',message='plan_unavailable';
  end if;
  perform booking.treatment_require(p_scope,p_grant,p_plan.professional_id);
  if p_grant like 'plans.%' then
    if booking.clinical_scope('clinical.read',p_plan.patient_id) is distinct from p_plan.professional_id
      and not (
        (booking.homologation_owner()).owner_id is not null and exists(
          select 1 from booking.appointments a join booking.professionals f on f.id=a.professional_id and f.active
          where a.patient_id=p_plan.patient_id and a.professional_id=p_plan.professional_id
            and a.status in ('confirmado','concluido')
        )
      ) then
      raise exception using errcode='42501',message='clinical_scope_denied';
    end if;
  end if;
end;
$$;

insert into supabase_migrations.schema_migrations(version,name)
values('20261215000400','icon_admin_workspaces');
notify pgrst,'reload schema';
commit;

select 'V25.10.4 instalada' as resultado,
  (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_fechado;
