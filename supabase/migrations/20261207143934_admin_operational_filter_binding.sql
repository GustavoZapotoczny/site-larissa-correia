-- Disambiguates the exact public protocol parameter from stored columns.
create or replace function booking_api.admin_operational_read(p_module text, p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  permission text := case p_module when 'reception' then 'reception.read' when 'requests' then 'requests.read'
    when 'waiting' then 'waiting.read' when 'suggestions' then 'waiting.suggest' end;
  resource uuid := (p_filters->>'professional')::uuid;
  selected_service uuid := (p_filters->>'service')::uuid;
  selected_entry uuid := (p_filters->>'entry')::uuid;
  staff uuid;
  profile jsonb;
  zone constant text := 'America/Sao_Paulo';
  current_time_at timestamptz := statement_timestamp();
  today date := (current_time_at at time zone zone)::date;
  first_day date := coalesce((p_filters->>'from')::date,today);
  last_day date := coalesce((p_filters->>'through')::date,first_day);
  scheduled date := (p_filters->>'scheduled')::date;
  term text := coalesce(trim(p_filters->>'search'),'');
  searched_protocol text := coalesce(upper(trim(p_filters->>'protocol')),'');
  desired text := coalesce(p_filters->>'state','');
  origin_filter text := coalesce(p_filters->>'origin','');
  page int := coalesce((p_filters->>'page')::int,0);
  clinic booking.clinic_settings;
  metadata jsonb;
  records jsonb;
  metrics jsonb;
  has_more boolean := false;
begin
  if permission is null or p_filters is null or jsonb_typeof(p_filters)<>'object' or length(p_filters::text)>2048
    or not isfinite(first_day) or not isfinite(last_day)
    or first_day<date '2000-01-01' or last_day>date '2100-12-31'
    or last_day-first_day not between 0 and 92 or page not between 0 and 199
    or length(term)>80 or length(desired)>26 or origin_filter not in ('','web-teste')
    or (searched_protocol<>'' and searched_protocol !~ '^TST-[0-9A-F]{32}$')
    or (scheduled is not null and scheduled not between date '2000-01-01' and date '2100-12-31') then
    raise exception using errcode='BK005',message='invalid_operational_filter';
  end if;
  profile:=booking.agenda_scope(permission,resource);
  staff:=coalesce((profile->>'profissionalId')::uuid,resource);
  if p_module='suggestions' then perform booking.agenda_scope('waiting.read',resource); end if;

  select jsonb_build_object(
    'professionals',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name) order by p.display_name,p.id)
      from booking.professionals p where p.active and ((profile->>'profissionalId') is null or p.id=(profile->>'profissionalId')::uuid)),'[]'),
    'services',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.display_name,'duration',s.duration_minutes,
      'professionals',coalesce((select jsonb_agg(ps.professional_id order by ps.professional_id) from booking.professional_services ps
        join booking.professionals p on p.id=ps.professional_id and p.active where ps.service_id=s.id
        and ((profile->>'profissionalId') is null or p.id=(profile->>'profissionalId')::uuid)),'[]')) order by s.display_name,s.id)
      from booking.services s where s.active),'[]')) into metadata;

  if p_module in ('reception','requests') then
    with scoped as materialized (
      select a.lineage_id id, a.updated_at version, a.professional_id "professionalId",p.display_name professional,
        a.service_id "serviceId",a.starts_at "startsAt",a.ends_at "endsAt", lower(a.occupied) "reservedStart",upper(a.occupied) "reservedEnd",
        coalesce(c.full_name,'Contato anonimizado') title, s.display_name service,
        booking.journey_state(a,j) status, a.status::text "bookingStatus", root.source,
        case when p_module='requests' then root.protocol end protocol,'appointment' kind,root.created_at "receivedAt",
        a.rescheduled_from is not null rescheduled,
        booking.journey_times(j) journey,j.arrived_at,j.started_at,j.finished_at,j.left_at,
        case when p_module='requests' then (select min(h.created_at) from booking.audit_logs h
          where h.agenda_details->>'atendimento'=a.lineage_id::text and h.agenda_details->>'operacao'='confirm') end "confirmedAt"
      from booking.appointments a join booking.appointments root on root.id=a.lineage_id
      join booking.patients c on c.id=a.patient_id join booking.services s on s.id=a.service_id
      join booking.professionals p on p.id=a.professional_id
      left join booking.reception_journeys j on j.appointment_id=a.id
      where a.status<>'remarcado' and (staff is null or a.professional_id=staff)
        and (p_module='reception' and a.starts_at >= (first_day::timestamp at time zone zone)
            and a.starts_at < ((first_day+1)::timestamp at time zone zone)
          or p_module='requests' and root.source='web-teste' and
            (searched_protocol<>'' and root.protocol=searched_protocol or searched_protocol='' and
              root.created_at >= (first_day::timestamp at time zone zone)
              and root.created_at < ((last_day+1)::timestamp at time zone zone)))
        and (selected_service is null or a.service_id=selected_service)
        and (scheduled is null or a.starts_at >= (scheduled::timestamp at time zone zone)
          and a.starts_at < ((scheduled+1)::timestamp at time zone zone))
        and (term='' or strpos(lower(coalesce(c.full_name,'')),lower(term))>0)
    ), listed as (
      select * from scoped
      where desired='' or (p_module='reception' and status=desired) or (p_module='requests' and "bookingStatus"=desired)
      order by case when p_module='reception' then "startsAt" end,
        case when p_module='requests' then ("bookingStatus"='solicitado') end desc,
        "receivedAt" desc,id offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)-'arrived_at'-'started_at'-'finished_at'-'left_at') from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      (select jsonb_build_object('confirmed',count(*) filter(where status='confirmado'),
        'waiting',count(*) filter(where status='recepcao'),'inProgress',count(*) filter(where status='atendimento'),
        'completed',count(*) filter(where status='concluido'),'absent',count(*) filter(where status='nao-compareceu'),
        'departed',count(*) filter(where left_at is not null),'pending',count(*) filter(where "bookingStatus"='solicitado'),
        'requestsConfirmed',count(*) filter(where "bookingStatus" in ('confirmado','concluido','nao-compareceu')),
        'cancelled',count(*) filter(where "bookingStatus"='cancelado'),'rescheduled',count(*) filter(where rescheduled),
        'near',count(*) filter(where "bookingStatus"='solicitado' and "startsAt" between current_time_at and current_time_at+interval '24 hours'),
        'overdue',count(*) filter(where "bookingStatus"='solicitado' and "startsAt"<current_time_at),
        'arrivalLate',count(*) filter(where arrived_at>"startsAt"),
        'startLate',count(*) filter(where started_at>"startsAt"),
        'late',count(*) filter(where (status in ('recepcao','confirmado') and current_time_at>"startsAt")
          or arrived_at>"startsAt" or started_at>"startsAt"),
        'waitAlert',count(*) filter(where status='recepcao' and current_time_at>=arrived_at+interval '15 minutes'),
        'runningOver',count(*) filter(where status='atendimento' and current_time_at>"endsAt"),
        'averageWait',round(avg(extract(epoch from (started_at-arrived_at))/60)),
        'maxWait',round(max(extract(epoch from (current_time_at-arrived_at))/60) filter(where status='recepcao')),
        'averageDuration',round(avg(extract(epoch from (finished_at-started_at))/60)),
        'averageConfirmation',round(avg(extract(epoch from ("confirmedAt"-"receivedAt"))/60))
      ) from scoped)
      into records,has_more,metrics;
    return metadata || jsonb_build_object('today',today,'now',current_time_at,'rows',records,'metrics',metrics,'more',has_more);
  end if;

  if p_module='waiting' then
    with scoped as materialized (
      select w.id,w.updated_at version,coalesce(c.full_name,'Contato anonimizado') title,w.service_id "serviceId",
        s.display_name service,w.professional_id "professionalId",p.display_name professional,w.flexible,
        w.date_from "from",w.date_through "through",w.weekdays,to_char(w.time_from,'HH24:MI') "timeFrom",
        to_char(w.time_through,'HH24:MI') "timeThrough",w.priority,booking.waiting_state(w,today) status,
        w.created_at "createdAt",w.matched_at "matchedAt",w.close_reason reason,w.appointment_id "appointmentId",
        (select a.starts_at from booking.appointments a where a.lineage_id=w.appointment_id and a.status<>'remarcado') "appointmentStart"
      from booking.waiting_list w join booking.patients c on c.id=w.patient_id join booking.services s on s.id=w.service_id
      left join booking.professionals p on p.id=w.professional_id
      where (staff is null or w.professional_id=staff or w.flexible)
        and (selected_service is null or w.service_id=selected_service) and (term='' or strpos(lower(coalesce(c.full_name,'')),lower(term))>0)
        and (selected_entry is null or w.id=selected_entry)
    ), listed as (
      select * from scoped where desired='' or status=desired
      order by "createdAt" desc,id desc offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)) from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      (select jsonb_build_object('active',count(*) filter(where status='aguardando'),
        'matched',count(*) filter(where status='encaixado'),'cancelled',count(*) filter(where status='cancelado'),
        'closed',count(*) filter(where status='encerrado'),'expired',count(*) filter(where status='expirado'),
        'total',count(*)) from scoped) into records,has_more,metrics;
  else
    clinic:=booking.test_clinic();
    if last_day-first_day>13 then raise exception using errcode='BK005',message='invalid_suggestion_range'; end if;
    with candidates as materialized (
      select w from booking.waiting_list w join booking.patients c on c.id=w.patient_id and c.anonymized_at is null
      where w.status='aguardando' and w.date_from<=last_day and w.date_through>=greatest(first_day,today)
        and (selected_entry is null or w.id=selected_entry)
        and (selected_service is null or w.service_id=selected_service)
        and (staff is null or w.flexible or w.professional_id=staff)
    ), services as (
      select distinct (w).service_id id from candidates
    ), slots as materialized (
      select s.id,s.display_name,s.duration_minutes,s.before_minutes,s.after_minutes,a.*
      from services v join booking.services s on s.id=v.id and s.active cross join lateral
        booking.available_slots(s,clinic,first_day,last_day,current_time_at,staff) a
    ), matched as (
      select (w).id,(w).updated_at version,c.full_name title,s.id "serviceId",s.display_name service,
        s.professional_id "professionalId",p.display_name professional,s.day date,s.starts_at "startsAt",s.ends_at "endsAt",
        to_char(s.starts_at at time zone zone,'HH24:MI') time,
        s.duration_minutes duration,s.before_minutes before,s.after_minutes after,(w).created_at "createdAt",
        coalesce((w).professional_id=s.professional_id,false) preferred,(w).flexible,
        (w).priority
      from candidates join slots s on s.id=(w).service_id and booking.waiting_fits(w,s.day,s.starts_at,s.ends_at,s.professional_id)
      join booking.patients c on c.id=(w).patient_id join booking.professionals p on p.id=s.professional_id
    ), listed as (
      select * from matched order by preferred desc,priority desc,"createdAt",id,"startsAt","professionalId" offset page*30 limit 31
    )
    select coalesce((select jsonb_agg(to_jsonb(r)) from (select * from listed limit 30) r),'[]'),
      (select count(*)>30 from listed),
      jsonb_build_object('suggestions',(select count(*) from matched)) into records,has_more,metrics;
  end if;
  return metadata || jsonb_build_object('today',today,'now',current_time_at,'rows',records,'metrics',metrics,'more',has_more);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  raise exception using errcode='BK005',message='invalid_operational_filter';
end;
$$;

