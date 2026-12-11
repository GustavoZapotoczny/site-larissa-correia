-- V25.5: aggregate installment movements once for the cash summary.
-- The lateral finance_balances view remains unchanged for targeted lookups.
-- Keep the finance RPC within the disposable container's shared-memory budget.
-- The setting is local to this function and does not change caller or database defaults.
create or replace function booking_api.admin_finance_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' set max_parallel_workers_per_gather=0 as $$
declare
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  kind_filter text:=p_data->>'kind';
  target uuid:=(p_data->>'id')::uuid;
  search text:=lower(btrim(coalesce(p_data->>'search','')));
  state_filter text:=nullif(p_data->>'status','');
  start_date date:=(p_data->>'from')::date;
  end_date date:=(p_data->>'to')::date;
  account_filter uuid:=(p_data->>'account')::uuid;
  page_no integer:=coalesce((p_data->>'page')::integer,0);
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  title booking.finance_titles;
begin
  if op='recover' then
    perform booking.treatment_require(scope,case when scope->'permissoes' ? 'finance.read'
      then 'finance.read' else 'finance.receive' end);
    perform pg_advisory_xact_lock(1701,hashtext(auth.uid()::text));
    return (select jsonb_build_object('id',result) from booking.finance_commands
      where actor_id=auth.uid() and key=target);
  end if;
  if (op='titles' and kind_filter='receivable') or op='detail' or op='options' then
    perform booking.treatment_require(scope,case when scope->'permissoes' ? 'finance.read'
      then 'finance.read' else 'finance.receivables' end);
  else
    perform booking.treatment_require(scope,'finance.read');
  end if;
  if length(search)>120 or page_no not between 0 and 100000 or start_date>end_date
    or (start_date is not null and not isfinite(start_date)) or (end_date is not null and not isfinite(end_date)) then
    raise exception using errcode='BK005',message='invalid_finance_query';
  end if;

  case op
  when 'options' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,'code',code) order by kind,name),'[]')
      from booking.finance_catalog where kind in ('account','method') or scope->'permissoes' ? 'finance.read');
  when 'budgets' then
    perform booking.treatment_require(scope,'finance.create');
    return (select coalesce(jsonb_agg(to_jsonb(eligible)),'[]') from (
      select b.id,b.version,p.full_name as patient,(v.acceptance->>'total')::bigint as total,
        (v.acceptance->>'entry')::bigint as entry,v.acceptance->'installments' as installments
      from booking.treatment_budgets b join booking.treatment_plans t on t.id=b.plan_id
      join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
      join booking.treatment_budget_versions v on v.budget_id=b.id and v.version=b.version
      where b.status in ('approved','partial') and b.superseded_by is null and (v.acceptance->>'total')::bigint>0
        and not exists(select 1 from booking.finance_titles where budget_id=b.id)
        and (strpos(lower(p.full_name),search)>0 or (search<>'' and strpos(b.id::text,search)>0))
      order by v.created_at desc,b.id offset page_no*25 limit 25
    ) eligible);
  when 'titles' then
    if kind_filter is null or kind_filter not in ('payable','receivable')
      or (state_filter is not null and state_filter not in ('open','partial','paid','overdue','cancelled')) then
      raise exception using errcode='BK005',message='invalid_finance_filter';
    end if;
    return (select coalesce(jsonb_agg(to_jsonb(rows) order by due_on,id),'[]') from (
      select b.id,b.title_id,b.number,b.due_on,b.amount,b.received,b.balance,b.status,t.description,t.budget_id,
        case when p.anonymized_at is null then p.full_name end as patient,s.name as supplier,c.name as category,
        t.competency
      from booking.finance_balances b join booking.finance_titles t on t.id=b.title_id
      left join booking.patients p on p.id=t.patient_id
      left join booking.finance_catalog s on s.id=t.supplier_id left join booking.finance_catalog c on c.id=t.category_id
      where t.kind=kind_filter and (state_filter is null or b.status=state_filter)
        and (start_date is null or b.due_on>=start_date) and (end_date is null or b.due_on<=end_date)
        and (strpos(lower(t.description),search)>0 or strpos(lower(s.name),search)>0
          or (p.anonymized_at is null and (strpos(lower(p.full_name),search)>0 or strpos(lower(t.responsible),search)>0))
          or (search<>'' and strpos(t.budget_id::text,search)>0))
      order by b.due_on,b.id offset page_no*25 limit 25
    ) rows);
  when 'detail' then
    select t.* into title from booking.finance_installments i join booking.finance_titles t on t.id=i.title_id where i.id=target;
    if title.id is null then raise exception using errcode='BK009',message='finance_installment_unavailable'; end if;
    if title.kind='payable' then perform booking.treatment_require(scope,'finance.read'); end if;
    return jsonb_build_object('title',jsonb_build_object('kind',title.kind,'description',title.description,'budget_id',title.budget_id,
      'budget_version',title.budget_version,'original',title.original,'discount',title.discount,'surcharge',title.surcharge,
      'total',title.total,'entry',title.entry,'competency',title.competency,'responsible',
        case when booking.treatment_active_patient(title.patient_id) then title.responsible end),
      'installments',(select jsonb_agg(to_jsonb(b) order by number) from booking.finance_balances b where b.title_id=title.id),
      'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'installment_id',e.installment_id,'kind',e.kind,
        'amount',e.amount,'fee',case when scope->'permissoes' ? 'finance.read' then e.fee else 0 end,
        'expected_on',case when scope->'permissoes' ? 'finance.read' then e.expected_on end,'effective_on',e.effective_on,
        'reason',case when scope->'permissoes' ? 'finance.read' then e.reason end,
        'actor',case when scope->'permissoes' ? 'finance.read' then e.actor_id end,'related_id',e.related_id,
        'method',m.name,'account',a.name,'created_at',e.created_at) order by e.created_at desc,e.id)
        from booking.finance_events e join booking.finance_installments i on i.id=e.installment_id
        left join booking.finance_catalog m on m.id=e.method_id left join booking.finance_catalog a on a.id=e.account_id
        where i.title_id=title.id and (scope->'permissoes' ? 'finance.read' or e.kind not in ('settle'))),'[]'));
  when 'cards' then
    if state_filter is not null and state_filter not in ('open','paid','cancelled') then
      raise exception using errcode='BK005',message='invalid_card_filter';
    end if;
    return (select coalesce(jsonb_agg(to_jsonb(rows) order by expected_on,id),'[]') from (
      select e.id,e.amount,e.fee,e.amount-e.fee as net,e.card_parts,e.expected_on,e.effective_on,
        s.effective_on as settled_on,p.full_name as patient,a.name as account,m.name as method,
        case when r.id is not null then 'cancelled' when s.id is not null then 'paid' else 'open' end as status
      from booking.finance_events e join booking.finance_installments i on i.id=e.installment_id
      join booking.finance_titles t on t.id=i.title_id
      left join booking.patients p on p.id=t.patient_id and p.anonymized_at is null
      join booking.finance_catalog a on a.id=e.account_id join booking.finance_catalog m on m.id=e.method_id
      left join booking.finance_events s on s.kind='settle' and s.related_id=e.id
      left join booking.finance_events r on r.kind='reverse' and r.related_id=e.id
      where e.kind='post' and e.expected_on is not null
        and (start_date is null or e.expected_on>=start_date) and (end_date is null or e.expected_on<=end_date)
        and (account_filter is null or e.account_id=account_filter)
        and (state_filter is null or state_filter=case when r.id is not null then 'cancelled' when s.id is not null then 'paid' else 'open' end)
        and (search='' or strpos(lower(p.full_name),search)>0 or strpos(e.id::text,search)>0)
      order by e.expected_on,e.id offset page_no*25 limit 25
    ) rows);
  when 'cash' then
    start_date:=coalesce(start_date,date_trunc('month',today::timestamp)::date);
    end_date:=coalesce(end_date,(date_trunc('month',today::timestamp)+interval '1 month - 1 day')::date);
    if end_date<start_date then raise exception using errcode='BK005',message='invalid_finance_period'; end if;
    return (
      with cash as (
        select * from booking.finance_cash where amount is not null and (account_filter is null or account_id=account_filter)
      ), cash_totals as (
        select coalesce(sum(amount) filter(where effective_on<start_date),0) as prior_balance,
          coalesce(sum(amount) filter(where effective_on between start_date and end_date and kind='opening'),0) as opening,
          coalesce(sum(amount) filter(where effective_on between start_date and end_date and category='receivable'),0) as receipts,
          coalesce(-sum(amount) filter(where effective_on between start_date and end_date and category='payable'),0) as payments,
          coalesce(sum(amount) filter(where effective_on between start_date and end_date and category='transfer'),0) as transfers,
          coalesce(sum(amount) filter(where effective_on<=end_date),0) as balance
        from cash
      ), installment_movements as (
        select installment_id,
          sum(case kind when 'post' then amount when 'reverse' then -amount else 0 end) as received,
          sum(amount) filter(where kind='adjust') as adjustment,
          bool_or(kind='cancel') as cancelled
        from booking.finance_events
        where account_filter is null and installment_id is not null
        group by installment_id
      ), open_commitments as (
        select t.kind,i.due_on,i.amount+coalesce(e.adjustment,0)::bigint-coalesce(e.received,0)::bigint as balance
        from booking.finance_installments i
        join booking.finance_titles t on t.id=i.title_id
        left join installment_movements e on e.installment_id=i.id
        where account_filter is null and i.due_on<=greatest(end_date,today-1)
          and not coalesce(e.cancelled,false)
      ), commitments as (
        select coalesce(sum(balance) filter(where kind='receivable' and due_on between start_date and end_date),0) as expected_receipts,
          coalesce(sum(balance) filter(where kind='payable' and due_on between start_date and end_date),0) as expected_payments,
          coalesce(sum(balance) filter(where kind='receivable' and due_on<today and balance<>0),0) as overdue_receipts,
          count(*) filter(where kind='receivable' and due_on<today and balance<>0) as overdue_receivable_count,
          coalesce(sum(balance) filter(where kind='payable' and due_on<today and balance<>0),0) as overdue_payments,
          count(*) filter(where kind='payable' and due_on<today and balance<>0) as overdue_payable_count
        from open_commitments
      ), pending_cards as (
        select coalesce(sum(e.amount-e.fee),0) as pending
        from booking.finance_events e where e.kind='post' and e.expected_on between start_date and end_date
          and (account_filter is null or e.account_id=account_filter)
          and not exists(select 1 from booking.finance_events x where x.related_id=e.id and x.kind in ('settle','reverse'))
      ), methods as (
        select c.name,sum(case when e.kind='reverse' then -e.amount else e.amount end) as amount
        from booking.finance_events e join booking.finance_catalog c on c.id=e.method_id
        join booking.finance_installments i on i.id=e.installment_id join booking.finance_titles t on t.id=i.title_id
        where t.kind='receivable' and e.kind in ('post','reverse') and e.effective_on between start_date and end_date
          and (account_filter is null or account_filter=e.account_id)
        group by c.id,c.name
      ), activity as (
        select x.id,x.kind,x.category,x.effective_on,x.amount,c.name as account
        from cash x join booking.finance_catalog c on c.id=x.account_id
        where x.effective_on between start_date and end_date order by x.effective_on desc,x.id,x.account_id
        offset page_no*25 limit 25
      )
      select to_jsonb(cash_totals)||to_jsonb(commitments)||jsonb_build_object('pending_cards',pending,
        'methods',coalesce((select jsonb_agg(to_jsonb(methods) order by name) from methods),'[]'),
        'activity',coalesce((select jsonb_agg(to_jsonb(activity) order by effective_on desc,id,account) from activity),'[]'))
      from cash_totals cross join commitments cross join pending_cards
    );
  else raise exception using errcode='BK005',message='invalid_finance_query';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='invalid_finance_query';
end;
$$;
