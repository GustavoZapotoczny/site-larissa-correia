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
  'bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals',
  'portal.identity','portal.requests','portal.publish','intelligence.read','intelligence.manage'
]);

-- V23 identity, Auth, scopes and grants remain untouched.
create table booking.intelligence_policy (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default true,
  hours int not null default 24 check(hours between 1 and 168),
  retention int not null default 7 check(retention between 1 and 30),
  request_bytes int not null default 14000 check(request_bytes between 1500 and 24000),
  user_bytes int not null default 100000 check(user_bytes between 1500 and 2000000),
  clinic_bytes int not null default 500000 check(clinic_bytes between 1500 and 10000000),
  user_calls int not null default 30 check(user_calls between 1 and 1000),
  clinic_calls int not null default 150 check(clinic_calls between 1 and 5000),
  user_parallel int not null default 1 check(user_parallel between 1 and 3),
  clinic_parallel int not null default 3 check(clinic_parallel between 1 and 10),
  timeout_ms int not null default 1800 check(timeout_ms between 250 and 4000),
  check(request_bytes<=user_bytes and user_bytes<=clinic_bytes),
  check(user_calls<=clinic_calls and user_parallel<=clinic_parallel)
);
insert into booking.intelligence_policy default values;
create table booking.intelligence_receipts (
  id uuid not null,
  actor uuid not null references auth.users,
  created_at timestamptz not null default clock_timestamp(),
  state text not null default 'pending' check(state in ('pending','complete','degraded')),
  context_bytes int not null check(context_bytes between 1 and 24000),
  primary key(actor,id)
);
create index intelligence_receipts_window on booking.intelligence_receipts(created_at,actor,state);
create index intelligence_receipts_actor on booking.intelligence_receipts(actor,created_at desc,id);
create table booking.intelligence_history (
  id uuid not null,
  actor uuid not null,
  scope_hash bytea not null,
  query jsonb not null,
  facts jsonb not null,
  primary key(actor,id),
  foreign key(actor,id) references booking.intelligence_receipts(actor,id)
);
create table booking.intelligence_policy_audit (
  id bigint generated always as identity primary key,
  actor uuid not null references auth.users,
  settings jsonb not null,
  changed_at timestamptz not null default clock_timestamp()
);
do $$
declare tab text;
begin
  foreach tab in array array['intelligence_policy','intelligence_receipts','intelligence_history','intelligence_policy_audit'] loop
    execute format('alter table booking.%I enable row level security',tab);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',tab);
  end loop;
end;
$$;

create function booking.intelligence_scope(p_manage boolean default false) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  s jsonb:=booking_api.admin_context();
begin
  if s->>'estado' is distinct from 'autorizado'
    or not exists(select 1 from booking.admin_users u where u.user_id=auth.uid()
      and 'intelligence.read'=any(u.permissions)
      and (not p_manage or (s->>'perfil'='administrador' and 'intelligence.manage'=any(u.permissions)))) then
    raise exception using errcode='42501',message='intelligence_denied';
  end if;
  return s;
end;
$$;

create function booking.intelligence_sources(p_scope jsonb) returns text[]
language sql stable set search_path='' as $$
  select coalesce(array_agg(s order by ord),'{}') from unnest(array['financial','operations','commercial','inventory','lab'])
    with ordinality x(s,ord) where booking.bi_allowed(p_scope,s);
$$;

create function booking.intelligence_keys(p_section text) returns text[]
language sql immutable set search_path='' as $$
  select case p_section
    when 'financial' then array['net','cost','expense','margin','result','cashNet','delinquency','overdue','receivable','payable','revenueGoal','resultGoal']
    when 'operations' then array['occupation','configured','usable','reserved','attendance','completed','noShow','wait']
    when 'commercial' then array['conversion','leads','converted','open','followups','lateFollowups','estimate','approved','ticket']
    when 'inventory' then array['critical','expiredLots','expiringLots','stockValue','materialCost']
    when 'lab' then array['delivered','onTime','labOverdue','rework','labCost'] else array[]::text[] end;
$$;

create function booking.intelligence_metrics(p_data jsonb,p_keys text[]) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_object_agg(e.key,case when e.value->>'state'='value'
    and e.value->>'value' ~ '^-?[0-9]{1,30}(\.[0-9]{1,6})?$'
    then jsonb_build_object('state','value','value',e.value->>'value')
    when e.value->>'state'='empty' then '{"state":"empty","value":null}'::jsonb
    else '{"state":"unavailable","value":null}'::jsonb end),'{}')
  from jsonb_each(p_data) e where e.key=any(p_keys);
$$;

create function booking.intelligence_snapshot(p_scope jsonb,p_query jsonb) returns jsonb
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
  facts jsonb:='[]';
  slim jsonb;
  available jsonb:='[]';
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

create function booking_api.intelligence_read(p_op text default 'options') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  s jsonb:=booking.intelligence_scope();
  policy booking.intelligence_policy;
  window_at timestamptz;
  allowed text[];
  can_manage boolean;
begin
  select * into policy from booking.intelligence_policy;
  allowed:=booking.intelligence_sources(s);
  window_at:=statement_timestamp()-make_interval(hours=>policy.hours);
  can_manage:=s->>'perfil'='administrador' and exists(select 1 from booking.admin_users u where u.user_id=auth.uid()
    and 'intelligence.manage'=any(u.permissions));
  if p_op='options' then
    return jsonb_build_object('sections',to_jsonb(allowed),'manage',can_manage,'enabled',policy.enabled,'retention',policy.retention,
      'timeout',policy.timeout_ms,'policy',case when can_manage then to_jsonb(policy)-'singleton' end,
      'usage',(select jsonb_build_object('calls',count(*),'bytes',coalesce(sum(r.context_bytes),0),
        'limitCalls',case when can_manage then policy.clinic_calls else policy.user_calls end,
        'limitBytes',case when can_manage then policy.clinic_bytes else policy.user_bytes end,'hours',policy.hours)
        from booking.intelligence_receipts r where r.created_at>=window_at and (can_manage or r.actor=auth.uid())));
  elsif p_op='history' then
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.created desc,v.id) from (
      select r.id,r.created_at created,h.query,h.facts,r.state
      from booking.intelligence_history h join booking.intelligence_receipts r on r.id=h.id and r.actor=h.actor
      where r.actor=auth.uid() and r.state in ('complete','degraded')
        and r.created_at>=statement_timestamp()-make_interval(days=>policy.retention)
        and h.scope_hash=sha256(convert_to(s::text,'UTF8'))
      order by r.created_at desc,r.id limit 20) v),'[]');
  else raise exception using errcode='BK005',message='intelligence_invalid_operation'; end if;
end;
$$;

create function booking_api.intelligence_start(p_id uuid,p_query jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s jsonb:=booking.intelligence_scope();
  actor_id uuid:=auth.uid();
  policy booking.intelligence_policy;
  prior booking.intelligence_receipts;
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
  select * into prior from booking.intelligence_receipts r where r.id=p_id and r.actor=actor_id;
  if found then raise exception using errcode='BK004',message='intelligence_duplicate'; end if;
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

create function booking_api.intelligence_finish(p_id uuid,p_state text) returns boolean
language plpgsql security definer set search_path='' as $$
declare s jsonb:=booking.intelligence_scope();
begin
  if p_state is null or p_state not in ('complete','degraded') then raise exception using errcode='BK005',message='intelligence_invalid_operation'; end if;
  update booking.intelligence_receipts r set state=p_state from booking.intelligence_history h,booking.intelligence_policy policy
  where r.id=p_id and r.actor=auth.uid() and r.state='pending' and h.id=r.id and h.actor=r.actor and policy.enabled
    and h.scope_hash=sha256(convert_to(s::text,'UTF8')) and r.created_at>statement_timestamp()-interval '30 seconds';
  return found;
end;
$$;

create function booking_api.intelligence_delete(p_id uuid default null) returns int
language plpgsql security definer set search_path='' as $$
declare removed int;
begin
  perform booking.intelligence_scope();
  delete from booking.intelligence_history h using booking.intelligence_receipts r
    where h.id=r.id and h.actor=r.actor and r.actor=auth.uid() and (p_id is null or p_id=r.id);
  get diagnostics removed=row_count;
  return removed;
end;
$$;

create function booking_api.intelligence_manage(p_data jsonb) returns boolean
language plpgsql security definer set search_path='' as $$
declare policy booking.intelligence_policy;
begin
  perform booking.intelligence_scope(true);
  if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>1500 then
    raise exception using errcode='BK005',message='intelligence_invalid_policy'; end if;
  perform pg_advisory_xact_lock(2400,0);
  update booking.intelligence_policy set
    enabled=(p_data->>'enabled')::boolean,hours=(p_data->>'hours')::int,retention=(p_data->>'retention')::int,
    request_bytes=(p_data->>'request_bytes')::int,user_bytes=(p_data->>'user_bytes')::int,clinic_bytes=(p_data->>'clinic_bytes')::int,
    user_calls=(p_data->>'user_calls')::int,clinic_calls=(p_data->>'clinic_calls')::int,
    user_parallel=(p_data->>'user_parallel')::int,clinic_parallel=(p_data->>'clinic_parallel')::int,timeout_ms=(p_data->>'timeout_ms')::int
    where singleton
    returning * into policy;
  insert into booking.intelligence_policy_audit(actor,settings) values(auth.uid(),to_jsonb(policy)-'singleton');
  delete from booking.intelligence_history h using booking.intelligence_receipts r where h.id=r.id and h.actor=r.actor
    and r.created_at<statement_timestamp()-make_interval(days=>policy.retention);
  return true;
exception when data_exception or check_violation or not_null_violation then
  raise exception using errcode='BK005',message='intelligence_invalid_policy';
end;
$$;

revoke all on function booking.intelligence_scope(boolean),booking.intelligence_sources(jsonb),booking.intelligence_keys(text),
  booking.intelligence_metrics(jsonb,text[]),booking.intelligence_snapshot(jsonb,jsonb) from public,anon,authenticated,service_role;
revoke all on function booking_api.intelligence_read(text),booking_api.intelligence_start(uuid,jsonb),booking_api.intelligence_finish(uuid,text),
  booking_api.intelligence_delete(uuid),booking_api.intelligence_manage(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.intelligence_read(text),booking_api.intelligence_start(uuid,jsonb),
  booking_api.intelligence_finish(uuid,text),booking_api.intelligence_delete(uuid),booking_api.intelligence_manage(jsonb) to authenticated;
notify pgrst,'reload schema';
