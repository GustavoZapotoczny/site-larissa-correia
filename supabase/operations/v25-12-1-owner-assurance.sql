-- Execute o arquivo inteiro no SQL Editor do projeto icon-private-homologacao (iqthqceiwjhxgdhbbroi).
-- Preencha email_proprietario somente no editor do Supabase, com o e-mail da sua conta autenticada.
-- Para desfazer, altere somente modo para 'reverter' e execute o mesmo arquivo inteiro.
begin;
set local search_path = '';
set local lock_timeout = '5s';
lock table booking.clinic_settings, booking.homologation_owner_grant, supabase_migrations.schema_migrations,
  booking.admin_users, booking.pharma_curators in share row exclusive mode;

do $operation$
declare
  modo constant text := 'ativar';
  email_proprietario constant text := lower(btrim('PREENCHA_EMAIL_DO_PROPRIETARIO'));
  proprietario uuid;
  escopo booking.homologation_owner_grant;
  permissoes_base text[];
  permissoes_homologacao text[] := booking.homologation_permissions();
  curadoria_anterior boolean;
  apresentacao_id uuid;
  ultima_versao booking.rx_library;
  modelo constant jsonb := '{
    "name":"ICON Simulax 25121 · SOMENTE HOMOLOGAÇÃO",
    "category":"simple", "favorite":true, "archived":false,
    "medications":[{
      "category":"simple", "name":"ICON Simulax 25121 · FICTÍCIO", "dcb":"Componente simulado 25121",
      "strength":"Concentração simulada", "presentation":"Forma simulada", "route":"Via simulada",
      "unit":"Unidade fictícia", "quantity":"2", "duration":"1 Dias",
      "instructions":"Exercício de homologação. Não administrar.",
      "guidance":"Produto inexistente. Somente para pesquisa e preenchimento de teste."
    }]
  }';
begin
  if modo not in ('ativar','reverter') then
    raise exception 'Modo inválido. Use ativar ou reverter.';
  end if;
  if strpos(email_proprietario,'@') = 0 then
    raise exception 'Informe o e-mail da conta proprietária antes de executar.';
  end if;

  if (select count(*) from supabase_migrations.schema_migrations) <> 40
    or not exists (select from supabase_migrations.schema_migrations
                   where version = '20261217000200' and name = 'icon_personal_patterns')
    -- A preparação da Private Edition tem identificadores distintos no Supabase e na fixture local.
    or not exists (select from supabase_migrations.schema_migrations where (version, name) in (
                     ('20261211200340', 'private_edition_hosted_fixture_and_restrictions'),
                     ('20261214235900', 'private_edition')))
    or (select count(*) from booking.clinic_settings) <> 1
    or not exists (select from booking.clinic_settings where test_environment and not booking_enabled)
    or (select count(*) from booking.homologation_owner_grant) <> 1
    or strpos(pg_get_functiondef('booking.homologation_owner()'::regprocedure),
              '''https://iqthqceiwjhxgdhbbroi.supabase.co/auth/v1''') = 0
    or not exists (select from pg_constraint where conrelid = 'booking.admin_users'::regclass
                   and conname = 'private_edition_grants' and convalidated)
    or not exists (select from pg_constraint where conrelid = 'booking.portal_members'::regclass
                   and conname = 'private_edition_portal_disabled' and convalidated and pg_get_constraintdef(oid) = 'CHECK (false)')
    or exists (select from booking.portal_members)
  then
    raise exception 'Esperada a instalação privada de homologação, fechada, com a migration 40.';
  end if;

  if (select count(*) from pg_class where relnamespace = 'booking'::regnamespace and relrowsecurity
      and relname in ('homologation_owner_grant','pharma_curators','pharma_forms','rx_library')) <> 4
    or exists (select from unnest(array['anon','authenticated','service_role']) r
      cross join unnest(array['booking.homologation_owner_grant','booking.pharma_curators','booking.pharma_forms','booking.rx_library']) t
      where has_table_privilege(r,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
    or has_function_privilege('anon','booking_api.admin_pharma(jsonb)','EXECUTE')
    or has_function_privilege('authenticated','booking.pharma_39(jsonb)','EXECUTE')
    or not has_function_privilege('authenticated','booking_api.admin_pharma(jsonb)','EXECUTE')
    or not has_function_privilege('authenticated','booking_api.admin_rx(jsonb)','EXECUTE')
  then
    raise exception 'Proteções do ICON Pharma divergentes da instalação esperada.';
  end if;

  if (select count(*) from auth.users where lower(email) = email_proprietario) <> 1 then
    raise exception 'A conta do proprietário deve existir uma única vez em Authentication.';
  end if;
  select id into proprietario from auth.users where lower(email) = email_proprietario
    and email_confirmed_at is not null and (banned_until is null or banned_until <= now()) for share;
  select * into strict escopo from booking.homologation_owner_grant;
  select permissions into permissoes_base from booking.admin_users
    where user_id = proprietario and active and role = 'proprietario' and professional_id is null;
  if proprietario is distinct from escopo.owner_id
    or not coalesce('admin.access' = any(permissoes_base),false)
    or (select count(*) from booking.admin_users where active and role = 'proprietario') <> 1
    or not exists (select from booking.clinic_settings where id = escopo.clinic_id)
    or not exists (select from booking.professionals where id = escopo.professional_id and active)
    or not coalesce(permissoes_homologacao @> array['clinical.read','documents.clinical','documents.write','documents.finalize'],false)
  then
    raise exception 'Identidade ou concessão existente de homologação divergente.';
  end if;

  perform pg_advisory_xact_lock(25111,hashtext(proprietario::text));
  if modo = 'ativar' then
    if to_regclass('booking.pharma_owner_assurance_log') is not null then
      raise exception 'A concessão já foi registrada. Consulte a auditoria antes de repetir.';
    end if;
    create table booking.pharma_owner_assurance_log (
      action text primary key check (action in ('ativar','reverter')),
      owner_id uuid not null,
      clinic_id uuid not null,
      fixture_id uuid not null,
      previous_curator boolean not null,
      base_permissions text[] not null,
      acted_by_db_role name not null default session_user,
      acted_at timestamptz not null default statement_timestamp()
    );
    alter table booking.pharma_owner_assurance_log enable row level security;
    revoke all on booking.pharma_owner_assurance_log from public, anon, authenticated, service_role;
    create trigger immutable before update or delete on booking.pharma_owner_assurance_log
      for each row execute function booking.clinical_immutable();

    curadoria_anterior := exists (select from booking.pharma_curators where actor = proprietario);
    insert into booking.pharma_curators(actor) values (proprietario) on conflict do nothing;

    if not coalesce(booking.rx_library_valid(modelo->>'category',modelo->'medications'),false) then
      raise exception 'A apresentação fictícia não passou pela validação da biblioteca.';
    end if;
    apresentacao_id := gen_random_uuid();
    insert into booking.rx_library(actor,id,version,operation,model)
      values (proprietario,apresentacao_id,1,gen_random_uuid(),modelo);
  else
    if to_regclass('booking.pharma_owner_assurance_log') is null then
      raise exception 'A concessão a reverter ainda não foi registrada.';
    end if;
    if exists (select from booking.pharma_owner_assurance_log where action = 'reverter') then
      raise exception 'A reversão já foi registrada.';
    end if;
    select fixture_id, previous_curator into strict apresentacao_id, curadoria_anterior
    from booking.pharma_owner_assurance_log
    where action = 'ativar' and owner_id = proprietario and clinic_id = escopo.clinic_id;

    if not curadoria_anterior then
      delete from booking.pharma_curators where actor = proprietario;
    end if;
    select * into strict ultima_versao from booking.rx_library
    where actor = proprietario and id = apresentacao_id order by version desc limit 1;
    if ultima_versao.model->'archived' = 'false'::jsonb then
      insert into booking.rx_library(actor,id,version,operation,model)
        values (proprietario,apresentacao_id,ultima_versao.version+1,gen_random_uuid(),
                ultima_versao.model || '{"archived":true}'::jsonb);
    end if;
  end if;

  insert into booking.pharma_owner_assurance_log(action,owner_id,clinic_id,fixture_id,previous_curator,base_permissions)
    values (modo,proprietario,escopo.clinic_id,apresentacao_id,curadoria_anterior,permissoes_base);
end;
$operation$;
commit;

select l.action as operacao, (select count(*) from supabase_migrations.schema_migrations) as migrations,
  (select not booking_enabled from booking.clinic_settings) as agendamento_publico_bloqueado,
  l.previous_curator as curadoria_antes_da_ativacao,
  exists (select from booking.pharma_curators c where c.actor = l.owner_id) as curadoria_atual,
  (select (r.model->>'archived')::boolean from booking.rx_library r
   where r.actor = l.owner_id and r.id = l.fixture_id order by r.version desc limit 1) as simulacao_arquivada,
  l.base_permissions as permissoes_cadastrais
from booking.pharma_owner_assurance_log l order by l.acted_at desc limit 1;
