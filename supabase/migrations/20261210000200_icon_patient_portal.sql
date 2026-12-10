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
  'portal.identity','portal.requests','portal.publish'
]);

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in (
  'admin.access','agenda.status','agenda.reschedule','agenda.blocks','agenda.create','agenda.unblock','patients.anonymize',
  'reception.journey','waiting.change','patient.registration','clinical.change','clinical.read','clinical.document','treatment.change','treatment.read','finance.change','controller.change','inventory.change','lab.change','crm.change','bi.goal','portal.staff'
));


create table booking.portal_members (
  user_id uuid primary key references auth.users,
  patient_id uuid unique not null references booking.patients,
  state text not null check(state in ('pending','active','blocked')),
  session_floor timestamptz not null,
  verified_by uuid not null references booking.admin_users(user_id),
  verified_at timestamptz not null
);
create table booking.portal_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references booking.portal_members,
  digest bytea not null unique,
  expires_at timestamptz not null,
  issued_at timestamptz not null default clock_timestamp(),
  issued_by uuid not null references booking.admin_users(user_id),
  claimed_at timestamptz,
  revoked_at timestamptz,
  failures integer not null default 0 check(failures between 0 and 8)
);
create unique index portal_invite_open on booking.portal_invites(user_id) where claimed_at is null and revoked_at is null;
create table booking.portal_revoked_sessions (
  id uuid primary key,
  user_id uuid not null references booking.portal_members,
  revoked_at timestamptz not null default clock_timestamp()
);
create table booking.portal_rate (
  digest text not null,
  bucket timestamptz not null,
  attempts integer not null,
  primary key(digest,bucket)
);
create table booking.portal_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients,
  author uuid not null references booking.portal_members,
  kind text not null check(kind in ('schedule','move','cancel','attendance','message','profile','access','correction','privacy')),
  state text not null default 'pending' check(state in ('pending','accepted','declined')),
  appointment_root uuid references booking.appointments,
  appointment_version timestamptz,
  service_id uuid references booking.services,
  professional_id uuid references booking.professionals,
  desired_day date,
  desired_start time,
  message text check(length(message) between 3 and 1000),
  response text check(length(response) between 3 and 500),
  decided_by uuid references booking.admin_users(user_id),
  decided_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check ((kind in ('move','cancel','attendance'))=(appointment_root is not null)),
  check ((appointment_root is null)=(appointment_version is null)),
  check ((kind in ('schedule','move'))=(service_id is not null and professional_id is not null and desired_day is not null and desired_start is not null)),
  check ((state='pending')=(decided_at is null and decided_by is null and response is null))
);
create index portal_requests_patient on booking.portal_requests(patient_id,created_at desc,id);
create index portal_requests_inbox on booking.portal_requests(state,created_at desc,id);
create unique index portal_request_appointment on booking.portal_requests(patient_id,kind,appointment_root,appointment_version)
  where appointment_root is not null and (state='pending' or kind='attendance');
create unique index portal_request_slot on booking.portal_requests(patient_id,kind,service_id,professional_id,desired_day,desired_start)
  where state='pending' and desired_day is not null;
create table booking.portal_releases (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients,
  kind text not null check(kind in ('treatment','document','budget','receipt')),
  source_id uuid not null,
  source_version int not null check(source_version>0),
  title text not null check(length(title) between 3 and 120),
  stage text check(stage in ('planned','performed','followup')),
  guidance text check(length(guidance)<=1200),
  released_by uuid not null references booking.admin_users(user_id),
  released_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  revoked_by uuid references booking.admin_users(user_id),
  check((kind='treatment')=(stage is not null)),
  check((kind='treatment') or guidance is null),
  check((revoked_at is null)=(revoked_by is null))
);
create index portal_release_patient on booking.portal_releases(patient_id,kind,released_at desc,id);
create unique index portal_release_active on booking.portal_releases(patient_id,kind,source_id)
  where revoked_at is null;
create table booking.portal_commands (
  actor uuid not null references auth.users,
  key uuid not null,
  digest bytea not null,
  result jsonb not null,
  primary key(actor,key)
);
create table booking.portal_audit (
  id uuid primary key default gen_random_uuid(),
  actor uuid not null references auth.users,
  action text not null check(action in ('claim','session','logout','request','document','receipt','preference')),
  recorded_at timestamptz not null default clock_timestamp()
);
create index portal_audit_actor_time on booking.portal_audit(actor,recorded_at);
do $$
declare tab text;
begin
  foreach tab in array array['portal_members','portal_invites','portal_revoked_sessions','portal_rate','portal_requests','portal_releases','portal_commands','portal_audit'] loop
    execute format('alter table booking.%I enable row level security',tab);
    execute format('revoke all on booking.%I from public,anon,authenticated,service_role',tab);
  end loop;
  foreach tab in array array['portal_commands','portal_audit','portal_revoked_sessions'] loop
    execute format('create trigger %I before update or delete on booking.%I for each row execute function booking.clinical_immutable()',
      tab||'_immutable',tab);
  end loop;
end;
$$;

-- Patient consent events use the same canonical history as the CRM.
alter table booking.crm_preferences drop constraint crm_preferences_actor_fkey;
alter table booking.crm_preferences add constraint crm_preferences_actor_fkey foreign key(actor) references auth.users(id);

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v22;
revoke all on function booking.admin_context_v22() from public,anon,authenticated,service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v22();
  allowed text[];
begin
  if exists(select 1 from booking.portal_members m where m.user_id=auth.uid()) then return null; end if;
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'administrador' then array['portal.identity','portal.requests','portal.publish']
    when 'recepcao' then array['portal.identity','portal.requests','portal.publish']
    when 'dentista' then array['portal.publish']
    when 'financeiro' then array['portal.publish']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create function booking.portal_clock_session() returns uuid
language sql stable set search_path='' as $$
  select s.id from auth.sessions s join auth.users u on u.id=s.user_id
  join booking.portal_members m on m.user_id=s.user_id
  join booking.patients p on p.id=m.patient_id and p.active and p.anonymized_at is null
  where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
    and auth.jwt()->>'aal' in ('aal1','aal2')
    and s.created_at>=m.session_floor and (s.not_after is null or s.not_after>statement_timestamp())
    and s.created_at>statement_timestamp()-case when auth.jwt()->>'aal'='aal2' then interval '30 minutes' else interval '15 minutes' end
    and (u.banned_until is null or u.banned_until<=statement_timestamp()) and u.email_confirmed_at is not null
    and m.state in ('pending','active')
    and exists(select 1 from booking.clinic_settings c where c.test_environment)
    and not exists(select 1 from booking.portal_revoked_sessions r where r.id=s.id)
    and not exists(select 1 from booking.admin_users a where a.user_id=s.user_id);
$$;

create function booking_api.portal_gate() returns text
language sql stable security definer set search_path='' as $$
  select case when auth.jwt()->>'aal'<>'aal2' then 'mfa'
    when m.state='pending' then 'invite' else 'authorized' end
  from booking.portal_members m where m.user_id=auth.uid() and booking.portal_clock_session() is not null
    and (m.state='active' or exists(select 1 from booking.portal_invites i where i.user_id=m.user_id
      and i.claimed_at is null and i.revoked_at is null and i.expires_at>statement_timestamp() and i.failures<8));
$$;

create function booking.portal_owner() returns uuid
language plpgsql stable set search_path='' as $$
begin
  if booking_api.portal_gate() is distinct from 'authorized' then
    raise exception using errcode='42501',message='portal_denied'; end if;
  return (select patient_id from booking.portal_members where user_id=auth.uid());
end;
$$;

create function booking_api.portal_rate_limit(p_digest text,p_global boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare window_at timestamptz:=date_bin(interval '10 minutes',statement_timestamp(),timestamptz '2000-01-01 UTC');
  limit_count int:=case when p_global then 90 else 8 end;
  n int;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
    or not exists(select 1 from booking.clinic_settings c where c.test_environment) then return false; end if;
  delete from booking.portal_rate where bucket<window_at-interval '1 hour';
  insert into booking.portal_rate(digest,bucket,attempts) values(p_digest,window_at,1)
    on conflict(digest,bucket) do update set attempts=least(limit_count+1,booking.portal_rate.attempts+1)
    returning attempts into n;
  return n<=limit_count;
end;
$$;

create function booking_api.portal_claim(p_code text) returns boolean
language plpgsql security definer set search_path='' as $$
declare invitation booking.portal_invites;
begin
  if booking_api.portal_gate() is distinct from 'invite' then return false; end if;
  perform 1 from booking.portal_members where user_id=auth.uid() and state='pending' for update;
  if not found or booking_api.portal_gate() is distinct from 'invite' then return false; end if;
  select * into invitation from booking.portal_invites i where i.user_id=auth.uid()
    and i.claimed_at is null and i.revoked_at is null and i.expires_at>clock_timestamp() and i.failures<8 for update;
  if not found then return false; end if;
  if p_code is null or p_code !~ '^[a-f0-9]{64}$' or invitation.digest<>sha256(convert_to(p_code,'UTF8')) then
    update booking.portal_invites set failures=failures+1 where id=invitation.id;
    return false;
  end if;
  update booking.portal_invites set claimed_at=clock_timestamp() where id=invitation.id;
  update booking.portal_members set state='active' where user_id=auth.uid();
  insert into booking.portal_audit(actor,action) values(auth.uid(),'claim');
  return true;
end;
$$;

create function booking_api.portal_session(p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
declare current_session uuid:=booking.portal_clock_session();
begin
  if current_session is null then return false; end if;
  if p_action='verify' and booking_api.portal_gate() in ('authorized','invite') then
    insert into booking.portal_audit(actor,action) values(auth.uid(),'session');
  elsif p_action in ('logout','logout-all') then
    if p_action='logout-all' then
      if booking_api.portal_gate() is distinct from 'authorized' then return false; end if;
      update booking.portal_members set session_floor=clock_timestamp() where user_id=auth.uid();
    end if;
    insert into booking.portal_revoked_sessions(id,user_id) values(current_session,auth.uid()) on conflict do nothing;
    insert into booking.portal_audit(actor,action) values(auth.uid(),'logout');
  else return false; end if;
  return true;
end;
$$;

create function booking.portal_existing_visit(p_patient uuid,p_root uuid) returns booking.appointments
language sql stable set search_path='' as $$
  select a from booking.appointments a where a.patient_id=p_patient and a.lineage_id=p_root and a.status<>'remarcado'
  order by a.created_at desc,a.id limit 1;
$$;

-- Explicit column projection at the ownership boundary. Notifications and documents are body-addressed.
create function booking_api.portal_read(p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  patient uuid:=booking.portal_owner();
  op text:=p_data->>'op';
  resource uuid:=(p_data->>'id')::uuid;
  page int:=coalesce((p_data->>'page')::int,0);
  chosen_day date:=(p_data->>'day')::date;
  visit booking.appointments;
  clinic booking.clinic_settings;
  svc booking.services;
  doc booking.clinical_documents;
  file booking.portal_releases;
  payment record;
  options jsonb;
begin
  if jsonb_typeof(p_data) is distinct from 'object' or page not between 0 and 100 then
    raise exception using errcode='BK005',message='portal_invalid_request'; end if;
  case op
  when 'home','profile' then
    return (select jsonb_build_object('name',p.full_name,
      'email',case when op='profile' then p.email end,'phone',case when op='profile' then p.phone end,
      'next',(select jsonb_build_object('id',a.lineage_id,'start',a.starts_at,'service',s.display_name,'professional',pr.display_name)
        from booking.appointments a join booking.services s on s.id=a.service_id join booking.professionals pr on pr.id=a.professional_id
        where a.patient_id=patient and a.starts_at>statement_timestamp() and a.status='confirmado' order by a.starts_at,a.id limit 1),
      'preferences',case when op='profile' then jsonb_build_object(
        'blocked',coalesce(booking.crm_latest_preference(patient,null)='block',false),
        'channels',jsonb_build_object('email',booking.crm_latest_preference(patient,'email'),'sms',booking.crm_latest_preference(patient,'sms'),
          'whatsapp',booking.crm_latest_preference(patient,'whatsapp')),
        'history',coalesce((select jsonb_agg(to_jsonb(v) order by v.recorded_at desc) from (
          select c.channel,c.action,c.legal_basis,c.recorded_at from booking.crm_preferences c where c.patient_id=patient
          order by c.recorded_at desc,c.id offset page*15 limit 16) v),'[]')) end)
      from booking.patients p where p.id=patient);
  when 'agenda' then
    return jsonb_build_object(
      'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.display_name) order by s.display_name,s.id)
        from booking.services s where s.active and s.online),'[]'),
      'visits',coalesce((select jsonb_agg(to_jsonb(v) order by v.starts_at desc,v.id) from (
        select a.lineage_id id,a.starts_at,a.ends_at,a.status,pr.display_name professional,s.display_name service,
          a.starts_at>statement_timestamp() and a.status='confirmado' actionable,
          exists(select 1 from booking.portal_requests r where r.patient_id=patient and r.kind='attendance'
            and r.appointment_root=a.lineage_id and r.appointment_version=a.updated_at) attendance
        from booking.appointments a join booking.services s on s.id=a.service_id join booking.professionals pr on pr.id=a.professional_id
        where a.patient_id=patient and a.status in ('solicitado','confirmado','concluido','cancelado','nao-compareceu')
        order by a.starts_at desc,a.id offset page*15 limit 16) v),'[]'));
  when 'slots' then
    clinic:=booking.test_clinic();
    if resource is not null then
      visit:=booking.portal_existing_visit(patient,resource);
      if visit.id is null or visit.status<>'confirmado' or visit.starts_at<=statement_timestamp() then
        raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
      select * into svc from booking.services s where s.id=visit.service_id and s.active;
    else
      select * into svc from booking.services s where s.id=(p_data->>'service')::uuid and s.active and s.online;
    end if;
    if svc.id is null or chosen_day is null or not isfinite(chosen_day)
      or chosen_day not between (statement_timestamp() at time zone clinic.timezone)::date
        and (statement_timestamp() at time zone clinic.timezone)::date+clinic.maximum_days then
      raise exception using errcode='BK005',message='portal_invalid_filters'; end if;
    select coalesce(jsonb_agg(to_jsonb(v) order by v.time,v.professional,v.staff),'[]') into options from (
      select s.professional_id staff,p.display_name professional,to_char(s.starts_at at time zone clinic.timezone,'HH24:MI') time
      from booking.available_slots(svc,clinic,chosen_day,chosen_day,statement_timestamp(),null,visit.id) s
      join booking.professionals p on p.id=s.professional_id
      where s.starts_at is distinct from visit.starts_at or s.professional_id is distinct from visit.professional_id
      order by s.starts_at,s.professional_id limit 60) v;
    return options;
  when 'requests' then
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc,v.id) from (
      select r.id,r.kind,r.state,r.created_at,r.decided_at,r.response,r.desired_day,r.desired_start
      from booking.portal_requests r where r.patient_id=patient order by r.created_at desc,r.id offset page*15 limit 16) v),'[]');
  when 'treatment','documents' then
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.released_at desc,v.id) from (
      select r.id,case when r.revoked_at is not null then 'Documento retirado' else r.title end title,
        r.stage,r.guidance,r.released_at,r.source_version version,
        case when r.revoked_at is not null then 'revoked'
          when d.state='cancelled' then 'cancelled'
          when d.id is not null and exists(select 1 from booking.clinical_documents n where n.replaces_id=d.id and n.issued_at is not null) then 'replaced'
          else 'available' end state,
        case when d.id is not null and r.revoked_at is null then pr.display_name end professional
      from booking.portal_releases r left join booking.clinical_documents d on r.kind='document' and d.id=r.source_id and d.patient_id=patient
      left join booking.professionals pr on pr.id=d.professional_id
      where r.patient_id=patient and r.kind=case when op='treatment' then 'treatment' else 'document' end
        and (op='documents' or r.revoked_at is null)
      order by r.released_at desc,r.id offset page*15 limit 16) v),'[]');
  when 'financial' then
    return jsonb_build_object(
      'titles',coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc,v.id) from (
        select t.id,t.created_at,t.total::text amount,
          coalesce((select jsonb_agg(jsonb_build_object('number',b.number,'due',b.due_on,'amount',b.amount::text,
            'paid',b.received::text,'balance',b.balance::text,'status',b.status) order by b.number)
            from booking.finance_balances b where b.title_id=t.id),'[]') parts,
          coalesce((select jsonb_agg(to_jsonb(e) order by e.day desc,e.id) from (
            select f.id,f.effective_on as day,f.kind,f.amount::text amount
            from booking.finance_events f join booking.finance_installments i on i.id=f.installment_id
            where i.title_id=t.id and f.kind in ('post','reverse')
            order by f.effective_on desc,f.created_at desc,f.id limit 20) e),'[]') payments
        from booking.finance_titles t where t.kind='receivable' and t.patient_id=patient
        order by t.created_at desc,t.id offset page*15 limit 16) v),'[]'),
      'releases',coalesce((select jsonb_agg(to_jsonb(v) order by v.released_at desc,v.id) from (
        select r.id,r.kind,r.title,r.released_at,
          case when r.kind='budget' then coalesce(b.acceptance->>'total',b.terms->>'total') end amount,
          case when r.kind='budget' then q.status end state
        from booking.portal_releases r left join booking.treatment_budget_versions b on r.kind='budget' and b.budget_id=r.source_id and b.version=r.source_version
        left join booking.treatment_budgets q on q.id=b.budget_id
        where r.patient_id=patient and r.revoked_at is null and r.kind in ('budget','receipt')
          and (r.kind<>'budget' or q.status not in ('draft','cancelled') and q.superseded_by is null and q.version=r.source_version)
          and (r.kind<>'receipt' or not exists(select 1 from booking.finance_events e where e.kind='reverse' and e.related_id=r.source_id))
        order by r.released_at desc,r.id offset page*15 limit 16) v),'[]'));
  when 'file' then
    select * into file from booking.portal_releases r where r.id=resource and r.patient_id=patient and r.revoked_at is null
      and r.kind in ('document','receipt') for share;
    if not found then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    if file.kind='document' then
      select * into doc from booking.clinical_documents d where d.id=file.source_id and d.patient_id=patient
        and d.state='final' and d.version=file.source_version
        and not exists(select 1 from booking.clinical_documents n where n.replaces_id=d.id and n.issued_at is not null) for share;
      if not found then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
      options:=jsonb_build_object('title',file.title,'kind',doc.kind,'version',doc.version,'issued',doc.issued_at,
        'facts',jsonb_build_object('patient',doc.facts->>'patient','professional',doc.facts->>'professional',
          'visitDate',doc.facts->>'visitDate','arrival',doc.facts->>'arrival','departure',doc.facts->>'departure'),
        'content',case when doc.kind='certificate' then jsonb_build_object('leave',doc.content->>'leave')
          when doc.kind='prescription' then jsonb_build_object('medications',doc.content->'medications') else '{}'::jsonb end);
    else
      select e.amount::text amount,e.effective_on paid_on from booking.finance_events e
      join booking.finance_installments i on i.id=e.installment_id join booking.finance_titles t on t.id=i.title_id
      where e.id=file.source_id and e.kind='post' and t.kind='receivable' and t.patient_id=patient
        and (e.expected_on is null or exists(select 1 from booking.finance_events s where s.kind='settle' and s.related_id=e.id))
        and not exists(select 1 from booking.finance_events r where r.kind='reverse' and r.related_id=e.id) into payment;
      if not found then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
      options:=jsonb_build_object('title',file.title,'kind','receipt','version',1,'issued',payment.paid_on,'facts',jsonb_build_object('amount',payment.amount),'content','{}'::jsonb);
    end if;
    insert into booking.portal_audit(actor,action) values(auth.uid(),file.kind);
    return options;
  else raise exception using errcode='BK005',message='portal_invalid_request';
  end case;
exception when data_exception then raise exception using errcode='BK005',message='portal_invalid_request';
end;
$$;

create function booking_api.portal_write(p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  patient uuid;
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  resource uuid:=(p_data->>'id')::uuid;
  chosen_day date:=(p_data->>'day')::date;
  chosen_time time:=(p_data->>'time')::time;
  staff uuid:=(p_data->>'staff')::uuid;
  channel booking.crm_channel:=(p_data->>'channel')::booking.crm_channel;
  request_text text:=nullif(btrim(p_data->>'message'),'');
  visit booking.appointments;
  svc booking.services;
  clinic booking.clinic_settings;
  saved booking.portal_commands;
  digest bytea:=sha256(convert_to(p_data::text,'UTF8'));
  result_id uuid;
  result jsonb;
begin
  perform booking.portal_owner();
  if p_key is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>5000
    or op not in ('schedule','move','cancel','attendance','message','profile','access','correction','privacy','consent','revoke','block') then
    raise exception using errcode='BK005',message='portal_invalid_request'; end if;
  perform pg_advisory_xact_lock(2300,hashtext(actor_id::text));
  patient:=booking.portal_owner();
  select * into saved from booking.portal_commands c where c.actor=actor_id and c.key=p_key;
  if found then
    if saved.digest<>digest then raise exception using errcode='BK004',message='portal_key_conflict'; end if;
    return saved.result;
  end if;
  if (select count(*) from booking.portal_audit a where a.actor=actor_id and a.action in ('request','preference')
    and a.recorded_at>=statement_timestamp()-interval '1 hour')>=30 then
    raise exception using errcode='BK023',message='portal_rate_exceeded';
  end if;
  if op in ('consent','revoke','block') then
    if (op='block' and channel is not null)
      or (op<>'block' and (channel is null or channel not in ('whatsapp','email','sms')))
      or (op='consent' and p_data->>'accepted' is distinct from 'true') then
      raise exception using errcode='BK005',message='portal_invalid_preference'; end if;
    insert into booking.crm_preferences(patient_id,channel,action,legal_basis,source_note,actor)
    values(patient,channel,op,case when op='consent' then 'consent' else 'data_subject_request' end,
      'Manifestação direta no Portal do Paciente · aviso fictício V23',actor_id) returning id into result_id;
  else
    if op in ('move','cancel','attendance') then
      visit:=booking.portal_existing_visit(patient,resource);
      if visit.id is null or visit.status<>'confirmado' or visit.starts_at<=statement_timestamp() then
        raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    end if;
    if op in ('schedule','move') then
      clinic:=booking.test_clinic();
      select * into svc from booking.services s where s.id=coalesce(visit.service_id,(p_data->>'service')::uuid)
        and s.active and (op='move' or s.online);
      if svc.id is null or chosen_day is null or chosen_time is null or staff is null
        or not isfinite(chosen_day) or chosen_day not between (statement_timestamp() at time zone clinic.timezone)::date
          and (statement_timestamp() at time zone clinic.timezone)::date+clinic.maximum_days
        or (visit.professional_id=staff and visit.starts_at=(chosen_day+chosen_time) at time zone clinic.timezone)
        or not exists(select 1 from booking.available_slots(svc,clinic,chosen_day,chosen_day,statement_timestamp(),staff,visit.id) s
          where s.starts_at=(chosen_day+chosen_time) at time zone clinic.timezone) then
        raise exception using errcode='BK008',message='portal_slot_unavailable'; end if;
    end if;
    if op in ('message','profile','access','correction','privacy') and coalesce(length(request_text),0)<3 then
      raise exception using errcode='BK005',message='portal_invalid_request'; end if;
    if op not in ('schedule','move') then staff:=null;chosen_time:=null;chosen_day:=null; end if;
    insert into booking.portal_requests(patient_id,author,kind,appointment_root,appointment_version,service_id,professional_id,desired_day,desired_start,message)
    values(patient,actor_id,op,visit.lineage_id,visit.updated_at,svc.id,staff,chosen_day,chosen_time,request_text) returning id into result_id;
  end if;
  result:=jsonb_build_object('id',result_id);
  insert into booking.portal_commands values(actor_id,p_key,digest,result);
  insert into booking.portal_audit(actor,action) values(actor_id,case when op in ('consent','revoke','block') then 'preference' else 'request' end);
  return result;
exception when unique_violation then raise exception using errcode='BK004',message='portal_key_conflict';
when data_exception or check_violation or not_null_violation then raise exception using errcode='BK005',message='portal_invalid_request';
end;
$$;

create function booking.portal_staff_can_publish(p_scope jsonb,p_kind text,p_source uuid,p_patient uuid)
returns boolean language sql stable set search_path='' as $$
  select case p_kind
    when 'treatment' then exists(select 1 from booking.treatment_plan_items i join booking.treatment_plans t on t.id=i.plan_id
      where i.id=p_source and t.patient_id=p_patient and t.professional_id=(p_scope->>'profissionalId')::uuid
        and p_scope->>'perfil'='dentista' and p_scope->'permissoes' ?& array['plans.read','clinical.read'])
    when 'document' then exists(select 1 from booking.clinical_documents d where d.id=p_source and d.patient_id=p_patient
      and booking.document_permitted(p_scope,d.kind,d.professional_id))
    when 'budget' then exists(select 1 from booking.treatment_budgets b join booking.treatment_plans t on t.id=b.plan_id
      where b.id=p_source and t.patient_id=p_patient and p_scope->'permissoes' ? 'budgets.read'
        and (p_scope->>'perfil'<>'dentista' or t.professional_id=(p_scope->>'profissionalId')::uuid))
    when 'receipt' then exists(select 1 from booking.finance_events e join booking.finance_installments i on i.id=e.installment_id
      join booking.finance_titles t on t.id=i.title_id
      where e.id=p_source and e.kind='post' and t.kind='receivable' and t.patient_id=p_patient and p_scope->'permissoes' ? 'finance.read')
    else false end;
$$;

create function booking_api.portal_staff_read(p_data jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  ctx jsonb:=booking_api.admin_context();
  op text:=p_data->>'op';
  page int:=coalesce((p_data->>'page')::int,0);
  term text:=lower(btrim(coalesce(p_data->>'search','')));
  patient uuid:=(p_data->>'patient')::uuid;
  professional uuid:=(ctx->>'profissionalId')::uuid;
begin
  if page not between 0 and 100 or length(term)>100 then raise exception using errcode='BK005',message='portal_invalid_filters'; end if;
  if op in ('identity','people') then
    if op='identity' or not coalesce(ctx->'permissoes' ? 'portal.publish',false) then
      perform booking.treatment_require(ctx,'portal.identity');
      perform booking.treatment_require(ctx,'patients.link');
    end if;
    perform booking.treatment_require(ctx,'patients.read');
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.name,v.id) from (
      select p.id,p.full_name name,case when ctx->'permissoes' ? 'portal.identity' then m.state end state
      from booking.patients p left join booking.portal_members m on m.patient_id=p.id
      where p.anonymized_at is null and length(term)>=2 and strpos(lower(p.full_name),term)>0
        and (ctx->>'perfil'<>'dentista' or booking.patient_visible(p.id,professional))
      order by p.full_name,p.id offset page*15 limit 16) v),'[]');
  elsif op='requests' then
    perform booking.treatment_require(ctx,'portal.requests');
    perform booking.treatment_require(ctx,'patients.read');
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.created_at desc,v.id) from (
      select r.id,p.full_name patient,r.kind,r.state,r.created_at,r.message,r.desired_day,r.desired_start,
        s.display_name service,pr.display_name professional
      from booking.portal_requests r join booking.patients p on p.id=r.patient_id and p.anonymized_at is null
      left join booking.services s on s.id=r.service_id left join booking.professionals pr on pr.id=r.professional_id
      where (p_data->>'state' is null or r.state=p_data->>'state')
        and (r.kind not in ('schedule','move','cancel','attendance') or ctx->'permissoes' ? 'agenda.read')
      order by r.created_at desc,r.id offset page*15 limit 16) v),'[]');
  elsif op in ('candidates','releases') then
    perform booking.treatment_require(ctx,'portal.publish');
    if not booking.treatment_active_patient(patient) then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    if ctx->>'perfil'='dentista' then
      if not booking.patient_visible(patient,professional) then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    end if;
    if not coalesce(ctx->'permissoes' ? 'patients.read',false)
      and not (ctx->'permissoes' ? 'finance.read' and exists(select 1 from booking.finance_titles t
        where t.patient_id=patient and t.kind='receivable'))
      and not (ctx->'permissoes' ? 'budgets.read' and exists(select 1 from booking.treatment_budgets b
        join booking.treatment_plans t on t.id=b.plan_id where t.patient_id=patient)) then
      raise exception using errcode='BK009',message='portal_resource_unavailable';
    end if;
    if op='releases' then
      return coalesce((select jsonb_agg(to_jsonb(v) order by v.released_at desc,v.id) from (
        select r.id,r.kind,r.title,r.source_version version,r.released_at,r.revoked_at
        from booking.portal_releases r where r.patient_id=patient
          and booking.portal_staff_can_publish(ctx,r.kind,r.source_id,patient)
        order by r.released_at desc,r.id offset page*15 limit 16) v),'[]');
    end if;
    return coalesce((select jsonb_agg(to_jsonb(v) order by v.kind,v.name,v.id) from (
      select * from (
        select i.id,'treatment' kind,p.name from booking.treatment_plan_items i join booking.treatment_plans t on t.id=i.plan_id
          join booking.treatment_procedures p on p.id=i.procedure_id where t.patient_id=patient
        union all select d.id,'document',d.kind from booking.clinical_documents d where d.patient_id=patient and d.state='final'
          and not exists(select 1 from booking.clinical_documents replacement where replacement.replaces_id=d.id and replacement.issued_at is not null)
        union all select b.id,'budget','Orçamento · '||to_char(b.created_at,'DD/MM/YYYY') from booking.treatment_budgets b
          join booking.treatment_plans t on t.id=b.plan_id where t.patient_id=patient and b.status in ('presented','approved','partial') and b.superseded_by is null
        union all select e.id,'receipt','Recebimento · '||to_char(e.effective_on,'DD/MM/YYYY') from booking.finance_events e
          join booking.finance_installments i on i.id=e.installment_id join booking.finance_titles t on t.id=i.title_id
          where t.patient_id=patient and t.kind='receivable' and e.kind='post'
            and (e.expected_on is null or exists(select 1 from booking.finance_events z where z.kind='settle' and z.related_id=e.id))
            and not exists(select 1 from booking.finance_events z where z.kind='reverse' and z.related_id=e.id)
      ) x where booking.portal_staff_can_publish(ctx,x.kind,x.id,patient)
      order by kind,name,id offset page*15 limit 16) v),'[]');
  else raise exception using errcode='BK005',message='portal_invalid_request'; end if;
exception when data_exception then raise exception using errcode='BK005',message='portal_invalid_request';
end;
$$;

create function booking_api.portal_staff_write(p_key uuid,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ctx jsonb:=booking_api.admin_context();
  actor_id uuid:=auth.uid();
  op text:=p_data->>'op';
  patient uuid:=(p_data->>'patient')::uuid;
  candidate uuid:=(p_data->>'account')::uuid;
  resource uuid:=(p_data->>'id')::uuid;
  release_kind text:=p_data->>'kind';
  publish_stage text:=p_data->>'stage';
  invite_code text:=p_data->>'code';
  reason text:=btrim(p_data->>'reason');
  choice text:=p_data->>'decision';
  ticket booking.portal_requests;
  visit booking.appointments;
  released booking.portal_releases;
  member booking.portal_members;
  saved booking.portal_commands;
  source_version int;
  agenda_command jsonb;
  digest bytea:=sha256(convert_to(p_data::text,'UTF8'));
  result_id uuid;
  result jsonb;
begin
  perform booking.treatment_require(ctx,case when op in ('issue','revoke-invite','block') then 'portal.identity'
    when op='decide' then 'portal.requests' else 'portal.publish' end);
  if p_key is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>8000
    or op not in ('issue','revoke-invite','block','decide','publish','retract') then
    raise exception using errcode='BK005',message='portal_invalid_request'; end if;
  perform pg_advisory_xact_lock(2301,hashtext(actor_id::text));
  select * into saved from booking.portal_commands c where c.actor=actor_id and c.key=p_key;
  if found then
    if saved.digest<>digest then raise exception using errcode='BK004',message='portal_key_conflict'; end if;
    return saved.result;
  end if;
  if op in ('issue','revoke-invite','block') then
    perform booking.treatment_require(ctx,'patients.link');
    if not exists(select 1 from booking.patients p where p.id=patient and p.active and p.anonymized_at is null) or p_data->>'validated' is distinct from 'true'
      or coalesce(length(reason),0) not between 3 and 200 then
      raise exception using errcode='BK005',message='portal_identity_validation_required'; end if;
    select * into member from booking.portal_members m where m.patient_id=patient;
    if op='issue' then
      if candidate is null or candidate=actor_id or invite_code is null or invite_code !~ '^[a-f0-9]{64}$'
        or not exists(select 1 from auth.users u where u.id=candidate and lower(u.email) like '%@example.invalid'
          and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=statement_timestamp()))
        or exists(select 1 from booking.admin_users a where a.user_id=candidate)
        or (member.user_id is not null and (member.user_id<>candidate or member.state='active')) then
        raise exception using errcode='BK008',message='portal_account_unavailable'; end if;
      perform pg_advisory_xact_lock(2300,hashtext(candidate::text));
      insert into booking.portal_members(user_id,patient_id,state,session_floor,verified_by,verified_at)
      values(candidate,patient,'pending',clock_timestamp(),actor_id,clock_timestamp())
      on conflict(user_id) do update set state='pending',session_floor=excluded.session_floor,verified_by=actor_id,verified_at=excluded.verified_at
        where booking.portal_members.patient_id=patient and booking.portal_members.state<>'active'
      returning * into member;
      if not found then raise exception using errcode='BK008',message='portal_account_unavailable'; end if;
      update booking.portal_invites set revoked_at=clock_timestamp() where user_id=candidate and claimed_at is null and revoked_at is null;
      insert into booking.portal_invites(user_id,digest,expires_at,issued_by)
      values(candidate,sha256(convert_to(invite_code,'UTF8')),clock_timestamp()+interval '30 minutes',actor_id) returning id into result_id;
    else
      if member.user_id is null then raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
      perform pg_advisory_xact_lock(2300,hashtext(member.user_id::text));
      if op='revoke-invite' and not exists(select 1 from booking.portal_members m where m.user_id=member.user_id and m.state='pending') then
        raise exception using errcode='BK008',message='portal_account_unavailable'; end if;
      update booking.portal_invites set revoked_at=clock_timestamp() where user_id=member.user_id and claimed_at is null and revoked_at is null;
      update booking.portal_members set state='blocked',session_floor=clock_timestamp() where user_id=member.user_id;
      result_id:=patient;
    end if;
  elsif op='decide' then
    perform booking.treatment_require(ctx,'patients.read');
    select * into ticket from booking.portal_requests r where r.id=resource and r.state='pending' for update;
    if not found or not booking.treatment_active_patient(ticket.patient_id) then
      raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    if choice not in ('accepted','declined') or coalesce(length(reason),0) not between 3 and 500 then
      raise exception using errcode='BK005',message='portal_invalid_decision'; end if;
    if ticket.kind in ('schedule','move','cancel','attendance') then perform booking.treatment_require(ctx,'agenda.read'); end if;
    if choice='accepted' and ticket.kind in ('schedule','move','cancel') then
      if ticket.kind<>'schedule' then
        visit:=booking.portal_existing_visit(ticket.patient_id,ticket.appointment_root);
        if visit.id is null or visit.updated_at is distinct from ticket.appointment_version
          or visit.status<>'confirmado' or visit.starts_at<=statement_timestamp() then
          raise exception using errcode='BK010',message='portal_stale_appointment'; end if;
      end if;
      agenda_command:=case when ticket.kind='schedule' then jsonb_build_object('op','create','serviceId',ticket.service_id,'patientId',ticket.patient_id)
        when ticket.kind='move' then jsonb_build_object('op','move','id',visit.lineage_id,'version',visit.updated_at)
        else jsonb_build_object('op','cancel','id',visit.lineage_id,'version',visit.updated_at) end;
      if ticket.kind in ('schedule','move') then
        agenda_command:=agenda_command||jsonb_build_object('professionalId',ticket.professional_id,
          'date',ticket.desired_day,'time',to_char(ticket.desired_start,'HH24:MI'));
      end if;
      perform booking_api.admin_agenda_command(p_key,agenda_command);
    end if;
    update booking.portal_requests set state=choice,response=reason,decided_by=actor_id,decided_at=clock_timestamp() where id=ticket.id;
    result_id:=ticket.id;
  else
    if op='retract' then
      select * into released from booking.portal_releases r where r.id=resource and r.revoked_at is null for update;
      patient:=released.patient_id;release_kind:=released.kind;resource:=released.source_id;
    end if;
    if not booking.treatment_active_patient(patient) or not coalesce(booking.portal_staff_can_publish(ctx,release_kind,resource,patient),false) then
      raise exception using errcode='BK009',message='portal_resource_unavailable'; end if;
    if ctx->>'perfil'='dentista' and release_kind in ('treatment','document') then perform booking.clinical_scope('clinical.read',patient); end if;
    if op='retract' then
      update booking.portal_releases set revoked_at=clock_timestamp(),revoked_by=actor_id where id=released.id;
      result_id:=released.id;
    else
      case release_kind
      when 'treatment' then
        select 1 into source_version from booking.treatment_plan_items i where i.id=resource
          and (publish_stage='planned' or (publish_stage in ('performed','followup') and i.performed_at is not null));
      when 'document' then
        select d.version into source_version from booking.clinical_documents d where d.id=resource and d.state='final'
          and not exists(select 1 from booking.clinical_documents n where n.replaces_id=d.id and n.issued_at is not null);
      when 'budget' then
        select b.version into source_version from booking.treatment_budgets b where b.id=resource
          and b.status in ('presented','partial','approved') and b.superseded_by is null;
      when 'receipt' then
        select 1 into source_version from booking.finance_events e where e.id=resource
          and (e.expected_on is null or exists(select 1 from booking.finance_events z where z.kind='settle' and z.related_id=e.id))
          and not exists(select 1 from booking.finance_events z where z.kind='reverse' and z.related_id=e.id);
      else source_version:=null;
      end case;
      if source_version is null or (release_kind='treatment' and publish_stage not in ('planned','performed','followup')) then
        raise exception using errcode='BK008',message='portal_resource_ineligible'; end if;
      update booking.portal_releases set revoked_at=clock_timestamp(),revoked_by=actor_id
        where patient_id=patient and kind=release_kind and source_id=resource and revoked_at is null;
      insert into booking.portal_releases(patient_id,kind,source_id,source_version,title,stage,guidance,released_by)
      values(patient,release_kind,resource,source_version,btrim(p_data->>'title'),publish_stage,nullif(btrim(p_data->>'guidance'),''),actor_id)
      returning id into result_id;
    end if;
  end if;
  result:=jsonb_build_object('id',result_id);
  insert into booking.portal_commands values(actor_id,p_key,digest,result);
  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
  values(actor_id,'portal.staff',result_id,p_key,'permitido',jsonb_build_object('categoria','portal','operacao',op));
  return result;
exception when unique_violation then raise exception using errcode='BK004',message='portal_key_conflict';
when data_exception or check_violation or not_null_violation then raise exception using errcode='BK005',message='portal_invalid_request';
end;
$$;

revoke all on function booking.portal_clock_session(),booking.portal_owner(),booking.portal_existing_visit(uuid,uuid),
  booking.portal_staff_can_publish(jsonb,text,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function booking_api.admin_context(),booking_api.portal_gate(),booking_api.portal_rate_limit(text,boolean),
  booking_api.portal_claim(text),booking_api.portal_session(text),booking_api.portal_read(jsonb),booking_api.portal_write(uuid,jsonb),
  booking_api.portal_staff_read(jsonb),booking_api.portal_staff_write(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_context(),booking_api.portal_gate(),booking_api.portal_claim(text),booking_api.portal_session(text),
  booking_api.portal_read(jsonb),booking_api.portal_write(uuid,jsonb),booking_api.portal_staff_read(jsonb),booking_api.portal_staff_write(uuid,jsonb)
  to authenticated;
grant execute on function booking_api.portal_rate_limit(text,boolean) to service_role;
notify pgrst,'reload schema';
