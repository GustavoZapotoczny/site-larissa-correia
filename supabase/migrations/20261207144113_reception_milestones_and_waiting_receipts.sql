-- A journey awaiting its start has no end. NULL is intentional for every pending milestone.
alter table booking.reception_journeys drop constraint reception_journeys_check1;
alter table booking.reception_journeys add constraint reception_finish_after_start
  check (finished_at is null or (isfinite(finished_at) and started_at is not null and finished_at>=started_at));

-- Waiting preferences are clinic-scoped. A confirmed match still binds the receipt to a professional.
alter table booking.admin_agenda_commands alter column professional_id drop not null;
alter table booking.admin_agenda_commands add constraint admin_command_resource_required
  check (professional_id is not null or coalesce(result->>'operation','') in ('wait-create','wait-update','wait-cancel','wait-close'));
