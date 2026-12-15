-- V25.10.5. Instalação manual na homologação privada fictícia.
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant in share row exclusive mode;
lock table supabase_migrations.schema_migrations in share row exclusive mode;
select pg_advisory_xact_lock(1212,1);

do $$
begin
  if (select count(*) from supabase_migrations.schema_migrations)<>34
    or not exists(select 1 from supabase_migrations.schema_migrations where version='20261215000400')
    or (select count(*) from booking.homologation_owner_grant)<>1
    or (select count(*) from booking.clinic_settings)<>1
    or not exists(select 1 from booking.clinic_settings where test_environment and not booking_enabled) then
    raise exception 'V25.10.5: a instalação requer a homologação privada com 34 migrations e agendamento público fechado';
  end if;
end;
$$;

create table booking.admin_agenda_hours (
  id uuid primary key default gen_random_uuid(),
  professional_id uuid not null references booking.professionals(id) on delete restrict,
  weekday smallint check (weekday between 0 and 6),
  work_date date check (isfinite(work_date)),
  windows jsonb not null check (jsonb_typeof(windows)='array' and jsonb_array_length(windows)<=8),
  effective_from date not null,
  version uuid not null default gen_random_uuid(),
  check ((weekday is null)<>(work_date is null)),
  unique nulls not distinct (professional_id,weekday,work_date)
);
alter table booking.admin_agenda_hours enable row level security;
revoke all on booking.admin_agenda_hours from public,anon,authenticated,service_role;
create trigger lock_schedule before insert or update or delete on booking.admin_agenda_hours
for each statement execute function booking.lock_schedule();

-- Exceção da data, jornada administrativa semanal e jornada original, nessa ordem.
-- Uma lista vazia fecha o dia. Os dados de disponibilidade pública são independentes.
create function booking.admin_working_windows(p_date date,p_professional uuid)
returns table(professional_id uuid,opens_at time,closes_at time)
language sql stable set search_path='' as $$
  select p.id,h.opens_at,h.closes_at
  from booking.professionals p
  left join booking.admin_agenda_hours exact on exact.professional_id=p.id and exact.work_date=p_date
  left join booking.admin_agenda_hours weekly on weekly.professional_id=p.id
    and weekly.weekday=extract(dow from p_date) and weekly.effective_from<=p_date
  cross join lateral (
    select time '00:00'+make_interval(mins=>item.start),
      case when item."end"=1440 then time '24:00' else time '00:00'+make_interval(mins=>item."end") end
    from jsonb_to_recordset(coalesce(exact.windows,weekly.windows)) as item(start integer,"end" integer)
    union all
    select w.opens_at,w.closes_at from booking.working_hours w
    where exact.id is null and weekly.id is null and w.professional_id=p.id and w.active
      and w.weekday=extract(dow from p_date) and w.effective_dates @> p_date
  ) h(opens_at,closes_at)
  where p.active and (p_professional is null or p.id=p_professional)
$$;

create or replace function booking.admin_available_slots(
  service booking.services, clinic booking.clinic_settings, first_day date, last_day date,
  reference_time timestamptz, only_professional uuid default null, except_appointment uuid default null
)
returns table(day date,starts_at timestamptz,ends_at timestamptz,occupied tstzrange,professional_id uuid)
language sql stable set search_path='' as $$
  with days as (
    select d::date as day from generate_series(
      greatest(first_day,(reference_time at time zone clinic.timezone)::date)::timestamp,
      least(last_day,(reference_time at time zone clinic.timezone)::date+clinic.maximum_days)::timestamp,interval '1 day'
    ) d
  ), windows as (
    select d.day,w.professional_id,(d.day+w.opens_at) at time zone clinic.timezone as opens_at,
      (d.day+w.closes_at) at time zone clinic.timezone as closes_at
    from days d cross join lateral booking.admin_working_windows(d.day,only_professional) w
    join booking.professional_services ps on ps.professional_id=w.professional_id and ps.service_id=service.id
  ), candidates as (
    select w.day,w.professional_id,g.start_time,g.start_time+make_interval(mins=>service.duration_minutes) as finish_time,
      tstzrange(g.start_time-make_interval(mins=>service.before_minutes),
        g.start_time+make_interval(mins=>service.duration_minutes+service.after_minutes),'[)') as occupancy
    from windows w cross join lateral generate_series(w.opens_at,
      w.closes_at-make_interval(mins=>service.duration_minutes+service.after_minutes),
      make_interval(mins=>clinic.slot_step_minutes)) g(start_time)
    where g.start_time>=w.opens_at+make_interval(mins=>service.before_minutes)
      and g.start_time>=date_trunc('minute',reference_time)
  )
  select distinct c.day,c.start_time,c.finish_time,c.occupancy,c.professional_id from candidates c
  where not exists(select 1 from booking.schedule_blocks b where b.active and b.occupied && c.occupancy
    and (b.professional_id is null or b.professional_id=c.professional_id))
    and not exists(select 1 from booking.appointments a where a.professional_id=c.professional_id
      and a.status in ('solicitado','confirmado') and a.occupied && c.occupancy and a.id is distinct from except_appointment)
$$;

create function booking_api.admin_agenda_hours(p_professional uuid,p_target jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  clinic booking.clinic_settings := booking.admin_test_clinic();
  today date := (statement_timestamp() at time zone clinic.timezone)::date;
  picked_day date := (p_target->>'date')::date;
  picked_week smallint := (p_target->>'weekday')::smallint;
  rule booking.admin_agenda_hours;
  weekday_ref date;
  inherited jsonb;
begin
  perform booking.agenda_scope('admin.settings',p_professional);
  if p_professional is null or (picked_day is null)=(picked_week is null)
    or (picked_day is not null and picked_day not between today and today+clinic.maximum_days)
    or (picked_week is not null and picked_week not between 0 and 6) then
    raise exception using errcode='BK005',message='invalid_hours_target';
  end if;
  if not exists(select 1 from booking.professionals p where p.id=p_professional and p.active) then
    raise exception using errcode='BK016',message='inactive_professional';
  end if;
  select * into rule from booking.admin_agenda_hours a where a.professional_id=p_professional
    and a.weekday is not distinct from picked_week and a.work_date is not distinct from picked_day;
  weekday_ref := coalesce(picked_day,today+((picked_week-extract(dow from today)::int+7)%7));
  if picked_day is not null then
    select a.windows into inherited from booking.admin_agenda_hours a where a.professional_id=p_professional
      and a.weekday=extract(dow from picked_day) and a.effective_from<=picked_day;
  end if;
  if inherited is null then
    select coalesce(jsonb_agg(jsonb_build_object('start',extract(epoch from w.opens_at)::int/60,
      'end',extract(epoch from w.closes_at)::int/60) order by w.opens_at,w.closes_at),'[]') into inherited
    from (select distinct h.opens_at,h.closes_at from booking.working_hours h where h.professional_id=p_professional
      and h.active and h.weekday=extract(dow from weekday_ref) and h.effective_dates @> weekday_ref) w;
  end if;
  return jsonb_build_object('version',rule.version,'windows',coalesce(rule.windows,inherited));
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception using errcode='BK005',message='invalid_hours_target';
end;
$$;

create function booking.change_admin_agenda_hours(p_payload jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  clinic booking.clinic_settings := booking.admin_test_clinic();
  current_time_at timestamptz := clock_timestamp();
  today date := (current_time_at at time zone clinic.timezone)::date;
  profile_id uuid := (p_payload->>'professionalId')::uuid;
  target jsonb := p_payload->'target';
  picked_day date := (target->>'date')::date;
  picked_week smallint := (target->>'weekday')::smallint;
  edited jsonb := nullif(p_payload->'windows','null'::jsonb);
  prior booking.admin_agenda_hours;
  prior_version uuid := (p_payload->>'version')::uuid;
  protected_ids uuid[];
  window_row record;
  previous_end integer := -1;
  result_id uuid;
begin
  perform booking.agenda_scope('admin.settings',profile_id);
  if profile_id is null or not (p_payload ? 'version' and p_payload ? 'windows')
    or (picked_day is null)=(picked_week is null)
    or (picked_day is not null and picked_day not between today and today+clinic.maximum_days)
    or (picked_week is not null and picked_week not between 0 and 6) then
    raise exception using errcode='BK005',message='invalid_hours_target';
  end if;
  if not exists(select 1 from booking.professionals p where p.id=profile_id and p.active) then
    raise exception using errcode='BK016',message='inactive_professional';
  end if;
  if edited is not null then
    if jsonb_typeof(edited)<>'array' or jsonb_array_length(edited)>8 then
      raise exception using errcode='BK005',message='invalid_hours_windows';
    end if;
    for window_row in select * from jsonb_to_recordset(edited) as item(start integer,"end" integer) order by start loop
      if window_row.start is null or window_row."end" is null or window_row.start not between 0 and 1439
        or window_row."end" not between window_row.start+1 and 1440 or window_row.start<previous_end then
        raise exception using errcode='BK005',message='invalid_hours_windows';
      end if;
      previous_end := window_row."end";
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('start',start,'end',"end") order by start),'[]') into edited
    from jsonb_to_recordset(edited) as item(start integer,"end" integer);
  end if;
  select * into prior from booking.admin_agenda_hours a where a.professional_id=profile_id
    and a.weekday is not distinct from picked_week and a.work_date is not distinct from picked_day;
  if prior.version is distinct from prior_version then
    raise exception using errcode='BK010',message='stale_hours';
  end if;
  if edited is null and prior.id is null then
    raise exception using errcode='BK005',message='hours_not_configured';
  end if;

  -- O comando administrativo já detém o mesmo lock das reservas e bloqueios.
  select array_agg(a.id) into protected_ids
  from booking.appointments a cross join lateral (select (a.starts_at at time zone clinic.timezone)::date as day) d
  where a.professional_id=profile_id and a.status in ('solicitado','confirmado') and a.ends_at>=current_time_at
    and (d.day=picked_day or extract(dow from d.day)=picked_week)
    and exists(select 1 from booking.admin_working_windows(d.day,profile_id) w
      where tstzrange((d.day+w.opens_at) at time zone clinic.timezone,(d.day+w.closes_at) at time zone clinic.timezone,'[)') @> a.occupied);
  if edited is null then
    delete from booking.admin_agenda_hours where id=prior.id returning id into result_id;
  else
    insert into booking.admin_agenda_hours(professional_id,weekday,work_date,windows,effective_from)
      values(profile_id,picked_week,picked_day,edited,today)
      on conflict(professional_id,weekday,work_date) do update set
        windows=excluded.windows,effective_from=excluded.effective_from,version=gen_random_uuid()
      returning id into result_id;
  end if;
  if exists(select 1 from booking.appointments a
    cross join lateral (select (a.starts_at at time zone clinic.timezone)::date as day) d
    where a.id=any(protected_ids) and not exists(select 1 from booking.admin_working_windows(d.day,profile_id) w
      where tstzrange((d.day+w.opens_at) at time zone clinic.timezone,(d.day+w.closes_at) at time zone clinic.timezone,'[)') @> a.occupied)) then
    raise exception using errcode='BK023',message='hours_would_displace_booking';
  end if;

  insert into booking.audit_logs(actor_id,action,subject_id,correlation_id,outcome,agenda_details)
    values(auth.uid(),'agenda.blocks',result_id,gen_random_uuid(),'permitido',
      jsonb_build_object('operacao','hours-save','atendimento',result_id,'profissional',profile_id,
        'dia',picked_day,'diaSemana',picked_week,'jornadaAnterior',prior.windows,'jornada',edited));
  return jsonb_build_object('id',result_id,'operation','hours-save','status',case when edited is null then 'padrao' else 'vigente' end,
    'professionalId',profile_id);
end;
$$;

-- Reusa os recibos e a recuperação da Agenda sem alterar operações existentes.
do $$
declare
  patch record;
  source text;
begin
  for patch in select * from (values
    ('booking.agenda_operation_permission(text)', $old$select case p_operation when 'create'$old$,
      $new$select case p_operation when 'hours-save' then 'admin.settings' when 'create'$new$),
    ('booking_api.admin_agenda_command(uuid,jsonb)',
      $old$perform booking.agenda_scope(case when starts_with(op,'wait-') then 'waiting.read' else 'reception.read' end);$old$,
      $new$if op<>'hours-save' then
    perform booking.agenda_scope(case when starts_with(op,'wait-') then 'waiting.read' else 'reception.read' end);
  end if;$new$),
    ('booking_api.admin_agenda_command(uuid,jsonb)',
      $old$result:=case when starts_with(op,'wait-') then booking.change_waiting(p_payload) else booking.change_journey(p_payload) end;$old$,
      $new$result:=case when op='hours-save' then booking.change_admin_agenda_hours(p_payload)
    when starts_with(op,'wait-') then booking.change_waiting(p_payload) else booking.change_journey(p_payload) end;$new$),
    ('booking.agenda_read_v1341(date,date,uuid,text,text)',
      $old$join booking.working_hours w on w.active and w.weekday=extract(dow from d.day) and w.effective_dates @> d.day$old$,
      $new$cross join lateral booking.admin_working_windows(d.day,scoped) w$new$),
    ('booking.agenda_read_v1341(date,date,uuid,text,text)',
      $old$'events',items,$old$,
      $new$'events',items,'hoursThrough',local_now::date+(booking.admin_test_clinic()).maximum_days,$new$),
    ('booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)',
      $old$from booking.working_hours w where w.professional_id=professional
      and w.active and w.weekday=extract(dow from day) and w.effective_dates @> day
      and tstzrange$old$,
      $new$from booking.admin_working_windows(day,professional) w where tstzrange$new$)
  ) as patches(signature,original,replacement)
  loop
    source := pg_get_functiondef(to_regprocedure(patch.signature));
    if source is null or (length(source)-length(replace(source,patch.original,'')))<>length(patch.original) then
      raise exception 'V25.10.5: definição incompatível em %',patch.signature;
    end if;
    execute replace(source,patch.original,patch.replacement);
  end loop;
end;
$$;

revoke all on function booking.admin_working_windows(date,uuid),booking.change_admin_agenda_hours(jsonb),
  booking_api.admin_agenda_hours(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_agenda_hours(uuid,jsonb) to authenticated;
do $$
begin
  if not has_function_privilege('authenticated','booking_api.admin_agenda_hours(uuid,jsonb)','EXECUTE')
    or has_function_privilege('anon','booking_api.admin_agenda_hours(uuid,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','booking.change_admin_agenda_hours(jsonb)','EXECUTE')
    or has_table_privilege('authenticated','booking.admin_agenda_hours','SELECT')
    or not exists(select 1 from pg_class where oid='booking.admin_agenda_hours'::regclass and relrowsecurity) then
    raise exception 'V25.10.5: verificação de permissões falhou';
  end if;
end;
$$;

insert into supabase_migrations.schema_migrations(version,name) values('20261215000500','icon_admin_agenda_hours');
notify pgrst,'reload schema';
commit;

select 'V25.10.5 instalada' as resultado,
  (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_fechado;
