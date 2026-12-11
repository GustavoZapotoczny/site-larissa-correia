-- Resolve general evaluation through the same unique public service slug as booking.
create or replace function booking.intelligence_snapshot(p_scope jsonb,p_query jsonb) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  section_name text:=p_query->>'section';
  selected text:=p_query->>'metric';
  window_name text:=p_query->>'period';
  regime_name text:=p_query->>'regime';
  all_sources text[]:=booking.intelligence_sources(p_scope);
  selected_sources text[];
  scope_staff uuid:=(p_scope->>'profissionalId')::uuid;
  s text;
  canonical jsonb;
  facts jsonb:='[]'::jsonb;
  slim jsonb;
  available jsonb:='[]'::jsonb;
  range_date date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
  clinic booking.clinic_settings;
  availability_day date;
  svc booking.services;
begin
  if jsonb_typeof(p_query) is distinct from 'object' or length(p_query::text)>600 or exists(
    select 1 from jsonb_object_keys(p_query) k where k not in ('section','metric','period','regime','from','to'))
    or section_name is null or window_name is null or window_name not in ('month','previous','quarter','year','custom')
    or regime_name is null or regime_name not in ('accrual','cash') then
    raise exception using errcode='BK005',message='intelligence_invalid_query';
  end if;
  if section_name='executive' then
    selected_sources:=all_sources;
  elsif section_name=any(all_sources) then
    selected_sources:=array[section_name];
  else raise exception using errcode='42501',message='intelligence_source_denied'; end if;
  if cardinality(selected_sources)=0 then raise exception using errcode='42501',message='intelligence_source_denied'; end if;
  if selected is not null and not (selected=any(booking.intelligence_keys(section_name))
    or (selected='availability' and section_name='operations') or (selected='goals' and section_name='executive')) then
    raise exception using errcode='BK005',message='intelligence_invalid_metric';
  end if;
  if window_name='custom' and ((p_query->>'from') is null or (p_query->>'to') is null
    or (p_query->>'to')::date-(p_query->>'from')::date not between 0 and 365) then
    raise exception using errcode='BK005',message='intelligence_invalid_period';
  end if;
  foreach s in array selected_sources loop
    canonical:=booking_api.admin_bi_query(jsonb_build_object('op','report','section',s,'summary',true,'regime',regime_name,
      'period',case when window_name='previous' then 'month' else window_name end,
      'anchor',case when window_name='previous' then (date_trunc('month',range_date)::date-1) else range_date end,
      'from',case when window_name='custom' then p_query->>'from' end,'to',case when window_name='custom' then p_query->>'to' end));
    slim:=jsonb_build_object('section',s,'from',canonical->'from','to',canonical->'to',
      'previousFrom',canonical->'previousFrom','previousTo',canonical->'previousTo',
      'metrics',booking.intelligence_metrics(canonical->'metrics',booking.intelligence_keys(s)),
      'previous',booking.intelligence_metrics(canonical->'previous',booking.intelligence_keys(s)),
      'goals',coalesce((select jsonb_agg(jsonb_build_object('month',x->>'month','key',x->>'key','target',(x->>'target')::int))
        from jsonb_array_elements(canonical->'goals') x where x->>'key'=any(booking.intelligence_keys(s))),'[]'));
    facts:=facts||jsonb_build_array(slim);
  end loop;
  if selected='availability' then
    clinic:=booking.test_clinic();
    availability_day:=(statement_timestamp() at time zone clinic.timezone)::date;
    begin
      svc:=booking.online_service('avaliacao-geral');
    exception when sqlstate 'BK002' then
      -- An unconfigured or unavailable public service contributes no slots.
      svc:=null;
    end;
    if svc.id is not null then
      select coalesce(jsonb_agg(jsonb_build_object('day',v.day,'times',v.times) order by v.day),'[]') into available
      from (select a.day,jsonb_agg(distinct to_char(a.starts_at at time zone clinic.timezone,'HH24:MI')
        order by to_char(a.starts_at at time zone clinic.timezone,'HH24:MI')) times
        from booking.available_slots(svc,clinic,availability_day,availability_day+6,statement_timestamp(),scope_staff) a group by a.day) v;
    end if;
  end if;
  return jsonb_build_object('sections',facts,'availability',available,'updated',statement_timestamp());
exception when data_exception then raise exception using errcode='BK005',message='intelligence_invalid_query';
end;
$$;
