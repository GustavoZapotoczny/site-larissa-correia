-- V25.11.2 • somente homologação privada
begin;
set local search_path='';
lock table booking.clinic_settings, booking.homologation_owner_grant, supabase_migrations.schema_migrations in share row exclusive mode;
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>37
 or not exists(select from supabase_migrations.schema_migrations where version='20261216000100')
 or (select count(*) from booking.clinic_settings)<>1
 or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 or (select count(*) from booking.homologation_owner_grant)<>1 then
   raise exception 'V25.11.2 requer homologação privada fechada com 37 migrations';
 end if;
end$$;


-- Uma ficha por autor e por profissional atendente. Versões somente por inserção.
create table booking.rx_profiles (
 actor uuid not null references auth.users, professional uuid not null references booking.professionals,
 version integer not null check (version>0), operation uuid not null,
 office text not null, phone text not null, cro text not null, created_at timestamptz not null default now(),
 primary key(actor,professional,version), unique(actor,operation)
);
alter table booking.rx_profiles enable row level security;
revoke all on booking.rx_profiles from public,anon,authenticated,service_role;
create trigger rx_profiles_immutable before update or delete on booking.rx_profiles
 for each row execute function booking.clinical_immutable();

-- Só um medicamento individual pode ficar sem padrão. A validação de emissão da 37 não muda.
create function booking.rx_library_valid(category text,items jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb:=items->0;
begin
 if jsonb_typeof(items) is distinct from 'array' then return false; end if;
 if jsonb_array_length(items)<>1 then return booking.rx_items_valid(category,items); end if;
 return coalesce(category in ('simple','antimicrobial','controlled')
   and booking.clinical_content_valid(item,array['category','name','dcb','strength','presentation','instructions','route','duration','quantity','unit','guidance'],400)
   and item->>'category'=category and item->>'quantity' ~ '^([1-9][0-9]{0,5})?$'
   and item->>'name' ~ '[^[:space:]]' and item->>'dcb' ~ '[^[:space:]]'
   and item->>'strength' ~ '[^[:space:]]' and item->>'presentation' ~ '[^[:space:]]',false);
end$$;
revoke all on function booking.rx_library_valid(text,jsonb) from public,anon,authenticated,service_role;

create or replace function booking_api.admin_rx(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 ctx jsonb; uid uuid:=auth.uid(); op text:=p_data->>'op'; target uuid:=(p_data->>'id')::uuid;
 k uuid:=(p_data->>'key')::uuid; m jsonb:=p_data->'model'; prev booking.rx_library; a booking.appointments;
 cmd jsonb:=p_data->'command'; prefs jsonb:=cmd->'preferences'; c jsonb:=cmd->'content';
 doc uuid; staff uuid; prior boolean; entry record;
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
     'profile',(select jsonb_build_object('version',version,'office',office,'cro',cro,'phone',phone)
       from booking.rx_profiles where actor=uid and professional=f.id order by version desc limit 1),
     'age',extract(year from age((now() at time zone 'America/Sao_Paulo')::date,p.birth_date)),
     'allergies',(select content->'allergies' from booking.clinical_anamneses where patient_id=p.id
       and professional_id=f.id order by version desc limit 1))
     from booking.patients p, booking.professionals f where p.id=a.patient_id and p.anonymized_at is null and f.id=a.professional_id and f.active);
 elsif op='draft' then
   -- Leitura do recibo sob o mesmo lock da escrita original. A chave protege também as preferências.
   if (cmd->>'op' in ('create','revise','replace')) is not true
     or jsonb_typeof(prefs->'items') is distinct from 'array'
     or jsonb_typeof(c->'medications') is distinct from 'array'
     or jsonb_array_length(prefs->'items')<>jsonb_array_length(c->'medications')
     or exists(select from jsonb_array_elements_text(prefs->'items') x where x is null or x not in ('skip','save','favorite'))
   then raise exception using errcode='BK005'; end if;
   perform pg_advisory_xact_lock(1501,hashtext(uid::text));
   prior:=exists(select from booking.clinical_commands where actor_id=uid and key=k and expires_at>now());
   doc:=booking_api.admin_document_write(k,cmd);
   select professional_id into strict staff from booking.clinical_documents where id=doc and kind='prescription';
   if prior then return to_jsonb(doc); end if;
   if prefs ? 'profileVersion' then
     if (prefs->>'profileVersion')::integer is distinct from
       (select coalesce(max(version),0) from booking.rx_profiles where actor=uid and professional=staff)
     then raise exception using errcode='BK010'; end if;
     insert into booking.rx_profiles(actor,professional,version,operation,office,cro,phone)
       values(uid,staff,(prefs->>'profileVersion')::integer+1,k,c->>'office',c->>'cro',c->>'phone');
   end if;
   for entry in select value as choice,ordinality::int-1 as idx from jsonb_array_elements_text(prefs->'items') with ordinality loop
     if entry.choice='skip' then continue; end if;
     m:=c->'medications'->entry.idx;
     perform booking_api.admin_rx(jsonb_build_object('op','save','id',gen_random_uuid(),'key',gen_random_uuid(),'version',0,
       'model',jsonb_build_object('category',m->>'category','name',left(m->>'name',100),'medications',jsonb_build_array(m),
         'favorite',entry.choice='favorite','archived',false)));
   end loop;
   return to_jsonb(doc);
 elsif op='save' then
   if target is null or k is null or jsonb_typeof(m) is distinct from 'object' or octet_length(m::text)>44000
     or m-array['name','category','medications','favorite','archived']<>'{}'::jsonb
     or jsonb_typeof(m->'name') is distinct from 'string' or length(btrim(m->>'name')) not between 1 and 100
     or jsonb_typeof(m->'favorite') is distinct from 'boolean' or jsonb_typeof(m->'archived') is distinct from 'boolean'
     or not booking.rx_library_valid(m->>'category',m->'medications') then raise exception using errcode='BK005'; end if;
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

revoke all on function booking_api.admin_rx(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_rx(jsonb) to authenticated;
insert into supabase_migrations.schema_migrations(version,name) values('20261216000200','icon_rx_easy');
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>38
 or not (select relrowsecurity from pg_class where oid='booking.rx_profiles'::regclass)
 or not (select relrowsecurity from pg_class where oid='booking.rx_library'::regclass)
 or has_table_privilege('authenticated','booking.rx_profiles','select')
 or has_function_privilege('anon','booking_api.admin_rx(jsonb)','execute')
 or not has_function_privilege('authenticated','booking_api.admin_rx(jsonb)','execute')
 then raise exception 'Falha de integridade V25.11.2'; end if;
end$$;
notify pgrst,'reload schema';
commit;
select 'V25.11.2 instalada',(select count(*) from supabase_migrations.schema_migrations),(select not booking_enabled from booking.clinic_settings);
