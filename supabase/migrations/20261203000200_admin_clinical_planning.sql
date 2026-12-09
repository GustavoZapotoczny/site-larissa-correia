-- Planning grants only. Clinical data access and issuance have no contract in this phase.
alter table booking.admin_users drop constraint admin_users_permissions_check;
alter table booking.admin_users add constraint admin_users_permissions_check check (permissions <@ array[
  'agenda.read', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize',
  'admin.access', 'admin.settings', 'admin.audit', 'admin.finance',
  'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence'
]);

-- Existing active local members inherit planning only within their authorized role.
update booking.admin_users
set permissions = array(select distinct permission from unnest(permissions || array['admin.plan.clinical', 'admin.plan.documents']) permission order by permission)
where active and role = 'proprietario' and 'admin.access' = any(permissions)
  and exists (select 1 from booking.clinic_settings where test_environment);

update booking.admin_users u
set permissions = array(select distinct permission from unnest(u.permissions || array['admin.plan.documents']) permission order by permission)
where u.active and u.role = 'profissional' and u.permissions @> array['admin.access','admin.plan.clinical']
  and exists (select 1 from booking.professionals p where p.id = u.professional_id and p.active)
  and exists (select 1 from booking.clinic_settings where test_environment);

create or replace function booking_api.admin_context()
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
        'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence'];
    when 'recepcao' then
      profile := 'recepcao';
      allowed := array['admin.settings', 'agenda.read', 'admin.plan.operations'];
    when 'profissional' then
      if not exists (select 1 from booking.professionals p where p.id = member.professional_id and p.active) then
        return null;
      end if;
      profile := 'dentista';
      allowed := array['admin.settings', 'agenda.read', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support'];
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
