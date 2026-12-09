-- Recovery and writes share the V12 availability lock. A recovered missing command is sealed
-- before the browser is allowed to start a new operation.
create table booking.admin_closed_attempts (
  actor_id uuid not null references auth.users(id) on delete cascade,
  key uuid not null,
  expires_at timestamptz not null,
  primary key (actor_id, key)
);
alter table booking.admin_closed_attempts enable row level security;
revoke all on booking.admin_closed_attempts from public, anon, authenticated, service_role;

create function booking.agenda_operation_permission(p_operation text)
returns text language sql immutable set search_path = '' as $$
  select case p_operation when 'create' then 'agenda.create' when 'confirm' then 'agenda.confirm'
    when 'cancel' then 'agenda.cancel' when 'move' then 'agenda.reschedule'
    when 'block' then 'agenda.blocks' when 'unblock' then 'agenda.unblock' end;
$$;
revoke all on function booking.agenda_operation_permission(text) from public, anon, authenticated, service_role;

alter function booking_api.admin_agenda_command(uuid,jsonb) set schema booking;
alter function booking.admin_agenda_command(uuid,jsonb) rename to agenda_command_v134;
revoke all on function booking.agenda_command_v134(uuid,jsonb) from public, anon, authenticated, service_role;

create function booking_api.admin_agenda_command(p_key uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  permission text := booking.agenda_operation_permission(p_payload->>'op');
begin
  if p_key is null or permission is null then
    raise exception using errcode='BK005', message='invalid_command';
  end if;
  perform booking.agenda_scope(permission);
  perform pg_advisory_xact_lock(1212,1);
  if exists (select 1 from booking.admin_closed_attempts a where a.actor_id=auth.uid() and a.key=p_key) then
    raise exception using errcode='BK018', message='closed_attempt';
  end if;
  return booking.agenda_command_v134(p_key,p_payload);
end;
$$;

create function booking_api.admin_agenda_recover(p_key uuid, p_operation text, p_started_at timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  permission text := booking.agenda_operation_permission(p_operation);
  actor uuid := auth.uid();
  record booking.admin_agenda_commands;
  retention interval;
begin
  if p_key is null or permission is null or p_started_at is null or not isfinite(p_started_at) then
    raise exception using errcode='BK005', message='invalid_recovery';
  end if;
  perform booking.agenda_scope(permission);
  perform pg_advisory_xact_lock(1212,1);
  perform 1 from booking.admin_users u where u.user_id=actor for share;
  perform booking.agenda_scope(permission);
  retention := make_interval(hours => (booking.test_clinic()).idempotency_hours);
  select * into record from booking.admin_agenda_commands a where a.actor_id=actor and a.key=p_key;
  if found and record.expires_at > clock_timestamp() then
    if record.result->>'operation' is distinct from p_operation then
      raise exception using errcode='BK004', message='idempotency_conflict';
    end if;
    perform booking.agenda_scope(permission,record.professional_id);
    return jsonb_build_object('state','committed','result',record.result);
  end if;
  if p_started_at < clock_timestamp() - retention + interval '5 minutes'
    or p_started_at > clock_timestamp() + interval '5 minutes' then
    return jsonb_build_object('state','unknown');
  end if;
  delete from booking.admin_closed_attempts a where a.actor_id=actor and a.expires_at <= clock_timestamp();
  insert into booking.admin_closed_attempts(actor_id,key,expires_at)
  values(actor,p_key,clock_timestamp()+retention+interval '1 day') on conflict do nothing;
  return jsonb_build_object('state','closed');
end;
$$;

create function booking_api.admin_audit_history(p_kind text default 'agenda', p_operation text default '',
  p_reference text default '', p_page integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  context jsonb := booking_api.admin_context();
begin
  if not coalesce((context->'permissoes') ? 'admin.audit',false) then
    raise exception using errcode='42501', message='admin_access_denied';
  end if;
  if p_kind is null or p_kind not in ('agenda','acesso') or p_page is null or p_page not between 0 and 199
    or length(coalesce(p_reference,''))>12 or (p_reference<>'' and p_reference !~ '^[0-9a-f]{8,12}$')
    or (p_operation<>'' and booking.agenda_operation_permission(p_operation) is null) then
    raise exception using errcode='BK005',message='invalid_audit_filter';
  end if;
  return (
    with matches as (
      select a.id, a.created_at, a.action, a.outcome,
        left(replace(a.actor_id::text,'-',''),8) as author,
        a.agenda_details->>'operacao' as operation, a.agenda_details->>'via' as interaction,
        left(replace(a.agenda_details->>'atendimento','-',''),12) as reference
      from booking.audit_logs a
      where ((p_kind='agenda' and a.agenda_details is not null) or (p_kind='acesso' and a.action='admin.access'))
        and (coalesce(p_operation,'')='' or a.agenda_details->>'operacao'=p_operation)
        and (coalesce(p_reference,'')='' or starts_with(replace(a.agenda_details->>'atendimento','-',''),p_reference))
      order by a.created_at desc, a.id desc
      offset p_page*30 limit 31
    ), page as (
      select * from matches order by created_at desc,id desc limit 30
    )
    select jsonb_build_object('more',(select count(*) from matches)>30,
      'rows',coalesce((select jsonb_agg(jsonb_build_object('key',left(replace(p.id::text,'-',''),12),
        'date',p.created_at,'action',p.action,'operation',p.operation,'author',p.author,
        'via',p.interaction,'reference',p.reference,'outcome',coalesce(p.outcome,'registrado'))
          order by p.created_at desc,p.id desc) from page p),'[]'::jsonb))
  );
end;
$$;

revoke all on function booking_api.admin_agenda_command(uuid,jsonb),
  booking_api.admin_agenda_recover(uuid,text,timestamptz), booking_api.admin_audit_history(text,text,text,integer)
  from public, anon, authenticated, service_role;
grant execute on function booking_api.admin_agenda_command(uuid,jsonb),
  booking_api.admin_agenda_recover(uuid,text,timestamptz), booking_api.admin_audit_history(text,text,text,integer)
  to authenticated;
