-- Derive completed visits from the reception journey as well as legacy booking status.
-- Keep booking status as the source for occupied time and cancellations.
create or replace function booking.bi_operations(p_scope jsonb,p_from date,p_to date,p_staff uuid,p_details boolean)
returns jsonb language sql stable set search_path='' as $$
  with dates as (
    select p_from::timestamp at time zone 'America/Sao_Paulo' since,
      (p_to+1)::timestamp at time zone 'America/Sao_Paulo' until
  ), window_entries as (
    select w.professional_id,
      tstzrange((d.day+w.opens_at) at time zone 'America/Sao_Paulo',(d.day+w.closes_at) at time zone 'America/Sao_Paulo','[)') slot
    from generate_series(0,p_to-p_from) n
    cross join lateral (select p_from+n as day) d
    join booking.working_hours w on w.active and w.effective_dates @> d.day and w.weekday=extract(dow from d.day)
    where p_staff is null or p_staff=w.professional_id
  ), windows as (
    select professional_id,range_agg(slot) offered from window_entries group by professional_id
  ), a as materialized (
    select a.id,a.professional_id,a.patient_id,a.status,a.occupied,
      booking.journey_state(a,j)='concluido' as completed,
      j.arrived_at,j.started_at,j.finished_at,a.starts_at
    from booking.appointments a cross join dates d
    left join booking.reception_journeys j on j.appointment_id=a.id
    where a.starts_at>=d.since and a.starts_at<d.until and a.status<>'remarcado'
      and (p_staff is null or a.professional_id=p_staff)
  ), slots as (
    select professional_id,range_agg(occupied) as booked from a
    where status in ('solicitado','confirmado','concluido','nao-compareceu') group by professional_id
  ), occupancy as (
    select coalesce(w.professional_id,s.professional_id) professional_id,
      booking.bi_minutes(w.offered) configured,booking.bi_minutes(w.offered-coalesce(b.blocks,'{}')) usable,
      booking.bi_minutes(s.booked*tstzmultirange(tstzrange(d.since,d.until,'[)'))) reserved,
      booking.bi_minutes((w.offered-coalesce(b.blocks,'{}'))*s.booked) occupied
    from windows w full join slots s on s.professional_id=w.professional_id cross join dates d
    left join lateral (
      select range_agg(sb.occupied) blocks from booking.schedule_blocks sb
      where w.professional_id is not null and sb.active and (sb.professional_id is null or sb.professional_id=w.professional_id)
        and sb.occupied && tstzrange(d.since,d.until,'[)')
    ) b on true
  ), activity as (
    select count(*) visits,count(*) filter(where completed) completed,
      count(*) filter(where status='nao-compareceu') absences,count(*) filter(where status='cancelado') cancelled,
      count(*) filter(where completed or status='nao-compareceu') decided,
      count(distinct patient_id) filter(where completed) attended,
      round(avg(extract(epoch from (started_at-arrived_at))/60) filter(where completed),2) wait,
      round(avg(extract(epoch from (finished_at-started_at))/60) filter(where completed),2) duration,
      sum(extract(epoch from(finished_at-started_at))/60) filter(where completed) actual
    from a
  ), enrolled as (
    select count(*) population,count(*) filter(where p.created_at>=d.since) new_count
    from booking.patients p cross join dates d where p_staff is null and p.anonymized_at is null and p.created_at<d.until
  ), repeat_visits as (
    select count(*) filter(where v.total>=2) recurrent,
      count(*) filter(where exists(
        select 1 from booking.appointments h
        left join booking.reception_journeys j on j.appointment_id=h.id
        where h.patient_id=v.patient_id and h.starts_at<d.since
          and (p_staff is null or h.professional_id=p_staff) and booking.journey_state(h,j)='concluido'
      )) returning_count
    from (select patient_id,count(*) total from a where completed group by patient_id) v cross join dates d
  ), clinical as (
    select count(*) records from booking.clinical_record_versions cv join booking.clinical_records r on r.id=cv.record_id cross join dates d
    where p_scope->'permissoes' ? 'clinical.read' and p_scope->>'perfil'='dentista' and r.professional_id=p_staff
      and cv.operation='finalize' and cv.created_at>=d.since and cv.created_at<d.until
  ), total_slots as (
    select coalesce(sum(configured),0) configured,coalesce(sum(usable),0) usable,
      coalesce(sum(reserved),0) reserved,coalesce(sum(occupied),0) occupied from occupancy
  )
  select jsonb_build_object(
    'metrics',jsonb_build_object(
      'newPatients',booking.bi_value(n.new_count,n.population>0,p_staff is null),
      'seenPatients',booking.bi_value(a.attended,a.visits>0),
      'recurrent',booking.bi_value(r.recurrent,a.attended>0),
      'returning',booking.bi_value(r.returning_count,a.attended>0),
      'completed',booking.bi_value(a.completed,a.visits>0),
      'noShow',booking.bi_value(a.absences,a.visits>0),
      'cancelled',booking.bi_value(a.cancelled,a.visits>0),
      'attendance',booking.bi_value(round(100*a.completed::numeric/nullif(a.decided,0),2),a.visits>0),
      'configured',booking.bi_value(round(t.configured,2),t.configured>0),
      'usable',booking.bi_value(round(t.usable,2),t.configured>0),
      'reserved',booking.bi_value(round(t.reserved,2),a.visits>0 or t.configured>0),
      'occupation',booking.bi_value(round(100*t.occupied/nullif(t.usable,0),2),a.visits>0 or t.configured>0),
      'actual',booking.bi_value(round(a.actual,2),a.actual is not null),
      'wait',booking.bi_value(a.wait,a.wait is not null),
      'duration',booking.bi_value(a.duration,a.duration is not null),
      'clinicalFinal',booking.bi_value(cl.records,cl.records>0,p_scope->>'perfil'='dentista' and p_scope->'permissoes' ? 'clinical.read')
    ),
    'details',case when p_details then coalesce((
      select jsonb_agg(jsonb_build_object('id',p.id,'label',p.display_name,'group','professional','metrics',jsonb_build_object(
        'completed',booking.bi_value(m.completed,m.visits>0),'noShow',booking.bi_value(m.absences,m.visits>0),
        'wait',booking.bi_value(m.wait,m.wait is not null),'duration',booking.bi_value(m.duration,m.duration is not null),
        'configured',booking.bi_value(round(o.configured,2),o.configured>0),
        'occupation',booking.bi_value(round(100*o.occupied/nullif(o.usable,0),2),o.configured>0 or m.visits>0)
      )) order by p.display_name,p.id)
      from booking.professionals p left join occupancy o on o.professional_id=p.id
      cross join lateral (
        select count(*) visits,count(*) filter(where x.completed) completed,
          count(*) filter(where x.status='nao-compareceu') absences,
          round(avg(extract(epoch from(x.started_at-x.arrived_at))/60) filter(where x.completed),2) wait,
          round(avg(extract(epoch from(x.finished_at-x.started_at))/60) filter(where x.completed),2) duration
        from a x where x.professional_id=p.id
      ) m
      where (p_staff is null or p_staff=p.id) and (o.professional_id is not null or m.visits>0)
    ),'[]') else '[]'::jsonb end
  ) from activity a,enrolled n,repeat_visits r,total_slots t,clinical cl;
$$;
