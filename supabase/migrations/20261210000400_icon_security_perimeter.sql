-- PostgreSQL grants EXECUTE to PUBLIC at the role level by default. A schema-level
-- REVOKE alone cannot subtract that default. Apply this to the migration owner.
alter default privileges revoke execute on functions from public, anon, authenticated, service_role;
alter default privileges in schema booking, booking_api revoke execute on functions from public, anon, authenticated, service_role;

revoke execute on all functions in schema booking from public, anon, authenticated, service_role;

-- These entry points use an authenticated AAL2 session. Preserve that explicit
-- grant before removing the inherited grant. Booking gateways keep their existing ACLs.
grant execute on function
  booking_api.admin_clinical_access(uuid), booking_api.admin_clinical_list(text),
  booking_api.admin_clinical_read(uuid), booking_api.admin_clinical_subject(uuid),
  booking_api.admin_clinical_write(uuid, uuid, jsonb), booking_api.admin_document_read(uuid, integer, boolean),
  booking_api.admin_document_write(uuid, jsonb), booking_api.admin_documents_encounters(text, text, uuid),
  booking_api.admin_documents_list(jsonb), booking_api.admin_treatment_query(jsonb),
  booking_api.admin_treatment_write(uuid, jsonb)
to authenticated;

revoke execute on all functions in schema booking_api from public, anon;

create or replace function booking_api.admin_context() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  scope jsonb:=booking.admin_context_v22();
  allowed text[];
begin
  if exists(select 1 from booking.portal_members m where m.user_id=auth.uid()) then return null; end if;
  if scope->>'estado' is distinct from 'autorizado' then return scope; end if;
  allowed:=case scope->>'perfil'
    when 'administrador' then array['portal.identity','portal.requests','portal.publish','intelligence.read','intelligence.manage']
    when 'recepcao' then array['portal.identity','portal.requests','portal.publish','intelligence.read']
    when 'dentista' then array['portal.publish','intelligence.read']
    when 'financeiro' then array['portal.publish','intelligence.read']
    else array[]::text[] end;
  return jsonb_set(scope,'{permissoes}',scope->'permissoes'||coalesce((
    select jsonb_agg(g order by g) from booking.admin_users u cross join unnest(allowed) g
    where u.user_id=auth.uid() and g=any(u.permissions)
  ),'[]'::jsonb));
end;
$$;

create or replace function booking.intelligence_scope(p_manage boolean default false) returns jsonb
language plpgsql stable set search_path='' as $$
declare
  scope jsonb:=booking_api.admin_context();
begin
  if scope->>'estado' is distinct from 'autorizado'
    or not (scope->'permissoes' ? 'intelligence.read')
    or (p_manage and not (scope->'permissoes' ? 'intelligence.manage')) then
    raise exception using errcode='42501',message='intelligence_denied';
  end if;
  -- Keep the V24 fingerprint based on the underlying data permissions, so
  -- existing history remains accessible to its original authorized owner.
  return jsonb_set(scope,'{permissoes}',(scope->'permissoes')-array['intelligence.read','intelligence.manage']);
end;
$$;

create function booking_api.clinic_instance() returns uuid
language sql stable security definer set search_path='' as $$
  select id from booking.clinic_settings where test_environment
$$;

revoke all on function booking_api.clinic_instance() from public, anon, authenticated, service_role;
grant execute on function booking_api.clinic_instance() to service_role;
notify pgrst,'reload schema';
