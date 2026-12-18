-- Candidato de preparação. Aplicação exclusiva em banco descartável vazio nesta etapa.
-- Instalado sem operadora, clínica ou configuração ativa.
begin;
set local search_path = '';
set local lock_timeout = '5s';

lock table supabase_migrations.schema_migrations, auth.users, booking.clinic_settings,
  booking.admin_users, booking.professionals, booking.services, booking.patients,
  booking.appointments, booking.portal_members, booking.audit_logs in share row exclusive mode;

do $$
begin
  if (select count(*) from supabase_migrations.schema_migrations) <> 30
    or not exists (select from supabase_migrations.schema_migrations where version = '20261215000100')
    or to_regclass('booking.homologation_owner_grant') is not null
    or exists (select from auth.users)
    or exists (select from booking.clinic_settings)
    or exists (select from booking.admin_users)
    or exists (select from booking.professionals)
    or exists (select from booking.services)
    or exists (select from booking.patients)
    or exists (select from booking.appointments)
    or exists (select from booking.portal_members)
    or exists (select from booking.audit_logs)
  then
    raise exception 'O candidato exige a base versionada inicial, vazia e separada da homologação.';
  end if;
end;
$$;

alter table booking.clinic_settings add constraint private_operations_closed_public
  check (not test_environment and not booking_enabled);
alter table booking.portal_members add constraint private_operations_closed_portal check (false);

create table booking.private_operations (
  singleton boolean primary key default true check (singleton),
  clinic_id uuid not null references booking.clinic_settings(id),
  operator_id uuid not null references booking.admin_users(user_id),
  professional_id uuid not null references booking.professionals(id),
  issuer text not null check (
    issuer ~ '^https://[a-z0-9]{20}\.supabase\.co/auth/v1$'
    and issuer <> 'https://iqthqceiwjhxgdhbbroi.supabase.co/auth/v1'
  ),
  enabled boolean not null default false
);
alter table booking.private_operations enable row level security;
revoke all on booking.private_operations from public, anon, authenticated, service_role;

-- A operadora usa o escopo de recepção da clínica única. O vínculo profissional
-- continua registrado separadamente e não concede acesso clínico.
create or replace function booking_api.admin_context()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  claims jsonb := auth.jwt();
  session_id text := claims->>'session_id';
  permissions text[];
  grace_minutes integer;
  epoch_now numeric := extract(epoch from statement_timestamp());
begin
  if actor is null or claims->>'role' is distinct from 'authenticated'
    or session_id is null or session_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then return null; end if;

  select m.permissions, c.no_show_grace_minutes into permissions, grace_minutes
  from booking.private_operations cfg
  join booking.clinic_settings c on c.id = cfg.clinic_id and not c.test_environment and not c.booking_enabled
  join booking.professionals p on p.id = cfg.professional_id and p.active
  join booking.admin_users m on m.user_id = cfg.operator_id and m.active
    and m.role = 'recepcao' and m.professional_id = p.id
  join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= statement_timestamp())
  join auth.sessions s on s.id = session_id::uuid and s.user_id = u.id
    and (s.not_after is null or s.not_after > statement_timestamp())
  where cfg.enabled and cfg.operator_id = actor and cfg.issuer = claims->>'iss'
    and m.permissions @> array['admin.access','agenda.read']
    and m.permissions <@ array['admin.access','agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.reschedule',
      'reception.read','reception.arrive','reception.start','reception.finish','reception.leave',
      'patients.read','patients.write','patients.link']
    and not exists (select from booking.professionals other where other.id <> p.id)
    and not exists (select from booking.portal_members);
  if not found then return null; end if;
  if claims->>'aal' = 'aal1' then return jsonb_build_object('estado','mfa'); end if;
  if claims->>'aal' is distinct from 'aal2' or jsonb_typeof(claims->'amr') is distinct from 'array' then
    return null;
  end if;
  if not exists (
    select from jsonb_array_elements(claims->'amr') a
    where a->>'method' in ('totp','mfa/totp') and jsonb_typeof(a->'timestamp') = 'number'
      and case when a->>'timestamp' ~ '^[1-9][0-9]{8,11}$' then
        (a->>'timestamp')::numeric > epoch_now - 3600 and (a->>'timestamp')::numeric <= epoch_now + 5
      else false end
  ) then return null; end if;

  return jsonb_build_object('estado','autorizado','perfil','recepcao','profissionalId',null,
    'permissoes',array_remove(permissions,'admin.access'),'noShowGraceMinutes',grace_minutes);
end;
$$;

-- Criar consulta com contato novo também grava um cadastro de paciente.
alter function booking_api.admin_agenda_command(uuid, jsonb) set schema booking;
alter function booking.admin_agenda_command(uuid, jsonb) rename to private_operations_agenda_command;
create function booking_api.admin_agenda_command(p_key uuid, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_payload->>'op' = 'create' and not (p_payload ? 'patientId') then
    perform booking.agenda_scope('patients.write');
  end if;
  return booking.private_operations_agenda_command(p_key, p_payload);
end;
$$;

-- Adaptador interno das RPCs legadas. O guard público booking.test_clinic permanece fechado.
create or replace function booking.admin_test_clinic() returns booking.clinic_settings
language plpgsql stable set search_path = '' as $$
declare
  clinic booking.clinic_settings;
begin
  if (booking_api.admin_context()->>'estado') is distinct from 'autorizado' then
    raise exception using errcode = '42501', message = 'private_operations_denied';
  end if;
  select c.* into strict clinic from booking.clinic_settings c
    join booking.private_operations cfg on cfg.clinic_id = c.id
    where cfg.enabled and not c.test_environment and not c.booking_enabled;
  return clinic;
end;
$$;

-- Permissões por operação continuam nas funções existentes. As demais RPCs
-- ficam indisponíveis também para chamadas diretas à API do Supabase.
revoke execute on all functions in schema booking, booking_api from public, anon, authenticated, service_role;
revoke usage on schema booking_api from public, anon, service_role;
grant execute on function booking_api.admin_context(), booking_api.admin_register_access(),
  booking_api.admin_agenda_read(date, date, uuid, text, text),
  booking_api.admin_agenda_availability(uuid, uuid, date, uuid),
  booking_api.admin_agenda_command(uuid, jsonb), booking_api.admin_agenda_recover(uuid, text, timestamptz),
  booking_api.admin_operational_read(text, jsonb), booking_api.admin_operational_history(text, uuid),
  booking_api.admin_patient_list(text, text, integer), booking_api.admin_patient_profile(uuid),
  booking_api.admin_patient_save(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
