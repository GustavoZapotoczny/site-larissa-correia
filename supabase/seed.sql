-- Fixtures for a freshly reset local test instance.
do $$
begin
  if exists (select 1 from booking.clinic_settings) then
    raise exception 'Seed requires an empty local agenda';
  end if;
end
$$;

insert into booking.clinic_settings (
  display_name, booking_enabled, test_environment, minimum_notice_minutes, maximum_days,
  slot_step_minutes, privacy_notice_version, idempotency_hours
) values ('ICON Smile Clinic — base fictícia', true, true, 120, 60, 15, 'v12-teste-1', 24);

insert into booking.professionals (id, display_name, active) values
  ('10000000-0000-4000-8000-000000000001', 'Recurso fictício A', true),
  ('10000000-0000-4000-8000-000000000002', 'Recurso fictício B', true),
  ('10000000-0000-4000-8000-000000000003', 'Recurso fictício inativo', false);

insert into booking.services (
  id, slug, display_name, treatment_slug, duration_minutes, before_minutes, after_minutes, active, online
) values
  ('20000000-0000-4000-8000-000000000001', 'avaliacao-geral', 'Avaliação geral · teste', null, 30, 0, 0, true, true),
  ('20000000-0000-4000-8000-000000000002', 'clareamento-dental', 'Avaliação para clareamento · teste', 'clareamento-dental', 45, 15, 15, true, true),
  ('20000000-0000-4000-8000-000000000003', 'outros-cuidados', 'Outros cuidados · teste', null, 30, 0, 0, true, true),
  ('20000000-0000-4000-8000-000000000004', 'atendimento-inativo', 'Motivo fictício inativo', null, 60, 15, 0, false, false);

insert into booking.professional_services (professional_id, service_id) values
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000004');

insert into booking.working_hours (professional_id, weekday, opens_at, closes_at, effective_dates, active)
select p.id, d.weekday, w.opens_at, w.closes_at, daterange(current_date - 30, null, '[)'), true
from booking.professionals as p
cross join generate_series(1, 5) as d(weekday)
cross join (values (time '09:00', time '12:00'), (time '14:00', time '17:00')) as w(opens_at, closes_at)
where p.active;

with monday as (
  select date_trunc('week', statement_timestamp() at time zone 'America/Sao_Paulo')::date + 14 as day
)
insert into booking.schedule_blocks (professional_id, starts_at, ends_at, kind)
select null, (day + 1)::timestamp at time zone 'America/Sao_Paulo',
  (day + 2)::timestamp at time zone 'America/Sao_Paulo', 'feriado' from monday
union all
select '10000000-0000-4000-8000-000000000001'::uuid, (day + 2 + time '14:00') at time zone 'America/Sao_Paulo',
  (day + 2 + time '16:00') at time zone 'America/Sao_Paulo', 'indisponibilidade' from monday;

with contact as (
  insert into booking.patients (full_name, phone, email)
  values ('Pessoa Fictícia', '+5510000000000', 'pessoa@example.invalid') returning id
), instant as (
  select (date_trunc('week', statement_timestamp() at time zone 'America/Sao_Paulo')::date + 14 + time '10:00')
    at time zone 'America/Sao_Paulo' as starts_at
)
insert into booking.appointments (patient_id, professional_id, service_id, starts_at, ends_at, occupied, protocol, source, privacy_notice_version)
select contact.id, '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  starts_at, starts_at + interval '30 minutes', tstzrange(starts_at, starts_at + interval '30 minutes', '[)'),
  booking.test_protocol(), 'seed-teste', 'v12-teste-1'
from contact, instant;

-- Administrative fixture. It intentionally does not enter the public catalog.
insert into booking.services(id,slug,display_name,duration_minutes,active,online)
values ('20000000-0000-4000-8000-000000000090','sessao-estendida-teste','Sessão estendida · 90 min',90,true,false);

insert into booking.professional_services(professional_id,service_id)
values ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000090'),
       ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000090');
