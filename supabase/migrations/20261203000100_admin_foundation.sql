-- Extend the existing membership and audit contracts without exposing booking tables.
alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize',
  'admin.access', 'admin.settings', 'admin.audit', 'admin.finance',
  'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.support', 'admin.plan.intelligence'
]);
alter table booking.admin_users add constraint admin_finance_separation
  check (role <> 'operador' or not (permissions @> array['admin.finance', 'agenda.read']));

alter table booking.audit_logs drop constraint audit_logs_action_check;
alter table booking.audit_logs add constraint audit_logs_action_check check (action in
  ('agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize', 'admin.access'));
alter table booking.audit_logs add column correlation_id uuid;
alter table booking.audit_logs add column outcome text check (outcome in ('permitido'));
alter table booking.audit_logs add column session_digest bytea;
alter table booking.audit_logs add constraint audit_foundation_access_check check (
  (action = 'admin.access' and correlation_id is not null and outcome is not distinct from 'permitido'
    and session_digest is not null and octet_length(session_digest) = 32)
  or (action <> 'admin.access' and session_digest is null)
);
create unique index audit_login_once on booking.audit_logs (actor_id, session_digest) where action = 'admin.access';

create function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  claims jsonb := auth.jwt();
  session_id text := claims ->> 'session_id';
  member booking.admin_users;
  profile text;
  allowed text[];
begin
  if actor is null or (claims ->> 'aal') is null or session_id is null
    or session_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not exists (select 1 from booking.clinic_settings c where c.test_environment) then
    return null;
  end if;
  if not exists (
    select 1 from auth.sessions s where s.id = session_id::uuid and s.user_id = actor
      and (s.not_after is null or s.not_after > statement_timestamp())
  ) then
    return null;
  end if;
  select * into member from booking.admin_users u
    where u.user_id = actor and u.active and 'admin.access' = any(u.permissions);
  if not found then return null; end if;

  case member.role
    when 'proprietario' then
      profile := 'administrador';
      allowed := array['admin.settings', 'admin.audit', 'admin.finance', 'agenda.read',
        'admin.plan.operations', 'admin.plan.support', 'admin.plan.intelligence'];
    when 'recepcao' then
      profile := 'recepcao';
      allowed := array['admin.settings', 'agenda.read', 'admin.plan.operations'];
    when 'profissional' then
      if not exists (select 1 from booking.professionals p where p.id = member.professional_id and p.active) then
        return null;
      end if;
      profile := 'dentista';
      allowed := array['admin.settings', 'agenda.read', 'admin.plan.clinical', 'admin.plan.support'];
    when 'operador' then
      if not ('admin.finance' = any(member.permissions)) then return null; end if;
      profile := 'financeiro';
      allowed := array['admin.settings', 'admin.finance', 'admin.plan.intelligence'];
  end case;

  if claims ->> 'aal' = 'aal1' then return jsonb_build_object('estado', 'mfa'); end if;
  if claims ->> 'aal' <> 'aal2' then return null; end if;
  return jsonb_build_object(
    'estado', 'autorizado', 'perfil', profile,
    'profissionalId', case when profile = 'dentista' then member.professional_id end,
    'permissoes', coalesce((
      select jsonb_agg(permission order by permission) from unnest(allowed) as permission
      where permission = any(member.permissions)
    ), '[]'::jsonb)
  );
end;
$$;

create function booking_api.admin_register_access()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  context jsonb := booking_api.admin_context();
begin
  if (context ->> 'estado') is distinct from 'autorizado' then
    raise exception using errcode = '42501', message = 'admin_access_denied';
  end if;
  insert into booking.audit_logs (actor_id, subject_id, action, correlation_id, outcome, session_digest)
  values (actor, actor, 'admin.access', gen_random_uuid(), 'permitido',
    sha256(convert_to(auth.jwt() ->> 'session_id', 'UTF8')))
  on conflict (actor_id, session_digest) where action = 'admin.access' do nothing;
  return true;
end;
$$;

create function booking_api.admin_audit_recent()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  context jsonb := booking_api.admin_context();
begin
  if not coalesce((context -> 'permissoes') ? 'admin.audit', false) then
    raise exception using errcode = '42501', message = 'admin_access_denied';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'autor', a.actor_id, 'operacao', a.action,
      'resultado', coalesce(a.outcome, 'registrado'), 'data', a.created_at, 'correlacao', a.correlation_id
    ) order by a.created_at desc, a.id)
    from (select * from booking.audit_logs order by created_at desc, id limit 40) a
  ), '[]'::jsonb);
end;
$$;

grant usage on schema booking_api to authenticated;
revoke all on function booking_api.admin_context(), booking_api.admin_register_access(), booking_api.admin_audit_recent()
  from public, anon, authenticated, service_role;
grant execute on function booking_api.admin_context(), booking_api.admin_register_access(), booking_api.admin_audit_recent()
  to authenticated;
