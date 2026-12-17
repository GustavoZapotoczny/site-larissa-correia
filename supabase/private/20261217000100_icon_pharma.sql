-- V25.12 • instalador 39 exclusivo para homologação privada.
begin;
set local search_path='';
lock table booking.clinic_settings,booking.homologation_owner_grant,supabase_migrations.schema_migrations in share row exclusive mode;
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>38
 or not exists(select from supabase_migrations.schema_migrations where version='20261216000200')
 or (select count(*) from booking.clinic_settings)<>1
 or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 or (select count(*) from booking.homologation_owner_grant)<>1
 or to_regprocedure('booking_api.admin_rx(jsonb)') is null
 or not (select relrowsecurity from pg_class where oid='booking.rx_library'::regclass)
 then raise exception 'V25.12 requer 38 migrations e homologação privada fechada'; end if;
end$$;

-- Chaves estáveis da edição UFJF/GV 2021 v1. Sem concessões implícitas de validação.
create table booking.pharma_curators(actor uuid primary key references auth.users);
create table booking.pharma_stars(
 actor uuid references auth.users, item text check(item ~ '^ufjf-(0[1-9]|[1-5][0-9]|6[0-7])$'),
 favorite boolean not null, primary key(actor,item));
create table booking.pharma_reviews(
 item text check(item ~ '^ufjf-(0[1-9]|[1-5][0-9]|6[0-7])$'), version integer check(version>0),
 actor uuid not null references auth.users, operation uuid not null, created_at timestamptz not null default now(),
 state text not null check(state in ('review','validated','required','archived')),
 note text not null check(length(btrim(note)) between 3 and 500), approved jsonb,
 primary key(item,version), unique(actor,operation), check((state='validated')=(approved is not null)));
create table booking.rx_receipts(
 document_id uuid, version integer, actor uuid not null references auth.users,
 created_at timestamptz not null default now(), template integer not null default 1 check(template=1),
 primary key(document_id,version), foreign key(document_id,version) references booking.clinical_document_versions);
alter table booking.pharma_curators enable row level security;
alter table booking.pharma_stars enable row level security;
alter table booking.pharma_reviews enable row level security;
alter table booking.rx_receipts enable row level security;
revoke all on booking.pharma_curators,booking.pharma_reviews,booking.pharma_stars,booking.rx_receipts from public,anon,authenticated,service_role;
create trigger immutable before update or delete on booking.pharma_reviews for each row execute function booking.clinical_immutable();
create trigger immutable before update or delete on booking.rx_receipts for each row execute function booking.clinical_immutable();

-- Barreira adicional contra entradas de risco em texto livre. Não é uma lista regulatória.
create function booking.pharma_hold(value text) returns boolean language sql immutable set search_path='' as $$
 select regexp_replace(translate(lower(value),'íéáó','ieao'),'[^a-z]','','g')
   ~ '(diazepam|diazepan|lorazepam|alprazolam|midazolam|clonazepam|codeina|tramadol|metadona|carbamazepina|amitriptilina|nortriptilina|dormonid)'
$$;
create function booking.pharma_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='prescription' and new.state<>'cancelled' and exists(
   select from jsonb_array_elements(new.content->'medications') m
    where booking.pharma_hold(m->>'name') or booking.pharma_hold(m->>'dcb'))
 then raise exception using errcode='BK023',message='review_required'; end if;
 -- Somente novas finalizações levam o marcador. Cancelamentos conservam os fatos.
 if new.kind='prescription' and new.state='final' and old.state='draft' then
   new.facts:=new.facts||jsonb_build_object('rxLayout',2);
 end if;
 return new;
end$$;
revoke all on function booking.pharma_hold(text),booking.pharma_guard() from public,anon,authenticated,service_role;
create trigger pharma_guard before insert or update on booking.clinical_documents for each row execute function booking.pharma_guard();

create function booking_api.admin_pharma(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); ctx jsonb; op text:=p_data->>'op'; ref text:=p_data->>'item';
 target uuid:=(p_data->>'id')::uuid; expected integer:=(p_data->>'version')::integer;
 k uuid:=(p_data->>'key')::uuid; status text:=p_data->>'state'; approved jsonb:=p_data->'approved';
 last booking.pharma_reviews; cur boolean; detail jsonb; a booking.appointments; form jsonb;
begin
 perform 1 from booking.admin_users where user_id=uid for share;
 ctx:=booking_api.admin_context();
 if uid is null or not booking.document_permitted(ctx,'prescription',(ctx->>'profissionalId')::uuid,'documents.write')
   or not (ctx->'permissoes' ? 'clinical.read') or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 then raise insufficient_privilege; end if;
 if op in ('appointment','document') then
   detail:=booking_api.admin_rx(jsonb_build_object('op',op,'id',target));
   select * into strict a from booking.appointments where id=case when op='appointment' then target else
     (select appointment_id from booking.clinical_documents where id=target and kind='prescription') end;
   return detail||jsonb_build_object('anamnesis',(select jsonb_build_object('version',version,'content',content-'dental'-'surgeries')
       from booking.clinical_anamneses where patient_id=a.patient_id and professional_id=a.professional_id order by version desc limit 1));
 elsif op in ('receipt','archive') then
   perform 1 from booking.clinical_documents where id=target for update;
   detail:=booking_api.admin_document_read(target,expected,false);
   if expected is null or detail#>>'{document,kind}'<>'prescription' or detail#>>'{document,state}'<>'final'
     or detail->>'current'<>'final' or detail->>'substituted'<>'false'
     or not (detail#>'{document,content}' ? 'category') then raise exception using errcode='BK022'; end if;
   if op='archive' then
     insert into booking.rx_receipts(document_id,version,actor) values(target,expected,uid) on conflict do nothing;
   end if;
   return jsonb_build_object('archived',(select created_at from booking.rx_receipts where document_id=target and version=expected));
 end if;
 perform 1 from booking.pharma_curators where actor=uid for share;
 cur:=found and ctx->'permissoes' ? 'documents.finalize';
 if op='star' then
   if jsonb_typeof(p_data->'favorite') is distinct from 'boolean' then raise exception using errcode='BK005'; end if;
   insert into booking.pharma_stars values(uid,ref,(p_data->>'favorite')::boolean)
     on conflict(actor,item) do update set favorite=excluded.favorite;
 elsif op='review' then
   if k is null or expected is null or ref is null or status is null or octet_length(p_data::text)>12000
    or jsonb_typeof(p_data->'note') is distinct from 'string'
    or not coalesce(length(btrim(p_data->>'note')) between 3 and 500,false) then raise exception using errcode='BK005'; end if;
   perform pg_advisory_xact_lock(2512,hashtext(ref));
   select * into last from booking.pharma_reviews where actor=uid and operation=k;
   if found then
     if last.item<>ref or last.version<>expected+1 or last.state<>status or last.note<>p_data->>'note'
       or last.approved is distinct from approved then raise exception using errcode='BK004'; end if;
   else
     select * into last from booking.pharma_reviews where item=ref order by version desc limit 1;
     if coalesce(last.version,0)<>expected then raise exception using errcode='BK010'; end if;
     if not cur and (status not in ('review','required') or last.state in ('validated','archived')) then raise insufficient_privilege; end if;
     if status='validated' then
       if last.state is distinct from 'review' or ref in ('ufjf-09','ufjf-10','ufjf-11','ufjf-12','ufjf-13','ufjf-57','ufjf-58','ufjf-59','ufjf-60')
         or jsonb_typeof(approved) is distinct from 'object' or approved-array['source','forms','classes','until']<>'{}'
         or coalesce(approved->>'source','') !~ '^https://([a-z0-9-]+\.)*gov\.br/'
         or coalesce(approved->>'until','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         or (coalesce((approved->>'until')::date>current_date,false) is false)
         or jsonb_typeof(approved->'forms') is distinct from 'array' or jsonb_array_length(approved->'forms') not between 1 and 12
         or jsonb_typeof(approved->'classes') is distinct from 'array'
         or exists(select from jsonb_array_elements_text(approved->'classes') c where c is null or c !~ '^([1-9]|1[0-2])$')
       then raise exception using errcode='BK005'; end if;
       for form in select value from jsonb_array_elements(approved->'forms') loop
         if not booking.clinical_content_valid(form,array['name','dcb','strength','presentation','route','category'],150)
           or exists(select from jsonb_each_text(form) where value !~ '[^[:space:]]')
           or form->>'category' not in ('simple','antimicrobial')
           or booking.pharma_hold(form->>'name') or booking.pharma_hold(form->>'dcb')
         then raise exception using errcode='BK005'; end if;
       end loop;
     elsif approved is not null then raise exception using errcode='BK005'; end if;
     insert into booking.pharma_reviews(item,version,actor,operation,state,note,approved)
       values(ref,expected+1,uid,k,status,p_data->>'note',approved);
   end if;
 elsif op is distinct from 'list' then raise exception using errcode='BK005'; end if;
 return jsonb_build_object('curator',cur,
  'favorites',coalesce((select jsonb_agg(item) from booking.pharma_stars where actor=uid and favorite),'[]'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('item',item,'version',version,'date',created_at,'author',actor,
    'state',case when state='validated' and (rv.approved->>'until')::date<=current_date then 'required' else state end,
    'originalState',state,'note',note,'approved',rv.approved) order by version desc) from booking.pharma_reviews rv),'[]'));
end$$;
revoke all on function booking_api.admin_pharma(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_pharma(jsonb) to authenticated;
insert into supabase_migrations.schema_migrations(version,name) values('20261217000100','icon_pharma');
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>39
 or (select count(*) from pg_class where relnamespace='booking'::regnamespace and relname in ('rx_receipts','pharma_reviews','pharma_stars','pharma_curators')
    and relrowsecurity and not has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE'))<>4
 or exists(select from booking.pharma_curators) or has_function_privilege('anon','booking_api.admin_pharma(jsonb)','execute')
 or not has_function_privilege('authenticated','booking_api.admin_pharma(jsonb)','execute')
 then raise exception 'V25.12 falha de integridade'; end if;
end$$;
notify pgrst,'reload schema';
commit;
select 'V25.12 instalada',(select count(*) from supabase_migrations.schema_migrations),(select not booking_enabled from booking.clinic_settings);
