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
  'controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change'
));

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v17;
revoke all on function booking.admin_context_v17() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb := booking.admin_context_v17();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed := case scope->>'perfil'
    when 'administrador' then array['controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export']
    when 'financeiro' then array['controller.read','controller.classify','controller.reconcile','controller.close','controller.export']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create table booking.controller_dimensions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('account','center')),
  code text not null check (code ~ '^[A-Za-z0-9.-]{1,24}$'),
  name text not null check (length(btrim(name)) between 2 and 100),
  bucket text check (bucket in ('revenue','deduction','direct','admin','commercial','financial','other')),
  active boolean not null default true,
  unique(kind,code),
  check ((kind='account')=(bucket is not null))
);
insert into booking.controller_dimensions(kind,code,name,bucket) values
  ('account','1','Receitas de serviços','revenue'),('account','2','Deduções','deduction'),
  ('account','3','Custos diretos','direct'),('account','3.1','Materiais','direct'),
  ('account','3.2','Laboratório','direct'),('account','4','Despesas administrativas','admin'),
  ('account','5','Despesas comerciais','commercial'),('account','6','Despesas financeiras','financial'),
  ('account','7','Outros resultados','other'),('center','GERAL','Geral',null);

create table booking.controller_classifications (
  seq bigint generated always as identity primary key,
  title_id uuid not null references booking.finance_titles,
  account_id uuid not null references booking.controller_dimensions,
  center_id uuid not null references booking.controller_dimensions,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_classification_latest on booking.controller_classifications(title_id,seq desc);
create table booking.controller_recognition (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references booking.finance_titles,
  effective_on date not null check (isfinite(effective_on)),
  reversed_id uuid unique references booking.controller_recognition,
  adjustment bigint not null default 0,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_recognition_title on booking.controller_recognition(title_id);
create table booking.controller_periods (
  seq bigint generated always as identity primary key,
  month date not null check (isfinite(month) and extract(day from month)=1),
  closed boolean not null,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_period_latest on booking.controller_periods(month,seq desc);
create table booking.controller_goals (
  seq bigint generated always as identity primary key,
  month date not null check (isfinite(month) and extract(day from month)=1),
  revenue bigint not null check (revenue between 0 and 1000000000000),
  result bigint not null check (abs(result)<=1000000000000),
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_goal_latest on booking.controller_goals(month,seq desc);
create table booking.controller_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references booking.finance_catalog,
  digest bytea not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  unique(account_id,digest)
);
create table booking.controller_statement (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references booking.controller_imports,
  account_id uuid not null references booking.finance_catalog,
  booked_on date not null check (isfinite(booked_on)),
  amount bigint not null check (amount<>0 and abs(amount)<=2000000000000),
  reference text not null check (length(reference) between 1 and 120),
  unique(account_id,reference)
);
create index controller_statement_month on booking.controller_statement(account_id,booked_on);
create table booking.controller_matches (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references booking.finance_catalog,
  statement_ids uuid[] not null,
  cash_ids uuid[] not null,
  difference bigint not null,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_match_statements on booking.controller_matches using gin(statement_ids);
create index controller_match_cash on booking.controller_matches using gin(cash_ids);
create table booking.controller_unmatches (
  match_id uuid primary key references booking.controller_matches,
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create table booking.controller_confirmations (
  seq bigint generated always as identity primary key,
  account_id uuid not null references booking.finance_catalog,
  month date not null check (isfinite(month) and extract(day from month)=1),
  balance bigint not null check (abs(balance)<=2000000000000),
  reason text not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp()
);
create index controller_confirmation_latest on booking.controller_confirmations(account_id,month,seq desc);
create table booking.controller_commands (
  actor uuid not null references auth.users,
  key uuid not null,
  digest bytea not null,
  result jsonb not null,
  primary key(actor,key)
);
do $$
declare name text;
begin
  foreach name in array array['controller_dimensions','controller_classifications','controller_recognition','controller_periods',
    'controller_goals','controller_imports','controller_statement','controller_matches','controller_unmatches','controller_confirmations','controller_commands'] loop
    execute format('alter table booking.%I enable row level security',name);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',name);
    if name<>'controller_dimensions' then
      execute format('create trigger immutable before update or delete on booking.%I for each row execute function booking.clinical_immutable()',name);
    end if;
  end loop;
end;
$$;

create function booking.controller_month(p_date date) returns date language sql immutable set search_path='' as $$
  select date_trunc('month',p_date::timestamp)::date;
$$;
create function booking.controller_lock_month(p_date date) returns void language plpgsql set search_path='' as $$
begin
  if p_date is null or not isfinite(p_date) then
    raise exception using errcode='BK005',message='controller_invalid_date';
  end if;
  perform pg_advisory_xact_lock(1800,0);
  if coalesce((select closed from booking.controller_periods where month=booking.controller_month(p_date) order by seq desc limit 1),false) then
    raise exception using errcode='BK018',message='controller_period_closed';
  end if;
end;
$$;
create function booking.controller_finance_guard() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_table_name='finance_events' then
    perform booking.controller_lock_month(new.effective_on);
    if exists(select 1 from (
      select distinct on (month) month,closed from booking.controller_periods
      where month>booking.controller_month(new.effective_on) order by month,seq desc
    ) latest where closed) then
      raise exception using errcode='BK018',message='controller_later_period_closed';
    end if;
  else
    perform booking.controller_lock_month(new.competency);
  end if;
  return new;
end;
$$;
create trigger controller_month_guard before insert on booking.finance_events for each row execute function booking.controller_finance_guard();
create trigger controller_month_guard before insert on booking.finance_titles for each row execute function booking.controller_finance_guard();

create view booking.controller_active_matches with (security_invoker=true) as
select m.* from booking.controller_matches m where not exists(select 1 from booking.controller_unmatches u where u.match_id=m.id);

create view booking.controller_activity with (security_invoker=true) as
select 'cash'::text as regime,c.effective_on,c.id as source_id,c.account_id,i.title_id,
  case when t.kind='receivable' and e.kind in ('settle','reverse') and posted.expected_on is not null
       then case e.kind when 'settle' then posted.amount else -posted.amount end else c.amount end as amount,
  case when t.kind='receivable' and e.kind in ('settle','reverse') and posted.expected_on is not null
       then case e.kind when 'settle' then -posted.fee else posted.fee end else 0 end as fee,
  0::bigint as deduction
from booking.finance_cash c join booking.finance_events e on e.id=c.id
join booking.finance_installments i on i.id=e.installment_id join booking.finance_titles t on t.id=i.title_id
left join booking.finance_events posted on posted.id=e.related_id
where c.amount is not null and c.category in ('receivable','payable')
union all
select 'accrual',r.effective_on,r.id,null,t.id,
  (case when r.reversed_id is null then 1 else -1 end) *
  (case t.kind when 'receivable' then t.original+t.surcharge+greatest(r.adjustment,0) else -(t.total+r.adjustment) end),
  0,(case when t.kind='receivable' then (case when r.reversed_id is null then 1 else -1 end) *
    (-t.discount+least(r.adjustment,0)) else 0 end)
from booking.controller_recognition r join booking.finance_titles t on t.id=r.title_id
union all
select 'accrual',c.effective_on,c.source_id,c.account_id,c.title_id,0,c.fee,0
from (
  select e.id as source_id,e.effective_on,e.account_id,i.title_id,
    case e.kind when 'settle' then -p.fee else p.fee end as fee
  from booking.finance_events e join booking.finance_events p on p.id=e.related_id
  join booking.finance_installments i on i.id=e.installment_id join booking.finance_titles t on t.id=i.title_id
  where t.kind='receivable' and p.expected_on is not null and p.fee>0 and (e.kind='settle' or
    (e.kind='reverse' and exists(select 1 from booking.finance_events s where s.kind='settle' and s.related_id=p.id)))
) c;
revoke all on booking.controller_active_matches,booking.controller_activity from public,anon,authenticated,service_role;

create function booking.controller_report(p_from date,p_to date,p_regime text,p_center uuid) returns jsonb
language sql stable set search_path='' as $$
  with classified as (
    select a.*,coalesce(d.bucket,'unclassified') as bucket
    from booking.controller_activity a
    left join lateral (select account_id,center_id from booking.controller_classifications
      where title_id=a.title_id order by seq desc limit 1) cl on true
    left join booking.controller_dimensions d on d.id=cl.account_id
    where a.regime=p_regime and a.effective_on between p_from and p_to and (p_center is null or cl.center_id=p_center)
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

create function booking.controller_bank_review(p_month date) returns jsonb
language sql stable set search_path='' as $$
  with bounds as (
    select booking.controller_month(p_month) first_day,(booking.controller_month(p_month)+interval '1 month')::date next_day
  ), balances as (
    select a.id,a.name,
      coalesce((select sum(c.amount) from booking.finance_cash c where c.account_id=a.id and c.effective_on<b.next_day),0) as internal,
      (select c.balance from booking.controller_confirmations c where c.account_id=a.id and c.month=b.first_day order by c.seq desc limit 1) as statement,
      (select count(*) from booking.controller_statement s where s.account_id=a.id and s.booked_on>=b.first_day and s.booked_on<b.next_day
        and not exists(select 1 from booking.controller_active_matches m where m.account_id=a.id and m.statement_ids @> array[s.id])) as statement_pending,
      (select count(*) from booking.finance_cash c where c.account_id=a.id and c.effective_on>=b.first_day and c.effective_on<b.next_day
        and c.amount<>0 and c.kind<>'opening' and not exists(select 1 from booking.controller_active_matches m where m.account_id=a.id and m.cash_ids @> array[c.id])) as cash_pending
    from booking.finance_catalog a cross join bounds b where a.kind='account' and a.code is distinct from 'cash'
      and (exists(select 1 from booking.finance_cash c where c.account_id=a.id and c.effective_on>=b.first_day and c.effective_on<b.next_day and c.amount<>0)
      or exists(select 1 from booking.controller_statement s where s.account_id=a.id and s.booked_on>=b.first_day and s.booked_on<b.next_day)
      or exists(select 1 from booking.controller_confirmations c where c.account_id=a.id and c.month=b.first_day))
  )
  select coalesce(jsonb_agg(to_jsonb(balances) order by name,id),'[]') from balances;
$$;

create function booking_api.admin_controller_write(p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  account uuid:=(p_data->>'account')::uuid;
  center uuid:=(p_data->>'center')::uuid;
  day date:=(p_data->>'date')::date;
  month_start date;
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  reason text:=btrim(coalesce(p_data->>'reason',''));
  grant_name text;
  fingerprint bytea;
  saved booking.controller_commands;
  dimension booking.controller_dimensions;
  original booking.finance_titles;
  recognition booking.controller_recognition;
  grp booking.controller_matches;
  stmt_ids uuid[];
  movement_ids uuid[];
  payload jsonb;
  row_data jsonb;
  row_date date;
  statement_sum bigint;
  cash_sum bigint;
  recognized_adjustment bigint;
  selected_count integer;
  result_id uuid;
  answer jsonb;
begin
  grant_name:=case
    when op in ('dimension','classify','recognize','recognize-reverse','goal') then 'controller.classify'
    when op in ('import','match','unmatch','balance') then 'controller.reconcile'
    when op='close' then 'controller.close' when op='reopen' then 'controller.reopen' end;
  perform booking.treatment_require(scope,'controller.read');
  perform booking.treatment_require(scope,grant_name);
  if p_key is null or grant_name is null or octet_length(p_data::text)>150000 or length(reason)>500 then
    raise exception using errcode='BK005',message='controller_invalid_command';
  end if;
  perform 1 from booking.admin_users where user_id=actor_id for share;
  perform pg_advisory_xact_lock(1800,0);
  scope:=booking_api.admin_context();
  perform booking.treatment_require(scope,'controller.read');
  perform booking.treatment_require(scope,grant_name);
  fingerprint:=sha256(convert_to(p_data::text,'UTF8'));
  select * into saved from booking.controller_commands where actor=actor_id and key=p_key;
  if found then
    if saved.digest<>fingerprint then raise exception using errcode='BK004',message='controller_key_conflict'; end if;
    return saved.result;
  end if;

  if op='dimension' then
    if length(reason)<2 then raise exception using errcode='BK005',message='controller_reason_required'; end if;
    if target is null then
      insert into booking.controller_dimensions(kind,code,name,bucket)
      values(p_data->>'kind',upper(p_data->>'code'),btrim(p_data->>'name'),p_data->>'bucket') returning id into result_id;
    else
      -- Retain labels and account nature used by past reports. Inactivation only affects future assignments.
      update booking.controller_dimensions set active=(p_data->>'active')::boolean where id=target returning id into result_id;
    end if;
  elsif op in ('classify','recognize','recognize-reverse') then
    if length(reason)<2 then raise exception using errcode='BK005',message='controller_reason_required'; end if;
    if op='recognize-reverse' then
      select * into recognition from booking.controller_recognition where id=target and reversed_id is null;
      if not found or day<recognition.effective_on or exists(select 1 from booking.controller_recognition where reversed_id=target) then
        raise exception using errcode='BK008',message='controller_recognition_unavailable';
      end if;
      target:=recognition.title_id;
    end if;
    select * into original from booking.finance_titles where id=target;
    if not found then raise exception using errcode='BK009',message='controller_title_unavailable'; end if;
    if op='classify' then
      select * into dimension from booking.controller_dimensions where id=account and kind='account' and active;
      if not found or not exists(select 1 from booking.controller_dimensions where id=center and kind='center' and active)
        or (original.kind='receivable' and dimension.bucket not in ('revenue','other'))
        or (original.kind='payable' and dimension.bucket='revenue') then
        raise exception using errcode='BK005',message='controller_dimension_unavailable';
      end if;
      perform booking.controller_lock_month(original.competency);
      perform booking.controller_lock_month(e.effective_on) from booking.finance_events e
        join booking.finance_installments i on i.id=e.installment_id where i.title_id=target;
      perform booking.controller_lock_month(effective_on) from booking.controller_recognition where title_id=target;
      insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
      values(target,account,center,reason,actor_id);
      result_id:=target;
    else
      perform booking.controller_lock_month(day);
      if day>today or (op='recognize' and not exists(select 1 from booking.controller_classifications where title_id=target))
        or (op='recognize' and not exists(select 1 from booking.finance_balances where title_id=target and status<>'cancelled'))
        or (op='recognize' and exists(select 1 from booking.controller_recognition r where r.title_id=target and r.reversed_id is null
        and not exists(select 1 from booking.controller_recognition x where x.reversed_id=r.id))) then
        raise exception using errcode='BK008',message='controller_recognition_unavailable';
      end if;
      -- Freeze finance adjustments already effective at recognition. A reversal uses the same snapshot.
      if op='recognize' then
        select coalesce(sum(e.amount),0) into recognized_adjustment from booking.finance_events e
        join booking.finance_installments i on i.id=e.installment_id
        where i.title_id=target and e.kind='adjust' and e.effective_on<=day;
        if original.total+recognized_adjustment<0 then raise exception using errcode='BK008',message='controller_invalid_accrual_total'; end if;
      else
        recognized_adjustment:=recognition.adjustment;
      end if;
      insert into booking.controller_recognition(title_id,effective_on,reversed_id,adjustment,reason,actor)
      values(target,day,recognition.id,recognized_adjustment,reason,actor_id) returning id into result_id;
    end if;
  elsif op='import' then
    perform booking.finance_catalog_id(account,'account');
    payload:=p_data->'rows';
    if jsonb_typeof(payload) is distinct from 'array' or jsonb_array_length(payload) not between 1 and 500 then
      raise exception using errcode='BK005',message='controller_invalid_statement';
    end if;
    -- The normalized digest rejects the same statement regardless of row order or file extension.
    insert into booking.controller_imports(account_id,digest,actor)
      select account,sha256(convert_to(jsonb_agg(value order by value->>'reference')::text,'UTF8')),actor_id
      from jsonb_array_elements(payload) returning id into result_id;
    for row_data in select value from jsonb_array_elements(payload) loop
      row_date:=(row_data->>'date')::date;
      perform booking.controller_lock_month(row_date);
      if row_date>today then raise exception using errcode='BK005',message='controller_future_statement'; end if;
      insert into booking.controller_statement(import_id,account_id,booked_on,amount,reference)
      values(result_id,account,row_date,(row_data->>'amount')::bigint,btrim(row_data->>'reference'));
    end loop;
  elsif op in ('match','unmatch') then
    if op='match' then
      perform booking.finance_catalog_id(account,'account');
      if jsonb_typeof(p_data->'statements') is distinct from 'array' or jsonb_typeof(p_data->'movements') is distinct from 'array' then
        raise exception using errcode='BK005',message='controller_invalid_match';
      end if;
      select array_agg(distinct value::uuid) into stmt_ids from jsonb_array_elements_text(p_data->'statements');
      select array_agg(distinct value::uuid) into movement_ids from jsonb_array_elements_text(p_data->'movements');
      if coalesce(cardinality(stmt_ids),0) not between 1 and 50 or coalesce(cardinality(movement_ids),0) not between 1 and 50
        or exists(select 1 from booking.controller_active_matches where account_id=account
          and (statement_ids && stmt_ids or cash_ids && movement_ids)) then
        raise exception using errcode='BK010',message='controller_already_matched';
      end if;
    else
      select * into grp from booking.controller_active_matches where id=target;
      if not found or length(reason)<2 then raise exception using errcode='BK008',message='controller_match_unavailable'; end if;
      account:=grp.account_id;
      stmt_ids:=grp.statement_ids;
      movement_ids:=grp.cash_ids;
    end if;
    perform booking.controller_lock_month(booked_on) from booking.controller_statement where id=any(stmt_ids) and account_id=account;
    perform booking.controller_lock_month(effective_on) from booking.finance_cash where id=any(movement_ids) and account_id=account;
    if op='match' then
      select count(*),sum(amount) into selected_count,statement_sum from booking.controller_statement where id=any(stmt_ids) and account_id=account;
      if selected_count<>cardinality(stmt_ids) then raise exception using errcode='BK009',message='controller_statement_unavailable'; end if;
      select count(*),sum(amount) into selected_count,cash_sum from booking.finance_cash
      where id=any(movement_ids) and account_id=account and amount<>0 and kind<>'opening';
      if selected_count<>cardinality(movement_ids) then raise exception using errcode='BK009',message='controller_movement_unavailable'; end if;
      if statement_sum<>cash_sum and length(reason)<2 then raise exception using errcode='BK008',message='controller_explain_difference'; end if;
      insert into booking.controller_matches(account_id,statement_ids,cash_ids,difference,reason,actor)
      values(account,stmt_ids,movement_ids,statement_sum-cash_sum,reason,actor_id) returning id into result_id;
    else
      insert into booking.controller_unmatches(match_id,reason,actor) values(target,reason,actor_id);
      result_id:=target;
    end if;
  elsif op in ('balance','goal','close','reopen') then
    month_start:=booking.controller_month(day);
    if length(reason)<2 or month_start is null or not isfinite(month_start) or day<>month_start then
      raise exception using errcode='BK005',message='controller_invalid_month';
    end if;
    if op<>'reopen' then perform booking.controller_lock_month(month_start); end if;
    if op='balance' then
      perform booking.finance_catalog_id(account,'account');
      insert into booking.controller_confirmations(account_id,month,balance,reason,actor)
      values(account,month_start,(p_data->>'amount')::bigint,reason,actor_id);
    elsif op='goal' then
      insert into booking.controller_goals(month,revenue,result,reason,actor)
      values(month_start,(p_data->>'revenue')::bigint,(p_data->>'result')::bigint,reason,actor_id);
    else
      if op='close' and (month_start>=booking.controller_month(today)
        or exists(select 1 from jsonb_array_elements(booking.controller_bank_review(month_start)) b
          where b->>'statement' is null or b->>'statement'<>b->>'internal'
          or (b->>'statement_pending')::integer>0 or (b->>'cash_pending')::integer>0)
        or (booking.controller_report(month_start,(month_start+interval '1 month - 1 day')::date,'cash',null)->>'unclassified_count')::integer>0
        or exists(select 1 from booking.controller_active_matches m where m.difference<>0
          and (exists(select 1 from booking.controller_statement s where s.id=any(m.statement_ids) and booking.controller_month(s.booked_on)=month_start)
          or exists(select 1 from booking.finance_cash c where c.account_id=m.account_id and c.id=any(m.cash_ids) and booking.controller_month(c.effective_on)=month_start)))) then
        raise exception using errcode='BK008',message='controller_month_has_pending';
      end if;
      if op='reopen' and not coalesce((select closed from booking.controller_periods where month=month_start order by seq desc limit 1),false) then
        raise exception using errcode='BK008',message='controller_month_open';
      end if;
      insert into booking.controller_periods(month,closed,reason,actor) values(month_start,op='close',reason,actor_id);
    end if;
  end if;
  if result_id is null and month_start is null then raise exception using errcode='BK009',message='controller_object_unavailable'; end if;
  answer:=jsonb_strip_nulls(jsonb_build_object('id',result_id,'month',month_start));
  insert into booking.controller_commands values(actor_id,p_key,fingerprint,answer);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(actor_id,'controller.change',coalesce(result_id,account,p_key),gen_random_uuid(),'permitido',jsonb_strip_nulls(jsonb_build_object('categoria','controladoria','operacao',op,'mes',month_start)));
  return answer;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='controller_invalid_fields';
when unique_violation then raise exception using errcode='BK010',message='controller_duplicate';
end;
$$;

create function booking_api.admin_controller_query(p_data jsonb) returns jsonb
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
        where t.competency between start_date and end_date and (center is null or cl.center_id=center)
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
      where t.competency between start_date and end_date and (not coalesce((p_data->>'pending')::boolean,false) or cl.account_id is null or r.id is null)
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

revoke all on function booking.controller_month(date),booking.controller_lock_month(date),booking.controller_finance_guard(),
  booking.controller_report(date,date,text,uuid),booking.controller_bank_review(date)
  from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_context(),booking_api.admin_controller_write(uuid,jsonb),booking_api.admin_controller_query(jsonb)
  from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.admin_controller_write(uuid,jsonb),booking_api.admin_controller_query(jsonb)
  to authenticated;
