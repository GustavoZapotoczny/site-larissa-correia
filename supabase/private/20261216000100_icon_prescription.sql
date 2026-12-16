-- V25.11.1 • somente homologação privada
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant, supabase_migrations.schema_migrations in share row exclusive mode;
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>36
 or not exists(select from supabase_migrations.schema_migrations where version='20261215000600')
 or (select count(*) from booking.clinic_settings)<>1
 or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 or (select count(*) from booking.homologation_owner_grant)<>1 then
   raise exception 'V25.11.1 requer homologação privada fechada com 36 migrations';
 end if;
end$$;

create function booking.rx_items_valid(category text, items jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
 if category is null or category not in ('simple','antimicrobial') or jsonb_typeof(items) is distinct from 'array' then return false; end if;
 if jsonb_array_length(items) not between 1 and 16 then return false; end if;
 for item in select value from jsonb_array_elements(items) loop
   if not booking.clinical_content_valid(item,array['category','name','dcb','strength','presentation','instructions','route','duration','quantity','unit','guidance'],400)
   or item->>'category' is distinct from category
   or exists(select from jsonb_each_text(item-'guidance') where value !~ '[^[:space:]]')
   or item->>'quantity' !~ '^[1-9][0-9]{0,5}$'
   or (category='simple' and concat_ws(' ',item->>'dcb',item->>'name') ~* '(cilina|ciclina|micina|floxacino|metronidazol|cefalexina|ceftriaxona|sulfametoxazol|trimetoprima|clavulanato)')
   then return false; end if;
 end loop;
 return true;
end$$;

alter function booking.document_payload_valid(text,jsonb) rename to document_payload_before_rx;
create function booking.document_payload_valid(p_kind text,p_content jsonb) returns boolean language sql immutable set search_path='' as $$
 select case when p_kind='prescription' then coalesce(
   booking.clinical_content_valid(p_content-'medications'-'reviewed',array['category','address','age','sex','cro','office','phone','notes'],2000)
   and p_content->'reviewed'='true'::jsonb
   and length(btrim(p_content->>'address')) between 5 and 300
   and length(btrim(p_content->>'office')) between 5 and 300
   and p_content->>'cro' ~ '^[A-Z]{2}-[1-9][0-9]{0,7}$'
   and p_content->>'phone' ~ '^[0-9]{10,11}$'
   and p_content->>'age' ~ '^(0|[1-9][0-9]?|1[01][0-9]|120)$'
   and p_content->>'sex' in ('F','M','NI')
   and (p_content->>'category'='simple' or p_content->>'sex'<>'NI')
   and booking.rx_items_valid(p_content->>'category',p_content->'medications'),false)
 else booking.document_payload_before_rx(p_kind,p_content) end;
$$;

-- Inclusive rascunhos legados. Cancelamento e leitura histórica permanecem disponíveis.
create function booking.guard_rx() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='prescription' and new.state<>'cancelled' and not booking.document_payload_valid(new.kind,new.content) then
   raise exception using errcode='BK005',message='review_prescription';
 end if;
 return new;
end$$;
create trigger rx_review before insert or update on booking.clinical_documents for each row execute function booking.guard_rx();

create table booking.rx_library (
 actor uuid not null references auth.users, id uuid not null, version integer not null check(version>0),
 operation uuid not null, model jsonb not null, created_at timestamptz not null default now(),
 primary key(actor,id,version), unique(actor,operation)
);
alter table booking.rx_library enable row level security;
revoke all on booking.rx_library from public,anon,authenticated,service_role;
create trigger rx_immutable before update or delete on booking.rx_library for each row execute function booking.clinical_immutable();

create function booking_api.admin_rx(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 ctx jsonb; uid uuid:=auth.uid(); op text:=p_data->>'op'; target uuid:=(p_data->>'id')::uuid;
 k uuid:=(p_data->>'key')::uuid; m jsonb:=p_data->'model'; prev booking.rx_library; a booking.appointments;
begin
 perform 1 from booking.admin_users where user_id=uid for share;
 ctx:=booking_api.admin_context();
 if uid is null or not booking.document_permitted(ctx,'prescription',(ctx->>'profissionalId')::uuid,'documents.write')
   or not (ctx->'permissoes' ? 'clinical.read') or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 then raise insufficient_privilege; end if;
 if op in ('appointment','document') then
   select * into a from booking.appointments where id=case when op='appointment' then target else
     (select appointment_id from booking.clinical_documents where id=target and kind='prescription') end;
   if not found or not booking.document_permitted(ctx,'prescription',a.professional_id,'documents.write') then raise insufficient_privilege; end if;
   perform booking.clinical_scope('clinical.read',a.patient_id);
   return (select jsonb_build_object('patient',p.full_name,'professional',f.display_name,'address',p.address,
     'age',extract(year from age((now() at time zone 'America/Sao_Paulo')::date,p.birth_date)),
     'allergies',(select content->'allergies' from booking.clinical_anamneses where patient_id=p.id
       and professional_id=f.id order by version desc limit 1))
     from booking.patients p, booking.professionals f where p.id=a.patient_id and p.anonymized_at is null and f.id=a.professional_id and f.active);
 elsif op='save' then
   if target is null or k is null or jsonb_typeof(m) is distinct from 'object' or octet_length(m::text)>44000
     or m-array['name','category','medications','favorite','archived']<>'{}'::jsonb
     or jsonb_typeof(m->'name') is distinct from 'string' or length(btrim(m->>'name')) not between 1 and 100
     or jsonb_typeof(m->'favorite') is distinct from 'boolean' or jsonb_typeof(m->'archived') is distinct from 'boolean'
     or not booking.rx_items_valid(m->>'category',m->'medications') then raise exception using errcode='BK005'; end if;
   perform pg_advisory_xact_lock(25111,hashtext(uid::text));
   select * into prev from booking.rx_library where actor=uid and operation=k;
   if found then
     if prev.id<>target or prev.model<>m or prev.version-1 is distinct from (p_data->>'version')::integer then raise exception using errcode='BK004'; end if;
   else
     select * into prev from booking.rx_library where actor=uid and id=target order by version desc limit 1;
     if coalesce(prev.version,0) is distinct from (p_data->>'version')::integer then raise exception using errcode='BK010'; end if;
     insert into booking.rx_library(actor,id,version,operation,model) values(uid,target,coalesce(prev.version,0)+1,k,m);
   end if;
 elsif op is distinct from 'list' then raise exception using errcode='BK005'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version,'model',model,'date',created_at,'actor',actor)
   order by created_at desc,version desc),'[]') from booking.rx_library where actor=uid);
end$$;
revoke all on function booking.rx_items_valid(text,jsonb),booking.document_payload_valid(text,jsonb),booking.guard_rx(),booking_api.admin_rx(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_rx(jsonb) to authenticated;
insert into supabase_migrations.schema_migrations(version,name) values('20261216000100','icon_prescription');
do $$
begin
 if not (select relrowsecurity from pg_class where oid='booking.rx_library'::regclass)
 or has_function_privilege('anon','booking_api.admin_rx(jsonb)','execute')
 or has_table_privilege('authenticated','booking.rx_library','select')
 or (select count(*) from supabase_migrations.schema_migrations)<>37 then raise exception 'Instalação incompleta'; end if;
end$$;
notify pgrst,'reload schema';
commit;
select 'V25.11.1 instalada',(select count(*) from supabase_migrations.schema_migrations),(select not booking_enabled from booking.clinic_settings);
