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
  'finance.adjust','finance.reverse','finance.cancel','finance.manage'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change'
));

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v16;
revoke all on function booking.admin_context_v16() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb := booking.admin_context_v16();
  allowed text[];
begin
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed := case scope->>'perfil'
    when 'administrador' then array['finance.read','finance.receivables','finance.create','finance.receive',
      'finance.pay','finance.adjust','finance.reverse','finance.cancel','finance.manage']
    when 'financeiro' then array['finance.read','finance.receivables','finance.create','finance.receive',
      'finance.pay','finance.adjust','finance.reverse','finance.cancel','finance.manage']
    when 'recepcao' then array['finance.receivables','finance.receive']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create table booking.finance_catalog (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('account','supplier','category','method')),
  name text not null check (length(btrim(name)) between 2 and 120),
  code text unique,
  unique(kind,name)
);
insert into booking.finance_catalog(kind,name,code) values
  ('account','Caixa fictício','cash'),('account','Banco fictício','bank'),
  ('method','Dinheiro','cash-payment'),('method','Pix','pix'),
  ('method','Cartão de débito','debit-card'),('method','Cartão de crédito','credit-card'),
  ('method','Transferência','transfer'),('method','Boleto','boleto');

create table booking.finance_titles (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('receivable','payable')),
  description text not null check (length(btrim(description)) between 2 and 180),
  patient_id uuid references booking.patients,
  responsible text check (length(responsible) between 2 and 120),
  supplier_id uuid references booking.finance_catalog,
  category_id uuid references booking.finance_catalog,
  budget_id uuid unique,
  budget_version integer,
  approved_items uuid[] not null default '{}',
  original bigint not null check (original between 1 and 1000000000000),
  discount bigint not null check (discount between 0 and original),
  surcharge bigint not null check (surcharge between 0 and 1000000000000),
  total bigint generated always as (original-discount+surcharge) stored,
  entry bigint not null check (entry>=0 and entry<=original-discount+surcharge),
  competency date not null check (isfinite(competency)),
  author_id uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (budget_id,budget_version) references booking.treatment_budget_versions,
  check (original-discount+surcharge>0),
  check ((kind='receivable' and patient_id is not null and supplier_id is null and category_id is null
    and budget_id is not null and budget_version is not null and cardinality(approved_items)>0)
    or (kind='payable' and patient_id is null and responsible is null and budget_id is null
      and budget_version is null and supplier_id is not null and category_id is not null))
);
create index finance_titles_patient on booking.finance_titles(patient_id);

create table booking.finance_installments (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references booking.finance_titles,
  number integer not null check (number between 0 and 48),
  due_on date not null check (isfinite(due_on)),
  amount bigint not null check (amount>0),
  unique(title_id,number)
);
create index finance_installments_due on booking.finance_installments(due_on,id);

create table booking.finance_events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('post','reverse','settle','transfer','opening','cancel','adjust')),
  installment_id uuid references booking.finance_installments,
  related_id uuid references booking.finance_events,
  account_id uuid references booking.finance_catalog,
  destination_id uuid references booking.finance_catalog,
  method_id uuid references booking.finance_catalog,
  amount bigint not null check (amount between -2000000000000 and 2000000000000),
  fee bigint not null default 0 check (fee>=0 and fee<=abs(amount)),
  card_parts integer check (card_parts between 1 and 48),
  expected_on date check (isfinite(expected_on)),
  effective_on date not null check (isfinite(effective_on)),
  reason text check (length(reason) between 2 and 500),
  actor_id uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  check (destination_id is null or (kind='transfer' and account_id<>destination_id)),
  check (kind not in ('post','settle','reverse','cancel') or installment_id is not null)
);
-- A card post may have both a settlement and a compensating reversal.
create unique index finance_events_related on booking.finance_events(kind,related_id) where related_id is not null;
create unique index finance_events_cancel on booking.finance_events(installment_id) where kind='cancel';
create unique index finance_events_opening on booking.finance_events(account_id) where kind='opening';
create index finance_events_installment on booking.finance_events(installment_id,created_at);
create index finance_events_date on booking.finance_events(effective_on);

-- Finance receipts use the same actor/key/fingerprint protocol as clinical commands, with permanent recovery.
create table booking.finance_commands (
  actor_id uuid not null references auth.users,
  key uuid not null,
  digest bytea not null,
  result uuid not null,
  primary key(actor_id,key)
);

do $$
declare name text;
begin
  foreach name in array array['finance_catalog','finance_titles','finance_installments','finance_events','finance_commands'] loop
    execute format('alter table booking.%I enable row level security',name);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',name);
    execute format('create trigger %I before update or delete on booking.%I for each row execute function booking.clinical_immutable()',
      name||'_immutable',name);
  end loop;
end;
$$;

create function booking.finance_catalog_id(p_id uuid,p_kind text) returns uuid
language plpgsql stable set search_path='' as $$
begin
  if not exists(select 1 from booking.finance_catalog where id=p_id and kind=p_kind) then
    raise exception using errcode='BK005',message='invalid_finance_catalog';
  end if;
  return p_id;
end;
$$;

create view booking.finance_balances with (security_invoker=true) as
select i.id,i.title_id,i.number,i.due_on,i.amount,
  case when e.cancelled then 0 else i.amount+coalesce(e.adjustment,0)::bigint-coalesce(e.received,0)::bigint end as balance,
  coalesce(e.adjustment,0)::bigint as adjustment,
  coalesce(e.received,0)::bigint as received,
  case when e.cancelled then 'cancelled'
    when i.amount+coalesce(e.adjustment,0)=coalesce(e.received,0) then 'paid'
    when i.due_on<(statement_timestamp() at time zone 'America/Sao_Paulo')::date then 'overdue'
    when e.received>0 then 'partial' else 'open' end as status
from booking.finance_installments i
left join lateral (
  select sum(case kind when 'post' then amount when 'reverse' then -amount else 0 end) received,
    sum(amount) filter(where kind='adjust') adjustment,bool_or(kind='cancel') cancelled
  from booking.finance_events where installment_id=i.id
) e on true;

revoke all on booking.finance_balances from public,anon,authenticated,service_role;

create function booking.finance_split(p_title uuid,p_due date,p_entry_due date,p_parts jsonb,p_entry bigint,p_total bigint)
returns void language plpgsql set search_path='' as $$
begin
  if p_due is null or not isfinite(p_due) or jsonb_typeof(p_parts) is distinct from 'array'
    or jsonb_array_length(p_parts)>48 or
    coalesce((select sum(value::bigint) from jsonb_array_elements_text(p_parts)),0)+p_entry<>p_total
    or (p_entry>0 and (p_entry_due is null or not isfinite(p_entry_due) or p_entry_due>p_due)) then
    raise exception using errcode='BK005',message='invalid_finance_installments';
  end if;
  if p_entry>0 then
    insert into booking.finance_installments(title_id,number,due_on,amount) values(p_title,0,p_entry_due,p_entry);
  end if;
  insert into booking.finance_installments(title_id,number,due_on,amount)
    select p_title,position,(p_due+make_interval(months=>(position-1)::integer))::date,value::bigint
    from jsonb_array_elements_text(p_parts) with ordinality part(value,position);
end;
$$;

create function booking_api.admin_finance_write(p_key uuid,p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  scope jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  target uuid:=(p_data->>'id')::uuid;
  reason text:=nullif(btrim(p_data->>'reason'),'');
  today date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  event_on date:=coalesce((p_data->>'date')::date,today);
  due date:=(p_data->>'due')::date;
  original bigint:=(p_data->>'amount')::bigint;
  discount bigint:=coalesce((p_data->>'discount')::bigint,0);
  surcharge bigint:=coalesce((p_data->>'surcharge')::bigint,0);
  entry bigint:=coalesce((p_data->>'entry')::bigint,0);
  parts integer:=(p_data->>'parts')::integer;
  total bigint;
  account uuid;
  method uuid;
  method_code text;
  fee bigint:=coalesce((p_data->>'fee')::bigint,0);
  external_event booking.finance_events;
  title booking.finance_titles;
  balance booking.finance_balances;
  budget booking.treatment_budgets;
  accepted jsonb;
  patient uuid;
  item_ids uuid[];
  snapshot booking.finance_commands;
  fingerprint bytea;
  required_grant text;
  result uuid;
begin
  required_grant:=case op
    when 'convert' then 'finance.create' when 'payable' then 'finance.create'
    when 'receive' then 'finance.receive' when 'pay' then 'finance.pay'
    when 'settle' then 'finance.pay' when 'reverse' then 'finance.reverse'
    when 'cancel' then 'finance.cancel' when 'adjust' then 'finance.adjust'
    when 'catalog' then 'finance.manage' when 'opening' then 'finance.manage'
    when 'transfer' then 'finance.manage' end;
  if p_key is null or required_grant is null or octet_length(p_data::text)>8000 then
    raise exception using errcode='BK005',message='invalid_finance_command';
  end if;
  perform booking.treatment_require(scope,required_grant);
  perform 1 from booking.admin_users where user_id=actor for share;
  perform pg_advisory_xact_lock(1701,hashtext(actor::text));
  scope:=booking_api.admin_context();
  perform booking.treatment_require(scope,required_grant);
  if required_grant='finance.receive' then
    perform booking.treatment_require(scope,'finance.receivables');
  else
    perform booking.treatment_require(scope,'finance.read');
  end if;
  fingerprint:=sha256(convert_to(p_data::text,'UTF8'));
  select * into snapshot from booking.finance_commands where actor_id=actor and key=p_key;
  if found then
    if snapshot.digest<>fingerprint then raise exception using errcode='BK004',message='finance_key_conflict'; end if;
    return snapshot.result;
  end if;
  if length(reason)>500 or not isfinite(event_on) or event_on>today then
    raise exception using errcode='BK005',message='invalid_finance_event';
  end if;

  if op='convert' then
    perform 1 from booking.treatment_plans where id=(select plan_id from booking.treatment_budgets where id=target) for update;
    select * into budget from booking.treatment_budgets where id=target for update;
    if not found then raise exception using errcode='BK009',message='finance_budget_unavailable'; end if;
    if exists(select 1 from booking.finance_titles where budget_id=target) then
      raise exception using errcode='BK010',message='finance_budget_already_converted';
    end if;
    if budget.version is distinct from (p_data->>'version')::integer or budget.superseded_by is not null
      or budget.status not in ('approved','partial') then
      raise exception using errcode='BK010',message='finance_budget_changed';
    end if;
    select p.id into patient from booking.treatment_plans t join booking.patients p on p.id=t.patient_id
      where t.id=budget.plan_id and p.anonymized_at is null for share of p;
    if not found then raise exception using errcode='BK009',message='finance_patient_unavailable'; end if;
    select acceptance into accepted from booking.treatment_budget_versions where budget_id=target and version=budget.version;
    select array_agg((line->>'item')::uuid),sum((line->>'unit')::bigint*(line->>'quantity')::integer)
      into item_ids,original from jsonb_array_elements(accepted->'items') line;
    total:=(accepted->>'total')::bigint;
    entry:=(accepted->>'entry')::bigint;
    if coalesce(total,0)<=0 or item_ids is null then
      raise exception using errcode='BK008',message='finance_zero_budget';
    end if;
    if exists(select 1 from booking.finance_titles f join booking.finance_installments i on i.title_id=f.id
      join booking.finance_balances b on b.id=i.id where f.patient_id=patient
      and f.approved_items && item_ids and (b.status<>'cancelled' or b.received<>0)) then
      raise exception using errcode='BK010',message='finance_accepted_items_already_charged';
    end if;
    insert into booking.finance_titles(kind,description,patient_id,responsible,budget_id,budget_version,approved_items,
      original,discount,surcharge,entry,competency,author_id)
    values('receivable','Orçamento aprovado',patient,nullif(btrim(p_data->>'responsible'),''),target,budget.version,item_ids,
      original,original-total,0,entry,coalesce((p_data->>'competency')::date,today),actor)
    returning id into result;
    perform booking.finance_split(result,due,(p_data->>'entryDue')::date,accepted->'installments',entry,total);
  elsif op='payable' then
    total:=original-discount+surcharge;
    if original is null or total<=0 or parts is null or parts not between 1 and least(total,48) then
      raise exception using errcode='BK005',message='invalid_payable';
    end if;
    if discount<>0 or surcharge<>0 then perform booking.treatment_require(scope,'finance.adjust'); end if;
    insert into booking.finance_titles(kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
    values('payable',btrim(p_data->>'description'),booking.finance_catalog_id((p_data->>'supplier')::uuid,'supplier'),
      booking.finance_catalog_id((p_data->>'category')::uuid,'category'),original,discount,surcharge,0,
      (p_data->>'competency')::date,actor) returning id into result;
    perform booking.finance_split(result,due,null,booking.treatment_installments(total,0,parts),0,total);
  elsif op='catalog' then
    insert into booking.finance_catalog(kind,name) values(p_data->>'kind',btrim(p_data->>'name')) returning id into result;
  elsif op in ('opening','transfer') then
    account:=booking.finance_catalog_id((p_data->>'account')::uuid,'account');
    if length(coalesce(reason,''))<2 or original is null or (op='transfer' and original<=0) then
      raise exception using errcode='BK005',message='invalid_finance_cash_event';
    end if;
    insert into booking.finance_events(kind,account_id,destination_id,amount,effective_on,reason,actor_id)
    values(op,account,case when op='transfer' then booking.finance_catalog_id((p_data->>'destination')::uuid,'account') end,
      original,event_on,reason,actor) returning id into result;
  else
    if op in ('settle','reverse') then
      select * into external_event from booking.finance_events where id=target and kind='post';
      if not found then raise exception using errcode='BK009',message='finance_movement_unavailable'; end if;
      target:=external_event.installment_id;
    end if;
    -- Serialize all balance changes, card settlements, reversals and cancellation on the original installment.
    perform 1 from booking.finance_installments where id=target for update;
    if not found then raise exception using errcode='BK009',message='finance_installment_unavailable'; end if;
    select * into balance from booking.finance_balances where id=target;
    select * into title from booking.finance_titles where id=balance.title_id;
    if balance.status='cancelled' or (op='receive' and title.kind<>'receivable') or (op='pay' and title.kind<>'payable')
      or (op in ('receive','pay') and title.patient_id is not null and not booking.treatment_active_patient(title.patient_id)) then
      raise exception using errcode='BK008',message='finance_installment_unavailable';
    end if;

    if op in ('receive','pay') then
      account:=booking.finance_catalog_id((p_data->>'account')::uuid,'account');
      method:=booking.finance_catalog_id((p_data->>'method')::uuid,'method');
      select code into method_code from booking.finance_catalog where id=method;
      if original is null or original<=0 or original>balance.balance then
        raise exception using errcode='BK010',message='finance_insufficient_balance';
      end if;
      if title.kind='receivable' and method_code in ('debit-card','credit-card') then
        if due is null or not isfinite(due) or due<event_on or parts is null or parts not between 1 and 48
          or (method_code='debit-card' and parts<>1) or fee<0 or fee>original then
          raise exception using errcode='BK005',message='invalid_finance_card';
        end if;
      else
        if fee<>0 or parts is not null or due is not null then
          raise exception using errcode='BK005',message='finance_card_fields_not_applicable';
        end if;
      end if;
      insert into booking.finance_events(kind,installment_id,account_id,method_id,amount,fee,card_parts,expected_on,effective_on,actor_id)
      values('post',target,account,method,original,fee,parts,due,event_on,actor) returning id into result;
    elsif op='settle' then
      if external_event.expected_on is null or event_on<external_event.effective_on
        or exists(select 1 from booking.finance_events where related_id=external_event.id and kind in ('settle','reverse')) then
        raise exception using errcode='BK008',message='finance_card_unavailable';
      end if;
      insert into booking.finance_events(kind,installment_id,related_id,account_id,amount,effective_on,actor_id)
      values('settle',target,external_event.id,external_event.account_id,external_event.amount-external_event.fee,event_on,actor)
      returning id into result;
    elsif op='reverse' then
      if length(coalesce(reason,''))<2 or event_on<external_event.effective_on
        or exists(select 1 from booking.finance_events where related_id=external_event.id
          and (kind='reverse' or (kind='settle' and effective_on>event_on))) then
        raise exception using errcode='BK008',message='finance_reversal_unavailable';
      end if;
      insert into booking.finance_events(kind,installment_id,related_id,account_id,method_id,amount,effective_on,reason,actor_id)
      values('reverse',target,external_event.id,external_event.account_id,external_event.method_id,
        external_event.amount,event_on,reason,actor) returning id into result;
    elsif op='adjust' then
      if length(coalesce(reason,''))<2 or original is null or original=0
        or balance.balance+original<0 or balance.amount+balance.adjustment+original>2000000000000 then
        raise exception using errcode='BK005',message='invalid_finance_adjustment';
      end if;
      insert into booking.finance_events(kind,installment_id,amount,effective_on,reason,actor_id)
      values('adjust',target,original,event_on,reason,actor) returning id into result;
    elsif op='cancel' then
      if length(coalesce(reason,''))<2 or balance.received<>0 then
        raise exception using errcode='BK008',message='reverse_finance_movements_first';
      end if;
      insert into booking.finance_events(kind,installment_id,amount,effective_on,reason,actor_id)
      values('cancel',target,0,event_on,reason,actor) returning id into result;
    end if;
  end if;
  insert into booking.finance_commands values(actor,p_key,fingerprint,result);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(actor,'finance.change',result,gen_random_uuid(),'permitido',
    jsonb_build_object('categoria','financeiro','operacao',op));
  return result;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='invalid_finance_fields';
when unique_violation then
  raise exception using errcode='BK010',message='finance_duplicate';
end;
$$;

-- Card collections affect the patient's balance on posting. Only the net settlement affects the account.
create view booking.finance_cash with (security_invoker=true) as
select e.id,e.account_id,e.effective_on,e.kind,
  case
    when e.kind='settle' then e.amount
    when e.kind='post' and t.kind='receivable' and e.expected_on is null then e.amount
    when e.kind='post' and t.kind='payable' then -e.amount
    when e.kind='reverse' and t.kind='payable' then e.amount
    when e.kind='reverse' and prior.expected_on is null then -e.amount
    when e.kind='reverse' then -(select amount from booking.finance_events where kind='settle' and related_id=prior.id)
    when e.kind='opening' then e.amount
    when e.kind='transfer' then -e.amount
  end as amount,
  case when e.kind in ('opening','transfer') then e.kind else t.kind end as category
from booking.finance_events e left join booking.finance_events prior on prior.id=e.related_id
left join booking.finance_installments i on i.id=e.installment_id
left join booking.finance_titles t on t.id=i.title_id
where e.kind in ('settle','post','reverse','opening','transfer')
union all
select id,destination_id,effective_on,kind,amount,kind from booking.finance_events where kind='transfer';

revoke all on booking.finance_cash from public,anon,authenticated,service_role;

create function booking_api.admin_finance_query(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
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
      ), commitments as (
        select coalesce(sum(b.balance) filter(where t.kind='receivable' and b.due_on between start_date and end_date),0) as expected_receipts,
          coalesce(sum(b.balance) filter(where t.kind='payable' and b.due_on between start_date and end_date),0) as expected_payments,
          coalesce(sum(b.balance) filter(where t.kind='receivable' and b.status='overdue'),0) as overdue_receipts,
          count(*) filter(where t.kind='receivable' and b.status='overdue') as overdue_receivable_count,
          coalesce(sum(b.balance) filter(where t.kind='payable' and b.status='overdue'),0) as overdue_payments,
          count(*) filter(where t.kind='payable' and b.status='overdue') as overdue_payable_count
        from booking.finance_balances b join booking.finance_titles t on t.id=b.title_id
        where b.status<>'cancelled' and account_filter is null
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

revoke all on function booking_api.admin_context(),booking_api.admin_finance_query(jsonb),
  booking_api.admin_finance_write(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.admin_finance_query(jsonb),
  booking_api.admin_finance_write(uuid,jsonb) to authenticated;
