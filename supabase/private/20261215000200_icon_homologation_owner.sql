-- V25.10.2. Execute integralmente somente no Supabase privado de homologação.
begin;
set local search_path = '';
lock table booking.clinic_settings, booking.admin_users in share row exclusive mode;
lock table supabase_migrations.schema_migrations in share row exclusive mode;

do $$
begin
  if (select count(*) from supabase_migrations.schema_migrations)<>31
    or to_regprocedure('booking.admin_test_clinic()') is null
    or not exists(select 1 from booking.clinic_settings where test_environment and not booking_enabled)
    or (select count(*) from booking.admin_users where active)<>2
    or (select count(*) from booking.admin_users where active and role='proprietario'
          and professional_id is null and 'admin.access'=any(permissions))<>1
    or (select count(*) from booking.admin_users u join booking.professionals p on p.id=u.professional_id
          where u.active and u.role='profissional' and p.active)<>1
    or not exists(select 1 from pg_constraint where conrelid='booking.admin_users'::regclass
          and conname='private_edition_grants' and convalidated)
    or not exists(select 1 from pg_constraint where conrelid='booking.portal_members'::regclass
          and conname='private_edition_portal_disabled' and convalidated and pg_get_constraintdef(oid)='CHECK (false)')
    or exists(select 1 from booking.portal_members) then
    raise exception 'V25.10.2: pré-requisitos da homologação privada não atendidos';
  end if;
end;
$$;

create table booking.homologation_owner_grant (
  singleton boolean primary key default true check (singleton),
  owner_id uuid not null references booking.admin_users(user_id) on delete cascade,
  clinic_id uuid not null references booking.clinic_settings(id) on delete cascade,
  professional_id uuid not null references booking.professionals(id) on delete cascade
);
alter table booking.homologation_owner_grant enable row level security;
revoke all on booking.homologation_owner_grant from public, anon, authenticated, service_role;
insert into booking.homologation_owner_grant(owner_id,clinic_id,professional_id)
select o.user_id,c.id,d.professional_id from booking.clinic_settings c
cross join booking.admin_users o cross join booking.admin_users d
where c.test_environment and not c.booking_enabled and o.active and o.role='proprietario'
  and d.active and d.role='profissional';

create function booking.homologation_owner()
returns booking.homologation_owner_grant language sql stable set search_path='' as $$
  select g.* from booking.homologation_owner_grant g
  join booking.admin_users u on u.user_id=g.owner_id and u.active and u.role='proprietario'
    and u.professional_id is null and 'admin.access'=any(u.permissions)
  join booking.clinic_settings c on c.id=g.clinic_id and c.test_environment and not c.booking_enabled
  join booking.professionals p on p.id=g.professional_id and p.active
  join auth.sessions s on s.user_id=g.owner_id and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>statement_timestamp())
  where g.owner_id=auth.uid() and auth.jwt()->>'role'='authenticated' and auth.jwt()->>'aal'='aal2'
    and auth.jwt()->>'iss'='https://iqthqceiwjhxgdhbbroi.supabase.co/auth/v1'
$$;
revoke all on function booking.homologation_owner() from public, anon, authenticated, service_role;

create function booking.homologation_permissions() returns text[]
language sql immutable set search_path='' as $$
  select array[
    'agenda.read', 'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.unblock',
    'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'admin.settings', 'admin.audit',
    'admin.finance', 'reception.read', 'reception.arrive', 'reception.start', 'reception.finish',
    'reception.leave', 'reception.absence', 'reception.correct', 'requests.read', 'waiting.read',
    'waiting.create', 'waiting.update', 'waiting.close', 'waiting.suggest', 'waiting.match',
    'patients.read', 'patients.write', 'patients.link', 'patients.history', 'clinical.read',
    'clinical.create', 'clinical.draft.edit', 'clinical.finalize', 'clinical.addendum', 'documents.clinical',
    'documents.attendance', 'documents.write', 'documents.finalize', 'documents.cancel', 'procedures.write',
    'plans.read', 'plans.write', 'budgets.read', 'budgets.write', 'budgets.decide',
    'budgets.cancel', 'finance.read', 'finance.receivables', 'finance.create', 'finance.receive',
    'finance.pay', 'finance.adjust', 'finance.reverse', 'finance.cancel', 'finance.manage',
    'controller.read', 'controller.classify', 'controller.reconcile', 'controller.close', 'controller.reopen',
    'controller.export', 'inventory.read', 'inventory.manage', 'inventory.purchase', 'inventory.receive',
    'inventory.consume', 'inventory.adjust', 'inventory.payable', 'lab.read', 'lab.manage',
    'lab.request', 'lab.operate', 'lab.receive', 'lab.inspect', 'lab.install',
    'lab.finance', 'lab.schedule', 'crm.read', 'crm.write', 'crm.assign',
    'crm.values', 'crm.care', 'crm.privacy', 'crm.campaign', 'bi.read',
    'bi.financial', 'bi.operations', 'bi.commercial', 'bi.inventory', 'bi.lab',
    'bi.export', 'bi.goals', 'intelligence.read', 'intelligence.manage'
  ]::text[]
$$;
revoke all on function booking.homologation_permissions() from public, anon, authenticated, service_role;

alter function booking_api.admin_context() set schema booking;
alter function booking.admin_context() rename to admin_context_v25101;
revoke all on function booking.admin_context_v25101() from public, anon, authenticated, service_role;
create function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  base jsonb:=booking.admin_context_v25101();
  grant_row booking.homologation_owner_grant;
begin
  if base->>'estado' is distinct from 'autorizado' or base->>'perfil' is distinct from 'administrador' then
    return base;
  end if;
  grant_row:=booking.homologation_owner();
  if grant_row.owner_id is null then return base; end if;
  return base||jsonb_build_object(
    'homologacao',jsonb_build_object('clinica',grant_row.clinic_id,'profissional',grant_row.professional_id),
    'permissoes',(select jsonb_agg(g order by g) from (
      select jsonb_array_elements_text(base->'permissoes') as g union select unnest(booking.homologation_permissions())
    ) grants));
end;
$$;
revoke all on function booking_api.admin_context() from public, anon, authenticated, service_role;
grant execute on function booking_api.admin_context() to authenticated;

create or replace function booking.clinical_scope(p_permission text,p_patient uuid default null)
returns uuid language plpgsql stable set search_path='' as $$
declare
  ctx jsonb:=booking_api.admin_context();
  fixture_staff uuid:=(ctx->'homologacao'->>'profissional')::uuid;
  staff uuid:=coalesce(fixture_staff,(ctx->>'profissionalId')::uuid);
begin
  if ctx->>'estado' is distinct from 'autorizado'
    or (ctx->>'perfil' is distinct from 'dentista' and fixture_staff is null)
    or staff is null or not coalesce((ctx->'permissoes') ?& array['clinical.read',p_permission],false) then
    raise exception using errcode='42501',message='clinical_access_denied';
  end if;
  if p_patient is not null then
    select a.professional_id into staff
    from booking.appointments a join booking.patients p on p.id=a.patient_id
    join booking.professionals f on f.id=a.professional_id
    where a.patient_id=p_patient and (fixture_staff is not null or a.professional_id=staff)
      and a.status in ('confirmado','concluido') and p.anonymized_at is null
    order by f.active desc,(a.professional_id=fixture_staff) desc,a.starts_at desc,a.id limit 1;
    if staff is null then raise exception using errcode='BK009',message='clinical_subject_unavailable'; end if;
  end if;
  return staff;
end;
$$;

create or replace function booking.document_permitted(p_scope jsonb,p_kind text,p_professional uuid,p_action text default null)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(p_scope->>'estado'='autorizado'
    and case when p_kind='attendance' then p_scope->'permissoes' ? 'documents.attendance'
      else p_kind in ('prescription','certificate') and p_scope->'permissoes' ? 'documents.clinical' end
    and (p_scope ? 'homologacao' or p_scope->>'perfil'='recepcao' and p_kind='attendance'
      or p_scope->>'perfil'='dentista' and p_professional=(p_scope->>'profissionalId')::uuid)
    and (p_action is null or p_scope->'permissoes' ? p_action),false);
$$;

-- Aplicar somente aos trechos conhecidos, preservando ACL, assinaturas e autoria das RPCs.
do $migration$
declare
  target record;
  original text;
  changed text;
begin
  for target in select * from (values
    ('booking_api.admin_clinical_list(text)', 'a.professional_id=staff', $p$(a.professional_id=staff or (booking.homologation_owner()).owner_id is not null)$p$),
    ('booking_api.admin_clinical_subject(uuid)', 'a.professional_id=staff', $p$(a.professional_id=staff or (booking.homologation_owner()).owner_id is not null)$p$),
    ('booking_api.admin_clinical_read(uuid)', 'and a.professional_id=staff', $p$and (a.professional_id=staff or (booking.homologation_owner()).owner_id is not null)$p$),
    ('booking_api.admin_clinical_read(uuid)', 'and r.professional_id=staff', $p$and (r.professional_id=staff or (booking.homologation_owner()).owner_id is not null)$p$),
    ('booking_api.admin_clinical_read(uuid)', 'and professional_id=staff', $p$and (professional_id=staff or (booking.homologation_owner()).owner_id is not null)$p$),
    ('booking_api.admin_clinical_write(uuid,uuid,jsonb)', 'staff:=booking.clinical_scope(permitted,p_patient);', $p$
      staff:=booking.clinical_scope(permitted,p_patient);
      if (booking.homologation_owner()).owner_id is not null then
        if op in ('edit','finalize','addendum','tooth') then
          select r.professional_id into staff from booking.clinical_records r
          where r.id=(p_data->>'record')::uuid and r.patient_id=p_patient;
        elsif op='create' and nullif(p_data->>'appointment','') is not null then
          select a.professional_id into staff from booking.appointments a
          where a.id=(p_data->>'appointment')::uuid and a.patient_id=p_patient;
        end if;
        if staff is null then raise exception using errcode='BK009',message='clinical_record_unavailable'; end if;
      end if;$p$),
    ('booking_api.admin_treatment_query(jsonb)', 'r.professional_id=staff', $p$(r.professional_id=staff or scope ? 'homologacao')$p$),
    ('booking_api.admin_treatment_query(jsonb)', 'a.professional_id=staff', 'a.professional_id=r.professional_id'),
    ('booking_api.admin_treatment_write(uuid,jsonb)', $p$booking.clinical_scope('clinical.read',clinician.patient_id)<>clinician.professional_id$p$,
      $p$booking.clinical_scope('clinical.read',clinician.patient_id)<>clinician.professional_id and not (scope ? 'homologacao')$p$),
    ('booking_api.admin_crm_write(uuid,jsonb)', $p$permissions @> array['crm.read','patients.read']$p$,
      $p$(permissions @> array['crm.read','patients.read'] or user_id=(booking.homologation_owner()).owner_id)$p$),
    ('booking_api.admin_crm_write(uuid,jsonb)', $p$'crm.read'=any(permissions)$p$,
      $p$('crm.read'=any(permissions) or u.user_id=(booking.homologation_owner()).owner_id)$p$),
    ('booking_api.admin_crm_query(jsonb)', $p$'crm.read'=any(u.permissions)$p$,
      $p$('crm.read'=any(u.permissions) or u.user_id=(booking.homologation_owner()).owner_id)$p$),
    ('booking.intelligence_snapshot(jsonb,jsonb)', 'clinic:=booking.test_clinic();',
      $p$if (booking.homologation_owner()).owner_id is not null then clinic:=booking.admin_test_clinic();
      else clinic:=booking.test_clinic(); end if;$p$)
  ) p(signature, before_sql, after_sql)
  loop
    original:=pg_get_functiondef(to_regprocedure(target.signature));
    if original is null or strpos(original,target.before_sql)=0 then
      raise exception 'V25.10.2: definição incompatível em %',target.signature;
    end if;
    changed:=replace(original,target.before_sql,target.after_sql);
    execute changed;
  end loop;
end;
$migration$;

do $$
begin
  if (select count(*) from booking.homologation_owner_grant)<>1
    or (select count(*) from booking.admin_users where active)<>2
    or exists (select 1 from booking.clinic_settings where booking_enabled or not test_environment)
    or has_table_privilege('authenticated','booking.homologation_owner_grant','SELECT')
    or has_function_privilege('anon','booking_api.admin_context()','EXECUTE')
    or has_function_privilege('service_role','booking.homologation_owner()','EXECUTE') then
    raise exception 'V25.10.2: verificação de integridade falhou';
  end if;
end;
$$;

insert into supabase_migrations.schema_migrations(version,name)
values('20261215000200','icon_homologation_owner');
notify pgrst,'reload schema';
commit;

select 'V25.10.2 instalada' as resultado,
  (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select count(*) from booking.homologation_owner_grant) as proprietarios_autorizados,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_fechado;
