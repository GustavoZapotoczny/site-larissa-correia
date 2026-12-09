create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
create schema booking;
create schema booking_api;

revoke all on schema booking, booking_api from public, anon, authenticated, service_role;
grant usage on schema booking_api to service_role;
alter default privileges in schema booking revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges in schema booking_api revoke execute on functions from public, anon, authenticated, service_role;

create type booking.appointment_status as enum (
  'solicitado', 'confirmado', 'recusado', 'cancelado', 'expirado', 'remarcado', 'concluido', 'nao-compareceu'
);
create type booking.admin_role as enum ('proprietario', 'recepcao', 'profissional', 'operador');

create table booking.clinic_settings (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(display_name) between 1 and 120),
  timezone text not null default 'America/Sao_Paulo' check (timezone = 'America/Sao_Paulo'),
  booking_enabled boolean not null default false,
  test_environment boolean not null default false,
  minimum_notice_minutes integer not null check (minimum_notice_minutes between 0 and 10080),
  maximum_days integer not null check (maximum_days between 1 and 120),
  slot_step_minutes integer not null check (slot_step_minutes between 10 and 60),
  pending_occupies boolean not null default true check (pending_occupies),
  privacy_notice_version text not null check (privacy_notice_version ~ '^[a-zA-Z0-9._-]{1,48}$'),
  idempotency_hours integer not null check (idempotency_hours between 1 and 720),
  contact_retention_days integer check (contact_retention_days > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index clinic_settings_singleton on booking.clinic_settings ((true));

create table booking.professionals (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (length(display_name) between 1 and 120),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table booking.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  display_name text not null check (length(display_name) between 1 and 120),
  treatment_slug text check (treatment_slug is null or (length(treatment_slug) <= 80 and treatment_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')),
  duration_minutes integer not null check (duration_minutes between 10 and 240),
  before_minutes integer not null default 0 check (before_minutes between 0 and 120),
  after_minutes integer not null default 0 check (after_minutes between 0 and 120),
  active boolean not null default false,
  online boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index services_online_treatment on booking.services (treatment_slug) where active and online;

create table booking.professional_services (
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  service_id uuid not null references booking.services(id) on delete restrict,
  primary key (professional_id, service_id)
);
create index professional_services_by_service on booking.professional_services (service_id, professional_id);

create table booking.working_hours (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  weekday integer not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  effective_dates daterange not null check (not isempty(effective_dates)),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (opens_at < closes_at and extract(second from opens_at) = 0 and extract(second from closes_at) = 0)
);
create index working_hours_lookup on booking.working_hours (professional_id, weekday) where active;

create table booking.schedule_blocks (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid references booking.professionals(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  occupied tstzrange generated always as (tstzrange(starts_at, ends_at, '[)')) stored,
  kind text not null check (kind in ('feriado', 'folga', 'ferias', 'indisponibilidade')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at)
);
create index schedule_blocks_occupied on booking.schedule_blocks using gist (occupied) where active;
create index schedule_blocks_by_professional on booking.schedule_blocks (professional_id) where professional_id is not null;

create table booking.patients (
  id uuid primary key default gen_random_uuid(),
  full_name text,
  phone text,
  email text,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (anonymized_at is null and full_name is not null and char_length(full_name) between 5 and 100
      and phone is not null and phone ~ '^\+55[1-9][0-9]{9,10}$'
      and (email is null or (length(email) <= 180 and strpos(email, '@') > 1)))
    or (anonymized_at is not null and full_name is null and phone is null and email is null)
  )
);

create table booking.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references booking.patients(id) on delete restrict,
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  service_id uuid not null references booking.services(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  occupied tstzrange not null,
  status booking.appointment_status not null default 'solicitado',
  protocol text not null unique check (protocol ~ '^TST-[A-F0-9]{32}$'),
  source text not null check (source in ('web-teste', 'remarcacao-teste', 'seed-teste')),
  privacy_notice_version text not null check (privacy_notice_version ~ '^[a-zA-Z0-9._-]{1,48}$'),
  rescheduled_from uuid unique references booking.appointments(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at),
  check (not isempty(occupied) and not lower_inf(occupied) and not upper_inf(occupied)
    and isfinite(lower(occupied)) and isfinite(upper(occupied)) and lower_inc(occupied) and not upper_inc(occupied)
    and occupied @> tstzrange(starts_at, ends_at, '[)')),
  exclude using gist (professional_id extensions.gist_uuid_ops with =, occupied with &&)
    where (status in ('solicitado', 'confirmado'))
);
create index appointments_by_patient on booking.appointments (patient_id);
create index appointments_by_service on booking.appointments (service_id);
create index appointments_by_date on booking.appointments (starts_at, professional_id);
create index appointments_by_status on booking.appointments (status, starts_at);

create table booking.appointment_events (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references booking.appointments(id) on delete restrict,
  previous_status booking.appointment_status,
  next_status booking.appointment_status not null,
  actor_id uuid,
  event_type text not null check (event_type in ('criado', 'status', 'remarcacao')),
  created_at timestamptz not null default now()
);
create index appointment_events_history on booking.appointment_events (appointment_id, created_at);

create table booking.admin_users (
  user_id uuid primary key references auth.users(id) on delete restrict,
  role booking.admin_role not null,
  active boolean not null default false,
  professional_id uuid references booking.professionals(id) on delete restrict,
  permissions text[] not null default '{}'
    check (permissions <@ array['agenda.read', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (role <> 'profissional' or professional_id is not null)
);

create table booking.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  action text not null check (action in ('agenda.status', 'agenda.reschedule', 'agenda.blocks', 'patients.anonymize')),
  subject_id uuid not null,
  created_at timestamptz not null default now()
);
create index audit_logs_history on booking.audit_logs (created_at);
create index audit_logs_by_subject on booking.audit_logs (subject_id, created_at);

create table booking.idempotency_keys (
  key_digest text primary key check (key_digest ~ '^[0-9a-f]{64}$'),
  request_digest text not null check (request_digest ~ '^[0-9a-f]{64}$'),
  appointment_id uuid not null unique references booking.appointments(id) on delete restrict,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index idempotency_keys_expiration on booking.idempotency_keys (expires_at);

create table booking.rate_limits (
  scope text not null check (scope in ('catalog', 'availability', 'requests')),
  subject_digest text not null check (subject_digest ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  attempts integer not null check (attempts > 0),
  primary key (scope, subject_digest, window_start)
);
create index rate_limits_expiration on booking.rate_limits (window_start);

create function booking.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;

do $$
declare
  name text;
begin
  foreach name in array array[
    'clinic_settings', 'professionals', 'services', 'professional_services', 'working_hours',
    'schedule_blocks', 'patients', 'appointments', 'appointment_events', 'admin_users',
    'audit_logs', 'idempotency_keys', 'rate_limits'
  ] loop
    execute format('alter table booking.%I enable row level security', name);
  end loop;
  foreach name in array array[
    'clinic_settings', 'professionals', 'services', 'working_hours', 'schedule_blocks',
    'patients', 'appointments', 'admin_users'
  ] loop
    execute format('create trigger touch_updated_at before update on booking.%I for each row execute function booking.touch_updated_at()', name);
  end loop;
end;
$$;

revoke all on all tables in schema booking from public, anon, authenticated, service_role;
revoke all on all functions in schema booking from public, anon, authenticated, service_role;
