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
  'crm.read','crm.write','crm.assign','crm.values','crm.care','crm.privacy','crm.campaign',
  'bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change','inventory.change','lab.change','crm.change','bi.goal'
));


alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v21;
revoke all on function booking.admin_context_v21() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v21();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'administrador' then array['bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals']
    when 'financeiro' then array['bi.read','bi.financial','bi.inventory','bi.lab','bi.export']
    when 'recepcao' then array['bi.read','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export']
    when 'dentista' then array['bi.read','bi.operations','bi.lab','bi.export']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;
revoke all on function booking_api.admin_context() from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context() to authenticated;

create table booking.bi_goals (
  seq bigint generated always as identity primary key,
  section text not null,
  key text not null,
  month date not null check (isfinite(month) and extract(day from month)=1),
  target integer not null check(target between 0 and 1000000),
  actor uuid not null references auth.users,
  command uuid not null,
  reason text not null check(length(btrim(reason)) between 3 and 200),
  created_at timestamptz not null default clock_timestamp(),
  unique(actor,command),
  check ((section,key) in (('commercial','leads'),('commercial','converted'),('operations','completed'),('lab','delivered')))
);
create index bi_goals_latest on booking.bi_goals(section,key,month,seq desc);
alter table booking.bi_goals enable row level security;
revoke all on booking.bi_goals from public,anon,authenticated,service_role;
create trigger bi_goals_immutable before update or delete on booking.bi_goals
for each row execute function booking.clinical_immutable();

create function booking.bi_allowed(p_scope jsonb,p_section text) returns boolean
language sql immutable set search_path='' as $$
  select coalesce(p_scope->>'estado'='autorizado' and p_scope->'permissoes' ? 'bi.read' and
    case p_section
      when 'financial' then p_scope->'permissoes' ?& array['bi.financial','finance.read','controller.read']
      when 'operations' then p_scope->'permissoes' ?& array['bi.operations','patients.read','agenda.read','reception.read']
      when 'commercial' then p_scope->'permissoes' ?& array['bi.commercial','crm.read']
      when 'inventory' then p_scope->'permissoes' ?& array['bi.inventory','inventory.read']
      when 'lab' then p_scope->'permissoes' ?& array['bi.lab','lab.read']
      else false end,false);
$$;

create function booking.bi_value(p_value numeric,p_observed boolean,p_allowed boolean default true) returns jsonb
language sql immutable set search_path='' as $$
  select case when not coalesce(p_allowed,false) then '{"state":"unavailable","value":null}'::jsonb
    when not coalesce(p_observed,false) then '{"state":"empty","value":null}'::jsonb
    when p_value is null then '{"state":"unavailable","value":null}'::jsonb
    else jsonb_build_object('state','value','value',p_value::text) end;
$$;

create function booking.bi_rows(p_rows jsonb,p_page int) returns jsonb
language sql immutable set search_path='' as $$
  with numbered as (
    select row_data,position from jsonb_array_elements(coalesce(p_rows,'[]')) with ordinality as v(row_data,position)
  )
  select jsonb_build_object(
    'rows',coalesce(jsonb_agg(row_data order by position) filter(where position between p_page*15+1 and (p_page+1)*15),'[]'),
    'more',coalesce(max(position)>(p_page+1)*15,false)
  ) from numbered;
$$;

-- V16 dates and values come from versioned events, with one event per proposal and stage.
create function booking.bi_budget_events(p_from date,p_to date)
returns table(id uuid,event text,amount numeric)
language sql stable set search_path='' as $$
  with first_events as (
    select distinct on (v.budget_id,v.status in ('approved','partial'))
      v.budget_id,case when v.status='presented' then 'presented' else 'approved' end kind,
      case when v.status='presented' then (v.terms->>'total')::numeric else (v.acceptance->>'total')::numeric end value,
      v.created_at
    from booking.treatment_budget_versions v join booking.treatment_budgets b on b.id=v.budget_id
    join booking.treatment_plans t on t.id=b.plan_id join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
    where v.status in ('presented','approved','partial')
    order by v.budget_id,(v.status in ('approved','partial')),v.version
  )
  select budget_id,kind,value from first_events
  where created_at >= p_from::timestamp at time zone 'America/Sao_Paulo'
    and created_at < (p_to+1)::timestamp at time zone 'America/Sao_Paulo';
$$;

-- Direct contribution is shown only for traceable, single-item titles with linked recognized costs.
create function booking.bi_treatment(p_scope jsonb,p_from date,p_to date,p_regime text,p_center uuid)
returns table(id uuid,label text,revenue numeric,cost numeric)
language sql stable set search_path='' as $$
  with entries as (
    select a.title_id,sum(a.amount+a.deduction) income
    from booking.controller_activity a
    join lateral (select c.account_id,c.center_id from booking.controller_classifications c
      where c.title_id=a.title_id order by c.seq desc limit 1) cl on true
    join booking.controller_dimensions d on d.id=cl.account_id and d.bucket='revenue'
    where p_regime='accrual' and a.regime='accrual' and a.effective_on between p_from and p_to
      and (p_center is null or p_center=cl.center_id)
      and p_scope->'permissoes' ?& array['budgets.read','lab.finance']
      and booking.bi_allowed(p_scope,'inventory') and booking.bi_allowed(p_scope,'lab')
      and p_scope->'permissoes' ?| array['inventory.manage','inventory.purchase','inventory.payable','inventory.adjust']
    group by a.title_id
  ), trace as (
    select proc.id,proc.name,e.income,materials.amount+laboratories.amount expense
    from entries e join booking.finance_titles t on t.id=e.title_id and cardinality(t.approved_items)=1
    join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
    join booking.treatment_plan_items i on i.id=t.approved_items[1]
    join booking.treatment_procedures proc on proc.id=i.procedure_id
    join booking.clinical_records cr on cr.id=i.performance_record_id and cr.appointment_id is not null
    cross join lateral (
      select count(*) entries,coalesce(sum(m.direct_cost),0) amount from booking.inventory_movements m
      where m.appointment_id=cr.appointment_id and m.procedure_id=i.procedure_id and m.direct_cost<>0
        and m.effective_on between p_from and p_to and (p_center is null or m.center_id=p_center)
        and not exists(select 1 from booking.treatment_plan_items i2 join booking.clinical_records cr2 on cr2.id=i2.performance_record_id
          where i2.id<>i.id and i2.procedure_id=i.procedure_id and cr2.appointment_id=cr.appointment_id)
    ) materials
    cross join lateral (
      select count(*) entries,coalesce(sum(c.amount),0) amount from booking.lab_costs c join booking.lab_orders o on o.id=c.order_id
      where o.item_id=i.id and c.effective_on between p_from and p_to and (p_center is null or c.center_id=p_center)
    ) laboratories
    where materials.entries+laboratories.entries>0 and e.income>0
      and not exists(select 1 from booking.finance_titles f where f.id<>t.id and i.id=any(f.approved_items))
  )
  select t.id,t.name,sum(t.income),sum(t.expense) from trace t group by t.id,t.name;
$$;

create function booking.bi_financial(p_scope jsonb,p_from date,p_to date,p_regime text,p_center uuid,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with t as materialized (
    select f.id,f.kind,f.created_at,f.total from booking.finance_titles f
    left join lateral (select c.center_id from booking.controller_classifications c where c.title_id=f.id order by c.seq desc limit 1) cl on true
    where (p_center is null or cl.center_id=p_center)
      and f.created_at < (p_to+1)::timestamp at time zone 'America/Sao_Paulo'
  ), b as (
    select t.kind,i.due_on,case when e.cancelled then 0 else i.amount+coalesce(e.adjustment,0)-coalesce(e.received,0) end balance,
      i.amount+coalesce(e.adjustment,0) issued,e.cancelled
    from t join booking.finance_installments i on i.title_id=t.id
    left join lateral (
      select bool_or(kind='cancel') cancelled,sum(amount) filter(where kind='adjust') adjustment,
        sum(case when kind='post' then amount when kind='reverse' then -amount else 0 end) received
      from booking.finance_events e where e.installment_id=i.id and e.effective_on<=p_to
    ) e on true
  ), balances as (
    select count(*) records,coalesce(sum(balance) filter(where kind='receivable'),0) receivable,
      coalesce(sum(balance) filter(where kind='payable'),0) payable,
      coalesce(sum(balance) filter(where kind='receivable' and due_on<p_to),0) overdue,
      coalesce(sum(balance) filter(where kind='payable' and due_on<p_to),0) payable_overdue
    from b
  ), cash as (
    select count(*) records,coalesce(sum(c.amount) filter(where c.category='receivable'),0) deposits,
      coalesce(-sum(c.amount) filter(where c.category='payable'),0) outflow
    from booking.finance_cash c join booking.finance_events e on e.id=c.id
    join booking.finance_installments i on i.id=e.installment_id join t on t.id=i.title_id
    where c.category in ('receivable','payable') and c.amount is not null and c.effective_on between p_from and p_to
  ), proposals as (
    select count(*) filter(where event='presented') presented,count(*) filter(where event='approved') approved,
      coalesce(sum(amount) filter(where event='presented'),0) quoted,
      coalesce(sum(amount) filter(where event='approved'),0) accepted
    from booking.bi_budget_events(p_from,p_to)
    where p_center is null and p_scope->'permissoes' ? 'budgets.read'
  ), issued as (
    select count(*) records,coalesce(sum(total),0) amount from t where kind='receivable'
      and created_at >= p_from::timestamp at time zone 'America/Sao_Paulo'
  ), goals as (
    select count(*) defined,sum(g.revenue) revenue,sum(g.result) result
    from generate_series(date_trunc('month',p_from),date_trunc('month',p_to),interval '1 month') m
    join lateral (select revenue,result from booking.controller_goals where month=m::date order by seq desc limit 1) g on true
    where p_center is null and p_from=date_trunc('month',p_from)::date and p_to=(date_trunc('month',p_to)+interval '1 month - 1 day')::date
  ), treatments as materialized (
    select * from booking.bi_treatment(p_scope,p_from,p_to,p_regime,p_center)
  ), d as (
    select booking.controller_report(p_from,p_to,p_regime,p_center) as report,
      (exists(select 1 from booking.controller_activity a join t on t.id=a.title_id
        where a.regime=p_regime and a.effective_on between p_from and p_to)
      or p_regime='accrual' and (
        exists(select 1 from booking.inventory_movements m where m.direct_cost<>0 and m.effective_on between p_from and p_to
          and (p_center is null or m.center_id=p_center))
        or exists(select 1 from booking.lab_costs l where l.effective_on between p_from and p_to and (p_center is null or l.center_id=p_center))
      )) as observed
  )
  select jsonb_build_object(
    'metrics',jsonb_build_object(
      'gross',booking.bi_value((report->>'gross')::numeric,observed),
      'deductions',booking.bi_value((report->>'deductions')::numeric,observed),
      'net',booking.bi_value((report->>'net')::numeric,observed),
      'cost',booking.bi_value(-(report->>'direct')::numeric,observed),
      'expense',booking.bi_value(-((report->>'admin')::numeric+(report->>'commercial')::numeric+(report->>'financial')::numeric),observed),
      'result',booking.bi_value((report->>'result')::numeric,observed),
      'margin',booking.bi_value((report->>'margin')::numeric,observed),
      'unclassified',booking.bi_value((report->>'unclassified_count')::numeric,observed),
      'cashIn',booking.bi_value(c.deposits,c.records>0),
      'cashOut',booking.bi_value(c.outflow,c.records>0),
      'cashNet',booking.bi_value(c.deposits-c.outflow,c.records>0),
      'receivable',booking.bi_value(b.receivable,b.records>0),
      'payable',booking.bi_value(b.payable,b.records>0),
      'overdue',booking.bi_value(b.overdue,b.records>0),
      'payableOverdue',booking.bi_value(b.payable_overdue,b.records>0),
      'delinquency',booking.bi_value(round(100*b.overdue/nullif(b.receivable,0),2),b.records>0),
      'quoted',booking.bi_value(p.quoted,p.presented>0,p_center is null and p_scope->'permissoes' ? 'budgets.read'),
      'approved',booking.bi_value(p.accepted,p.approved>0,p_center is null and p_scope->'permissoes' ? 'budgets.read'),
      'billed',booking.bi_value(i.amount,i.records>0),
      'revenueGoal',booking.bi_value(g.revenue,g.defined>0,p_center is null and p_from=date_trunc('month',p_from)::date
        and p_to=(date_trunc('month',p_to)+interval '1 month - 1 day')::date
        and (g.defined=0 or g.defined=(extract(year from age(p_to+1,p_from))*12+extract(month from age(p_to+1,p_from))))),
      'resultGoal',booking.bi_value(g.result,g.defined>0,p_center is null and p_from=date_trunc('month',p_from)::date
        and p_to=(date_trunc('month',p_to)+interval '1 month - 1 day')::date
        and (g.defined=0 or g.defined=(extract(year from age(p_to+1,p_from))*12+extract(month from age(p_to+1,p_from))))),
      'treatmentMargin',coalesce((select booking.bi_value(round(100*(sum(revenue)-sum(cost))/nullif(sum(revenue),0),2),true)
        from treatments having count(*)>0),booking.bi_value(null,false,false))
    ),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',x.id,'label',x.name,'group','center','metrics',jsonb_build_object(
        'net',booking.bi_value((r.report->>'net')::numeric,r.observed),
        'cost',booking.bi_value(-(r.report->>'direct')::numeric,r.observed),
        'result',booking.bi_value((r.report->>'result')::numeric,r.observed),
        'margin',booking.bi_value((r.report->>'margin')::numeric,r.observed))) order by x.name,x.id)
      from booking.controller_dimensions x
      cross join lateral (
        select booking.controller_report(p_from,p_to,p_regime,x.id) report,
          exists(select 1 from booking.controller_activity a
            join lateral (select c.center_id from booking.controller_classifications c where c.title_id=a.title_id order by c.seq desc limit 1) cl on true
            where cl.center_id=x.id and a.regime=p_regime and a.effective_on between p_from and p_to)
          or p_regime='accrual' and (exists(select 1 from booking.inventory_movements m where m.center_id=x.id and m.direct_cost<>0
            and m.effective_on between p_from and p_to) or exists(select 1 from booking.lab_costs l
            where l.center_id=x.id and l.effective_on between p_from and p_to)) observed
      ) r
      where x.kind='center' and (p_center is null or p_center=x.id) and r.observed
    ),'[]')||coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label,'group','treatment','metrics',jsonb_build_object(
        'traceRevenue',booking.bi_value(t.revenue,true),'traceCost',booking.bi_value(t.cost,true),
        'traceContribution',booking.bi_value(t.revenue-t.cost,true),
        'treatmentMargin',booking.bi_value(round(100*(t.revenue-t.cost)/nullif(t.revenue,0),2),true))) order by t.label,t.id)
      from treatments t
    ),'[]') else '[]'::jsonb end
  ) from d,balances b,cash c,proposals p,issued i,goals g;
$$;

create function booking.bi_minutes(p_ranges tstzmultirange) returns numeric
language sql immutable set search_path='' as $$
  select coalesce(sum(extract(epoch from(upper(x)-lower(x)))/60),0) from unnest(p_ranges) x;
$$;

create function booking.bi_operations(p_scope jsonb,p_from date,p_to date,p_staff uuid,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with dates as (
    select p_from::timestamp at time zone 'America/Sao_Paulo' since,
      (p_to+1)::timestamp at time zone 'America/Sao_Paulo' until
  ), window_entries as (
    select w.professional_id,
      tstzrange((d.day+w.opens_at) at time zone 'America/Sao_Paulo',(d.day+w.closes_at) at time zone 'America/Sao_Paulo','[)') slot
    from generate_series(0,p_to-p_from) n
    cross join lateral (select p_from+n as day) d
    join booking.working_hours w on w.active and w.effective_dates @> d.day and w.weekday=extract(dow from d.day)
    where p_staff is null or p_staff=w.professional_id
  ), windows as (
    select professional_id,range_agg(slot) offered from window_entries group by professional_id
  ), a as materialized (
    select a.id,a.professional_id,a.patient_id,a.status,a.occupied,
      j.arrived_at,j.started_at,j.finished_at,a.starts_at
    from booking.appointments a cross join dates d
    left join booking.reception_journeys j on j.appointment_id=a.id
    where a.starts_at>=d.since and a.starts_at<d.until and a.status<>'remarcado'
      and (p_staff is null or a.professional_id=p_staff)
  ), slots as (
    select professional_id,range_agg(occupied) as booked from a
    where status in ('solicitado','confirmado','concluido','nao-compareceu') group by professional_id
  ), occupancy as (
    select coalesce(w.professional_id,s.professional_id) professional_id,
      booking.bi_minutes(w.offered) configured,booking.bi_minutes(w.offered-coalesce(b.blocks,'{}')) usable,
      booking.bi_minutes(s.booked*tstzmultirange(tstzrange(d.since,d.until,'[)'))) reserved,
      booking.bi_minutes((w.offered-coalesce(b.blocks,'{}'))*s.booked) occupied
    from windows w full join slots s on s.professional_id=w.professional_id cross join dates d
    left join lateral (
      select range_agg(sb.occupied) blocks from booking.schedule_blocks sb
      where w.professional_id is not null and sb.active and (sb.professional_id is null or sb.professional_id=w.professional_id)
        and sb.occupied && tstzrange(d.since,d.until,'[)')
    ) b on true
  ), activity as (
    select count(*) visits,count(*) filter(where status='concluido') completed,
      count(*) filter(where status='nao-compareceu') absences,count(*) filter(where status='cancelado') cancelled,
      count(*) filter(where status in ('concluido','nao-compareceu')) decided,
      count(distinct patient_id) filter(where status='concluido') attended,
      round(avg(extract(epoch from (started_at-arrived_at))/60) filter(where status='concluido'),2) wait,
      round(avg(extract(epoch from (finished_at-started_at))/60) filter(where status='concluido'),2) duration,
      sum(extract(epoch from(finished_at-started_at))/60) filter(where status='concluido') actual
    from a
  ), enrolled as (
    select count(*) population,count(*) filter(where p.created_at>=d.since) new_count
    from booking.patients p cross join dates d where p_staff is null and p.anonymized_at is null and p.created_at<d.until
  ), repeat_visits as (
    select count(*) filter(where v.total>=2) recurrent,
      count(*) filter(where exists(select 1 from booking.appointments h where h.patient_id=v.patient_id
        and h.status='concluido' and h.starts_at<d.since and (p_staff is null or h.professional_id=p_staff))) returning_count
    from (select patient_id,count(*) total from a where status='concluido' group by patient_id) v cross join dates d
  ), clinical as (
    select count(*) records from booking.clinical_record_versions cv join booking.clinical_records r on r.id=cv.record_id cross join dates d
    where p_scope->'permissoes' ? 'clinical.read' and p_scope->>'perfil'='dentista' and r.professional_id=p_staff
      and cv.operation='finalize' and cv.created_at>=d.since and cv.created_at<d.until
  ), total_slots as (
    select coalesce(sum(configured),0) configured,coalesce(sum(usable),0) usable,
      coalesce(sum(reserved),0) reserved,coalesce(sum(occupied),0) occupied from occupancy
  )
  select jsonb_build_object(
    'metrics',jsonb_build_object(
      'newPatients',booking.bi_value(n.new_count,n.population>0,p_staff is null),
      'seenPatients',booking.bi_value(a.attended,a.visits>0),
      'recurrent',booking.bi_value(r.recurrent,a.attended>0),
      'returning',booking.bi_value(r.returning_count,a.attended>0),
      'completed',booking.bi_value(a.completed,a.visits>0),
      'noShow',booking.bi_value(a.absences,a.visits>0),
      'cancelled',booking.bi_value(a.cancelled,a.visits>0),
      'attendance',booking.bi_value(round(100*a.completed::numeric/nullif(a.decided,0),2),a.visits>0),
      'configured',booking.bi_value(round(t.configured,2),t.configured>0),
      'usable',booking.bi_value(round(t.usable,2),t.configured>0),
      'reserved',booking.bi_value(round(t.reserved,2),a.visits>0 or t.configured>0),
      'occupation',booking.bi_value(round(100*t.occupied/nullif(t.usable,0),2),a.visits>0 or t.configured>0),
      'actual',booking.bi_value(round(a.actual,2),a.actual is not null),
      'wait',booking.bi_value(a.wait,a.wait is not null),
      'duration',booking.bi_value(a.duration,a.duration is not null),
      'clinicalFinal',booking.bi_value(cl.records,cl.records>0,p_scope->>'perfil'='dentista' and p_scope->'permissoes' ? 'clinical.read')
    ),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name,'group','professional','metrics',jsonb_build_object(
        'completed',booking.bi_value(m.completed,m.visits>0),'noShow',booking.bi_value(m.absences,m.visits>0),
        'wait',booking.bi_value(m.wait,m.wait is not null),'duration',booking.bi_value(m.duration,m.duration is not null),
        'configured',booking.bi_value(round(o.configured,2),o.configured>0),
        'occupation',booking.bi_value(round(100*o.occupied/nullif(o.usable,0),2),o.configured>0 or m.visits>0)
      )) order by p.display_name,p.id)
      from booking.professionals p left join occupancy o on o.professional_id=p.id
      cross join lateral (
        select count(*) visits,count(*) filter(where x.status='concluido') completed,
          count(*) filter(where x.status='nao-compareceu') absences,
          round(avg(extract(epoch from(x.started_at-x.arrived_at))/60) filter(where x.status='concluido'),2) wait,
          round(avg(extract(epoch from(x.finished_at-x.started_at))/60) filter(where x.status='concluido'),2) duration
        from a x where x.professional_id=p.id
      ) m
      where (p_staff is null or p_staff=p.id) and (o.professional_id is not null or m.visits>0)
    ),'[]') else '[]'::jsonb end
  ) from activity a,enrolled n,repeat_visits r,total_slots t,clinical cl;
$$;

create function booking.bi_commercial(p_scope jsonb,p_from date,p_to date,p_origin booking.crm_source,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with visible as materialized (
    select o.* from booking.crm_opportunities o
    where booking.crm_visible(p_scope,o.owner,o.patient_id) and (p_origin is null or o.origin=p_origin)
  ), dates as (
    select p_from::timestamp at time zone 'America/Sao_Paulo' since,
      (p_to+1)::timestamp at time zone 'America/Sao_Paulo' until,
      (statement_timestamp() at time zone 'America/Sao_Paulo')::date today
  ), cohort as (
    select o.* from visible o cross join dates d where o.created_at>=d.since and o.created_at<d.until
  ), stages as (
    select h.opportunity_id,h.stage,min(h.happened_at) first_at
    from booking.crm_history h join cohort o on o.id=h.opportunity_id cross join dates d
    where h.happened_at<d.until group by h.opportunity_id,h.stage
  ), pipeline as (
    select count(*) records,count(*) filter(where stage not in ('converted','lost')) open,
      coalesce(sum(estimate) filter(where stage not in ('converted','lost')),0) estimate from visible
  ), history as (
    select h.opportunity_id,h.reason,h.stage,h.owner,h.version,h.happened_at
    from booking.crm_history h join visible o on o.id=h.opportunity_id cross join dates d
    where h.happened_at>=d.since and h.happened_at<d.until and h.operation='move'
  ), activity as (
    select count(distinct opportunity_id) filter(where stage='lost') lost,
      count(distinct opportunity_id) filter(where stage='converted') converted from history
  ), quotes as (
    select count(*) filter(where event='presented') presented,count(*) filter(where event='approved') approved,
      round(avg(amount) filter(where event='approved')) ticket,coalesce(sum(amount) filter(where event='approved'),0) accepted
    from booking.bi_budget_events(p_from,p_to) e join visible v on v.budget_id=e.id
    where p_scope->'permissoes' ? 'budgets.read'
  ), tasks as (
    select count(*) as records,count(*) filter(where t.state='open') open,
      count(*) filter(where t.state='open' and t.due_on<d.today) late
    from booking.crm_tasks t join visible v on t.opportunity_id=v.id cross join dates d
    where t.purpose<>'care' and (p_scope->>'perfil'='administrador' or t.owner=auth.uid())
  ), by_stage as (
    select k.stage,count(s.opportunity_id) total from unnest(enum_range(null::booking.crm_stage)) k(stage)
    left join stages s on s.stage=k.stage group by k.stage
  ), n as (select count(*) cohort_count from cohort)
  select jsonb_build_object(
    'metrics', jsonb_build_object(
      'leads',booking.bi_value(n.cohort_count,p.records>0),
      'converted',booking.bi_value(a.converted,p.records>0),
      'conversion',booking.bi_value(round(100*(select total from by_stage where stage='converted')::numeric/nullif(n.cohort_count,0),2),n.cohort_count>0),
      'open',booking.bi_value(p.open,p.records>0),
      'lost',booking.bi_value(a.lost,p.records>0),
      'estimate',booking.bi_value(p.estimate,p.records>0,p_scope->'permissoes' ? 'crm.values'),
      'presented',booking.bi_value(q.presented,p.records>0,p_scope->'permissoes' ? 'budgets.read'),
      'approvedCount',booking.bi_value(q.approved,p.records>0,p_scope->'permissoes' ? 'budgets.read'),
      'approved',booking.bi_value(q.accepted,q.approved>0,p_scope->'permissoes' ?& array['crm.values','budgets.read']),
      'ticket',booking.bi_value(q.ticket,q.approved>0,p_scope->'permissoes' ?& array['crm.values','budgets.read']),
      'followups',booking.bi_value(t.open,t.records>0), 'lateFollowups',booking.bi_value(t.late,t.records>0),
      'meanConversion',booking.bi_value((
        select round(avg(extract(epoch from(s.first_at-c.created_at))/86400),2) from stages s join cohort c on c.id=s.opportunity_id
        where s.stage='converted'),n.cohort_count>0)
    ),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',item.id,'label',item.label,'group',item.dimension,'metrics',item.metrics) order by item.position,item.label,item.id)
      from (
        select origin::text id,origin::text label,'origin' dimension,1 position,
          jsonb_build_object('leads',booking.bi_value(count(*),true)) metrics from cohort group by origin
        union all
        select stage::text,stage::text,'stage',2,jsonb_build_object('leads',booking.bi_value(total,n.cohort_count>0),
          'conversion',booking.bi_value(round(100*total::numeric/nullif(n.cohort_count,0),2),n.cohort_count>0)) from by_stage
        union all
        select md5(h.reason),h.reason,'loss',3,jsonb_build_object('lost',booking.bi_value(count(*),true))
        from (select distinct on(opportunity_id) opportunity_id,reason from history where stage='lost' order by opportunity_id,version desc) h
        where h.reason is not null group by h.reason
        union all
        select h.owner::text,'Responsável '||left(h.owner::text,8),'owner',4,
          jsonb_build_object('converted',booking.bi_value(count(distinct h.opportunity_id),true)) from history h
        where h.stage='converted' and p_scope->'permissoes' ? 'crm.assign' group by h.owner
      ) item
    ),'[]') else '[]'::jsonb end
  ) from n,pipeline p,activity a,quotes q,tasks t;
$$;

create function booking.bi_inventory(p_scope jsonb,p_from date,p_to date,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with raw as materialized (
    select m.id,m.material_id,m.lot_id,m.quantity,m.value,m.effective_on,m.direct_cost,m.kind,m.reverses
    from booking.inventory_movements m where m.effective_on<=p_to
  ), lots as (
    select r.lot_id,sum(quantity) balance from raw r group by r.lot_id
  ), stock as (
    select m.id,m.name,m.minimum,m.active,m.consumption_unit,count(r.id) records,
      coalesce(sum(r.quantity),0) balance,coalesce(sum(r.value),0) value
    from booking.inventory_materials m left join raw r on r.material_id=m.id
    group by m.id,m.name,m.minimum,m.active,m.consumption_unit
  ), used as (
    select r.material_id,count(*) records,
      coalesce(-sum(r.quantity) filter(where coalesce(o.kind,r.kind)='consume'),0) consumed,
      coalesce(-sum(r.quantity) filter(where coalesce(o.kind,r.kind)='loss'),0) lost,
      coalesce(-sum(r.quantity) filter(where coalesce(o.kind,r.kind)='discard'),0) discarded,
      coalesce(sum(r.direct_cost) filter(where coalesce(o.kind,r.kind) in ('consume','loss','discard')),0) expense
    from raw r left join raw o on o.id=r.reverses
    where r.effective_on>=p_from and coalesce(o.kind,r.kind) in ('consume','loss','discard') group by r.material_id
  ), sums as (
    select count(*) materials,coalesce(sum(records),0) records,coalesce(sum(value),0) value,
      count(*) filter(where active and balance<=minimum) critical from stock
  ), shortages as (
    select count(*) records,count(*) filter(where l.expires<p_to) expired,
      count(*) filter(where l.expires between p_to and p_to+30) expiring,
      count(*) filter(where l.blocked) blocked
    from lots b join booking.inventory_lots l on l.id=b.lot_id where b.balance>0
  ), activity as (
    select count(*) records,coalesce(sum(expense),0) amount,
      count(*) filter(where consumed<>0) consumed, count(*) filter(where lost<>0) lost,
      count(*) filter(where discarded<>0) discarded from used
  ), rights as (
    select p_scope->'permissoes' ?| array['inventory.manage','inventory.purchase','inventory.payable','inventory.adjust'] can_value
  )
  select jsonb_build_object(
    'metrics',jsonb_build_object(
      'stockValue',booking.bi_value(s.value,s.records>0,r.can_value),
      'critical',booking.bi_value(s.critical,s.materials>0),
      'expiredLots',booking.bi_value(l.expired,l.records>0),
      'expiringLots',booking.bi_value(l.expiring,l.records>0),
      'blockedLots',booking.bi_value(l.blocked,l.records>0),
      'consumed',booking.bi_value(a.consumed,a.records>0),
      'lostMaterials',booking.bi_value(a.lost,a.records>0),
      'discarded',booking.bi_value(a.discarded,a.records>0),
      'materialCost',booking.bi_value(a.amount,a.records>0,r.can_value)
    ),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'label',m.name||' · '||m.consumption_unit,'group','material',
        'metrics',jsonb_build_object('stockValue',booking.bi_value(m.value,m.records>0,r.can_value),
          'balance',booking.bi_value(m.balance/1000,m.records>0),'minimum',booking.bi_value(m.minimum::numeric/1000,true),
          'usage',booking.bi_value(u.consumed/1000,u.records>0),'lostQuantity',booking.bi_value(u.lost/1000,u.records>0),
          'discardQuantity',booking.bi_value(u.discarded/1000,u.records>0),
          'materialCost',booking.bi_value(u.expense,u.records>0,r.can_value))) order by m.name,m.id)
      from stock m left join used u on u.material_id=m.id where m.active or m.records>0
    ),'[]') else '[]'::jsonb end
  ) from sums s,shortages l,activity a,rights r;
$$;

create function booking.bi_lab(p_scope jsonb,p_from date,p_to date,p_staff uuid,p_supplier uuid,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with jobs as (
    select o.* from booking.lab_orders o join booking.patients p on p.id=o.patient_id
    where (p_staff is null or o.professional_id=p_staff)
      and (p_supplier is null or o.supplier_id=p_supplier)
      and (p_scope->>'perfil'<>'dentista' or p.anonymized_at is null)
  ), scope as materialized (
    select o.id,o.supplier_id,received.effective_on delivered,received.expected_on delivered_due,
      latest.state,latest.expected_on,
      (select count(*) from booking.lab_events e where e.order_id=o.id and e.kind='rework' and e.effective_on between p_from and p_to) rework,
      coalesce((select sum(c.amount) from booking.lab_costs c where c.order_id=o.id and c.effective_on between p_from and p_to),0) cost,
      exists(select 1 from booking.lab_costs c where c.order_id=o.id and c.effective_on between p_from and p_to) cost_observed
    from jobs o
    join lateral (select v.state,v.expected_on from booking.lab_order_versions v
      where v.order_id=o.id and v.effective_on<=p_to order by v.version desc limit 1) latest on true
    left join lateral (select v.effective_on,v.expected_on from booking.lab_order_versions v
      where v.order_id=o.id and v.state='received' and v.effective_on<=p_to order by v.version limit 1) received on true
  ), stats as (
    select supplier_id,count(*) records,count(*) filter(where delivered between p_from and p_to) delivered,
      count(*) filter(where delivered between p_from and p_to and delivered<=delivered_due) ontime,
      count(*) filter(where expected_on<p_to and state not in ('draft','received','checked','installed','cancelled')) overdue,
      coalesce(sum(rework),0) rework, coalesce(sum(cost),0) cost, coalesce(bool_or(cost_observed),false) cost_observed
    from scope group by grouping sets ((supplier_id),())
  ), metrics as (
    select supplier_id,jsonb_build_object(
      'delivered',booking.bi_value(delivered,records>0),
      'onTime',booking.bi_value(round(100*ontime::numeric/nullif(delivered,0),2),records>0),
      'labOverdue',booking.bi_value(overdue,records>0),
      'rework',booking.bi_value(rework,records>0),
      'labCost',booking.bi_value(cost,cost_observed,p_scope->'permissoes' ? 'lab.finance')
    ) result from stats
  )
  select jsonb_build_object('metrics',(select result from metrics where supplier_id is null),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',m.supplier_id,'label',f.name,'group','supplier','metrics',m.result) order by f.name,m.supplier_id)
      from metrics m join booking.finance_catalog f on f.id=m.supplier_id
    ),'[]') else '[]'::jsonb end);
$$;

create function booking.bi_section(p_scope jsonb,p_section text,p_from date,p_to date,p_regime text,
  p_staff uuid,p_dimension uuid,p_origin booking.crm_source,p_details boolean,p_history boolean)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  report jsonb;
  result jsonb;
  goals jsonb;
begin
  report:=case p_section
    when 'financial' then booking.bi_financial(p_scope,p_from,p_to,p_regime,p_dimension,p_details)
    when 'operations' then booking.bi_operations(p_scope,p_from,p_to,p_staff,p_details)
    when 'commercial' then booking.bi_commercial(p_scope,p_from,p_to,p_origin,p_details)
    when 'inventory' then booking.bi_inventory(p_scope,p_from,p_to,p_details)
    when 'lab' then booking.bi_lab(p_scope,p_from,p_to,p_staff,p_dimension,p_details)
  end;
  if p_history and p_section='commercial' then
    select (report->'metrics')||jsonb_object_agg(k,booking.bi_value(null,false,false)) into result
    from unnest(array['open','estimate','followups','lateFollowups']) k;
    report:=jsonb_set(report,'{metrics}',result);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('month',m.month,'key',m.key,'target',m.target) order by m.month,m.key),'[]')
    into goals from (
      select distinct on (g.month,g.key) g.month,g.key,g.target
      from booking.bi_goals g
      where g.section=p_section and p_staff is null and p_dimension is null and p_origin is null
        and p_scope->>'perfil'='administrador' and p_from=date_trunc('month',p_from)::date
        and p_to=(date_trunc('month',p_to)+interval '1 month - 1 day')::date and g.month between p_from and p_to
      order by g.month,g.key,g.seq desc
    ) m;
  return report||jsonb_build_object('goals',goals);
end;
$$;

create function booking_api.admin_bi_query(p_data jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  section text:=p_data->>'section';
  range_kind text:=coalesce(p_data->>'period','custom');
  selection date:=coalesce((p_data->>'anchor')::date,(statement_timestamp() at time zone 'America/Sao_Paulo')::date);
  date_from date:=(p_data->>'from')::date;
  date_to date:=(p_data->>'to')::date;
  previous_from date;
  previous_to date;
  regime text:=coalesce(p_data->>'regime','accrual');
  staff uuid:=(p_data->>'professional')::uuid;
  staff_scope uuid:=(scope->>'profissionalId')::uuid;
  cost_center uuid:=(p_data->>'center')::uuid;
  supplier uuid:=(p_data->>'supplier')::uuid;
  dimension uuid;
  origin booking.crm_source:=(p_data->>'origin')::booking.crm_source;
  page_no int:=coalesce((p_data->>'page')::int,0);
  trend boolean:=coalesce((p_data->>'trend')::boolean,false);
  summary_only boolean:=coalesce((p_data->>'summary')::boolean,false);
  span interval;
  current_result jsonb;
  previous_result jsonb;
  points jsonb;
  allow_staff boolean;
begin
  perform booking.treatment_require(scope,'bi.read');
  if op='options' then
    return jsonb_build_object(
      'sections',coalesce((select jsonb_agg(s order by ord) from unnest(array['financial','operations','commercial','inventory','lab'])
        with ordinality u(s,ord) where booking.bi_allowed(scope,s)),'[]'),
      'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name) order by p.display_name,p.id)
        from booking.professionals p where (booking.bi_allowed(scope,'operations') or
          (booking.bi_allowed(scope,'lab') and scope->'permissoes' ? 'agenda.read' and scope->>'perfil'<>'financeiro'))
          and (scope->>'perfil'<>'dentista' or p.id=staff_scope)),'[]'),
      'centers',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'label',d.name) order by d.name,d.id)
        from booking.controller_dimensions d where d.kind='center' and booking.bi_allowed(scope,'financial')),'[]'),
      'suppliers',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'label',f.name) order by f.name,f.id)
        from booking.lab_partners p join booking.finance_catalog f on f.id=p.supplier_id where booking.bi_allowed(scope,'lab')
          and (scope->>'perfil'<>'dentista' or exists(select 1 from booking.lab_orders o
            join booking.patients a on a.id=o.patient_id and a.anonymized_at is null
            where o.supplier_id=p.supplier_id and o.professional_id=staff_scope))),'[]'),
      'exportable',coalesce((select jsonb_agg(s) from unnest(array['financial','operations','commercial','inventory','lab']) s
        where booking.bi_allowed(scope,s) and scope->'permissoes' ? 'bi.export'
          and (s<>'financial' or scope->'permissoes' ? 'controller.export')),'[]'),
      'goals',coalesce(scope->'permissoes' ? 'bi.goals',false)
    );
  end if;
  if not booking.bi_allowed(scope,section) then raise exception using errcode='42501',message='bi_source_denied'; end if;
  if op='export' then
    perform booking.treatment_require(scope,'bi.export');
    if section='financial' then perform booking.treatment_require(scope,'controller.export'); end if;
    summary_only:=false;
  elsif op is distinct from 'report' then raise exception using errcode='BK005',message='invalid_bi_operation'; end if;

  allow_staff:=section='operations' or
    (section='lab' and scope->>'perfil'<>'financeiro' and scope->'permissoes' ? 'agenda.read');
  if staff is not null and not allow_staff then raise exception using errcode='42501',message='bi_professional_filter_denied'; end if;
  if scope->>'perfil'='dentista' and section in ('operations','lab') then
    if staff_scope is null or (staff is not null and staff is distinct from staff_scope) then
      raise exception using errcode='42501',message='bi_professional_scope'; end if;
    staff:=staff_scope;
  end if;
  if (cost_center is not null and section<>'financial') or (supplier is not null and section<>'lab')
    or (origin is not null and section<>'commercial') or regime not in ('accrual','cash') or page_no not between 0 and 1000
    or (staff is not null and not exists(select 1 from booking.professionals where id=staff))
    or (cost_center is not null and not exists(select 1 from booking.controller_dimensions where id=cost_center and kind='center'))
    or (supplier is not null and not exists(select 1 from booking.lab_partners where supplier_id=supplier)) then
    raise exception using errcode='BK005',message='invalid_bi_filters';
  end if;
  if supplier is not null and scope->>'perfil'='dentista' and not exists(
    select 1 from booking.lab_orders o join booking.patients p on p.id=o.patient_id
    where o.supplier_id=supplier and o.professional_id=staff and p.anonymized_at is null
  ) then raise exception using errcode='BK005',message='invalid_bi_filters'; end if;
  dimension:=coalesce(cost_center,supplier);
  if range_kind in ('month','quarter','year') then
    if not isfinite(selection) or selection not between date '2001-01-01' and date '2099-12-31' then
      raise exception using errcode='BK005',message='invalid_bi_anchor'; end if;
    span:=case range_kind when 'month' then interval '1 month' when 'quarter' then interval '3 months' else interval '1 year' end;
    date_from:=date_trunc(range_kind,selection)::date;
    date_to:=(date_from+span)::date-1;
    previous_from:=(date_from-span)::date;
  elsif range_kind='custom' and date_from is not null and date_to is not null and isfinite(date_from) and isfinite(date_to)
    and date_from>=date '2001-01-01' and date_to<=date '2099-12-31' and date_to-date_from between 0 and 731 then
    previous_from:=date_from-(date_to-date_from+1);
  else raise exception using errcode='BK005',message='invalid_bi_period'; end if;
  previous_to:=date_from-1;
  current_result:=booking.bi_section(scope,section,date_from,date_to,regime,staff,dimension,origin,not summary_only,false);
  previous_result:=booking.bi_section(scope,section,previous_from,previous_to,regime,staff,dimension,origin,false,true);
  if trend and not summary_only then
    select coalesce(jsonb_agg(jsonb_build_object('from',parts.first_day,'to',parts.last_day,
      'metrics',booking.bi_section(scope,section,parts.first_day,parts.last_day,regime,staff,dimension,origin,false,
        parts.last_day<>date_to)->'metrics') order by parts.first_day),'[]') into points
    from (
      select greatest(date_from,s::date) first_day,
        least(date_to,(s+interval '1 month - 1 day')::date) last_day
      from generate_series(date_trunc('month',date_from),date_trunc('month',date_to),interval '1 month') s where date_to-date_from>=31
      union all
      select s::date,least(date_to,s::date+6)
      from generate_series(date_from::timestamp,date_to::timestamp,interval '7 days') s where date_to-date_from<31
    ) parts;
  end if;
  return jsonb_build_object('from',date_from,'to',date_to,'previousFrom',previous_from,'previousTo',previous_to,
    'updated',statement_timestamp(),'section',section,'regime',regime,
    'metrics',current_result->'metrics','previous',previous_result->'metrics',
    'goals',current_result->'goals','trend',coalesce(points,'[]'),
    'details',booking.bi_rows(current_result->'details',page_no));
exception when data_exception then raise exception using errcode='BK005',message='invalid_bi_query';
end;
$$;

create function booking_api.admin_bi_goal(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  section_name text:=p_data->>'section';
  metric_key text:=p_data->>'key';
  period_month date:=(p_data->>'month')::date;
  goal_target int:=(p_data->>'target')::int;
  goal_reason text:=btrim(p_data->>'reason');
  operation_key uuid:=(p_data->>'command')::uuid;
  former booking.bi_goals;
begin
  perform booking.treatment_require(scope,'bi.goals');
  if not booking.bi_allowed(scope,section_name) then raise exception using errcode='42501',message='bi_goal_source_denied'; end if;
  if period_month is null or period_month not between date '2001-01-01' and date '2099-12-31' or operation_key is null then
    raise exception using errcode='BK005',message='invalid_bi_goal'; end if;
  perform pg_advisory_xact_lock(2200,hashtext(auth.uid()::text));
  select * into former from booking.bi_goals where actor=auth.uid() and command=operation_key;
  if found then
    if (former.section,former.key,former.month,former.target,former.reason)
      is distinct from (section_name,metric_key,period_month,goal_target,goal_reason) then
      raise exception using errcode='BK004',message='bi_goal_key_conflict'; end if;
  else
    insert into booking.bi_goals(section,key,month,target,actor,command,reason)
    values(section_name,metric_key,period_month,goal_target,auth.uid(),operation_key,goal_reason);
    insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(auth.uid(),'bi.goal',operation_key,operation_key,'permitido',jsonb_build_object('categoria','indicadores','secao',section_name,'metrica',metric_key));
  end if;
  return jsonb_build_object('saved',true);
exception when data_exception or check_violation or not_null_violation
  then raise exception using errcode='BK005',message='invalid_bi_goal';
end;
$$;

revoke all on function booking.bi_allowed(jsonb,text),booking.bi_value(numeric,boolean,boolean),
  booking.bi_rows(jsonb,int),booking.bi_budget_events(date,date),booking.bi_minutes(tstzmultirange),
  booking.bi_treatment(jsonb,date,date,text,uuid),booking.bi_financial(jsonb,date,date,text,uuid,boolean),booking.bi_operations(jsonb,date,date,uuid,boolean),
  booking.bi_commercial(jsonb,date,date,booking.crm_source,boolean),booking.bi_inventory(jsonb,date,date,boolean),
  booking.bi_lab(jsonb,date,date,uuid,uuid,boolean),booking.bi_section(jsonb,text,date,date,text,uuid,uuid,booking.crm_source,boolean,boolean)
from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_bi_query(jsonb),booking_api.admin_bi_goal(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_bi_query(jsonb),booking_api.admin_bi_goal(jsonb) to authenticated;
notify pgrst,'reload schema';
