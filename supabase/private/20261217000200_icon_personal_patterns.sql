-- V25.12.1 • 40 • Somente homologação privada
begin;
set local search_path='';
lock table booking.clinic_settings,booking.homologation_owner_grant,supabase_migrations.schema_migrations in share row exclusive mode;
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>39
 or not exists(select from supabase_migrations.schema_migrations where version='20261217000100')
 or (select count(*) from booking.clinic_settings)<>1
 or not exists(select from booking.clinic_settings where test_environment and not booking_enabled)
 or (select count(*) from booking.homologation_owner_grant)<>1
 or to_regprocedure('booking_api.admin_pharma(jsonb)') is null
 or (select count(*) from pg_class where relnamespace='booking'::regnamespace
     and relname in ('pharma_curators','pharma_reviews','rx_library','clinical_documents') and relrowsecurity)<>4
 then raise exception 'V25.12.1 requer 39 migrations e homologação privada fechada'; end if;
end$$;

create table booking.pharma_forms(
 id uuid not null, version integer not null check(version>0), item text not null check(item ~ '^ufjf-(0[1-9]|[1-5][0-9]|6[0-7])$'),
 actor uuid not null references auth.users, operation uuid not null, created_at timestamptz not null default now(),
 state text not null check(state in ('draft','checked','approved','revoked')),
 form jsonb not null, note text not null check(length(btrim(note)) between 3 and 500),
 primary key(id,version),unique(actor,operation)
);
alter table booking.pharma_forms enable row level security;
revoke all on booking.pharma_forms from public,anon,authenticated,service_role;
create trigger immutable before update or delete on booking.pharma_forms for each row execute function booking.clinical_immutable();

-- Mantém a autenticação, os vínculos clínicos, o histórico e os favoritos da 39.
alter function booking_api.admin_pharma(jsonb) set schema booking;
alter function booking.admin_pharma(jsonb) rename to pharma_39;
revoke all on function booking.pharma_39(jsonb) from public,anon,authenticated,service_role;
create function booking_api.admin_pharma(p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=p_data->>'op'; base jsonb; cur boolean; uid uuid:=auth.uid();
 ref text:=p_data->>'item'; target uuid:=(p_data->>'id')::uuid; k uuid:=(p_data->>'key')::uuid;
 v int:=(p_data->>'version')::int; s text:=p_data->>'state'; f jsonb:=p_data->'form'; prev booking.pharma_forms;
begin
 if op in ('appointment','document','archive','receipt') then return booking.pharma_39(p_data); end if;
 base:=booking.pharma_39('{"op":"list"}');
 cur:=(base->>'curator')::boolean;
 if op in ('form','review') and not cur then raise insufficient_privilege; end if;
 if op='form' then
   if k is null or target is null or ref is null or s is null or v is null or s not in ('draft','checked','approved','revoked')
     or jsonb_typeof(p_data->'note') is distinct from 'string' or length(btrim(p_data->>'note')) not between 3 and 500
     or not coalesce(booking.clinical_content_valid(f,array['name','dcb','ingredients','brand','strength','presentation','route','unit',
       'registration','category','source','until','hash','row','issue'],400),false)
     or f->>'category' not in ('','simple','antimicrobial','controlled')
     or (f->>'hash'<>'' and (f->>'hash' !~ '^[a-f0-9]{64}$' or f->>'row' !~ '^[1-9][0-9]{0,7}$'))
     then raise exception using errcode='BK005'; end if;
   perform pg_advisory_xact_lock(25121,1);
   select * into prev from booking.pharma_forms where actor=uid and operation=k;
   if found then
     if prev.id<>target or prev.item<>ref or prev.version<>v+1 or prev.state<>s or prev.form<>f or prev.note<>p_data->>'note'
       then raise exception using errcode='BK004'; end if;
   else
     select * into prev from booking.pharma_forms where id=target order by version desc limit 1;
     if coalesce(prev.version,0)<>v or prev.item<>ref then raise exception using errcode='BK010'; end if;
     if s='approved' and (select state from booking.pharma_reviews where item=ref order by version desc limit 1)='archived'
       then raise exception using errcode='BK023'; end if;
     if s in ('approved','checked') and (f->>'source' !~ '^https://([a-z0-9-]+\.)*gov\.br/[^[:space:]]+$'
       or f->>'until' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (f->>'until')::date<=current_date
       or f->>'issue'<>'' or exists(select from jsonb_each_text(f-array['issue','brand','registration','hash','row']) where value !~ '[^[:space:]]'))
       then raise exception using errcode='BK005'; end if;
     if s='approved' and (prev.state is distinct from 'checked' or prev.form<>f or p_data->'confirmed' is distinct from 'true'::jsonb
       or f->>'category'='controlled' or ref in ('ufjf-09','ufjf-10','ufjf-11','ufjf-12','ufjf-13','ufjf-57','ufjf-58','ufjf-59','ufjf-60')
       or booking.pharma_hold(concat_ws(' ',f->>'name',f->>'dcb',f->>'brand',f->>'ingredients'))
       or (f->>'category'='simple' and concat_ws(' ',f->>'name',f->>'dcb',f->>'ingredients') ~* '(cilina|ciclina|micina|floxacino|metronidazol|cefalexina|ceftriaxona|sulfametoxazol|trimetoprima|clavulanato)'))
       then raise exception using errcode='BK023'; end if;
     if s='revoked' and (prev.id is null or prev.form<>f) then raise exception using errcode='BK005'; end if;
     if s<>'revoked' and exists(select from (select distinct on (id) * from booking.pharma_forms
       where id<>target order by id,version desc) x where x.state<>'revoked' and
       ((f->>'hash'<>'' and x.form->>'hash'=f->>'hash' and x.form->>'row'=f->>'row') or
        (f->>'dcb'<>'' and lower((x.form-array['issue','source','until','hash','row'])::text)=lower((f-array['issue','source','until','hash','row'])::text))))
       then raise exception using errcode='BK010'; end if;
     insert into booking.pharma_forms(id,item,version,actor,operation,state,form,note)
       values(target,ref,v+1,uid,k,s,f,p_data->>'note');
   end if;
 elsif op='review' then
   perform pg_advisory_xact_lock(25121,1);
   if s='validated' or (s='archived' and exists(select from
      (select distinct on (id) state from booking.pharma_forms where item=ref order by id,version desc) active
      where active.state='approved')) then raise exception using errcode='BK023'; end if;
   base:=booking.pharma_39(p_data);
 elsif op<>'list' then base:=booking.pharma_39(p_data);
 end if;
 return base||jsonb_build_object('forms',coalesce((select jsonb_agg(to_jsonb(x)-'operation'-'n' order by version desc)
   from (select *,row_number() over(partition by id order by version desc) n from booking.pharma_forms) x
   where cur or (n=1 and state='approved' and form->>'until'>current_date::text)),'[]'));
end$$;
revoke all on function booking_api.admin_pharma(jsonb) from public,anon,authenticated,service_role;
grant execute on function booking_api.admin_pharma(jsonb) to authenticated;

-- Validação estrutural da versão anterior, separada da conferência dinâmica por operação.
alter function booking.rx_items_valid(text,jsonb) rename to rx_items_39;
alter function booking.rx_library_valid(text,jsonb) rename to rx_library_39;
create function booking.rx_clean(items jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(items)='array' then (select jsonb_agg(value-'origin' order by ord)
   from jsonb_array_elements(items) with ordinality a(value,ord)) end
$$;
create function booking.rx_items_valid(category text,items jsonb) returns boolean language sql immutable set search_path='' as $$
 select booking.rx_items_39(category,booking.rx_clean(items))
$$;
create function booking.rx_library_valid(category text,items jsonb) returns boolean language sql immutable set search_path='' as $$
 select booking.rx_library_39(category,booking.rx_clean(items))
$$;
create function booking.pharma_key(value text) returns text language sql immutable set search_path='' as $$
 select regexp_replace(translate(lower(value),'áàâãéêíóôõúç','aaaaeeiooouc'),'[^a-z0-9]','','g')
$$;
-- Índice de proteção derivado de nomes, marcas e componentes da transcrição UFJF/GV 2021 v1.
create function booking.academic_match(value text) returns boolean language sql immutable set search_path='' as $$
 select booking.pharma_key(value) in ('paracetamol','panadol','dipirona','nimesulida','acidoacetilsalicilico','aspirina','acidomefenamico','ibuprofeno','diclofenacopotassico','naproxeno','paracetamolcomfosfatodecodeina','fosfatodecodeina','cloridratodetramadol','amitriptilina','nortriptilina','carbamazepina','aciclovir','zovirax','fanciclovir','penvir','penciclovir','penvirlabia','valaciclovir','valtrex','amoxicilina','amoxicilinaacidoclavulanico','acidoclavulanico','clavulin','cefalexina','clindamicina','azitromicina','metronidazol','tetraciclina','nistatina','micostatin','miconazol','daktarin','fluconazol','flucovil','itraconazol','itraspor','cetoconazol','nizoral','anfotericinab','unianf','anforicinb','digluconatodeclorexidina','pvpiiodopovidona','iodopovidona','oleosessenciaisesuascombinacoes','listerine','peroxidodehidrogenio','triclosan','plax','cloretodecetilpiridinio','neopiridin','piroxicam','fenoprofeno','trandor','fenilbutazona','etodolaco','flancox','cetoprofeno','celecoxibe','etoricoxibe','arcoxia','meloxicam','tenoxicam','triancinolonaacetonida','omcilon','oncilon','propionatodeclobetazol','dexametasona','betametasona','prednisona','meticorten','prednisolona','hidrocortisona','epinefrina','efrinalin','cloridratodeprometazina','fenergan','salbutamol','glucagon','glucagen','diazepam','lorazepam','alprazolam','midazolam','maleatodemidazolam','cloridratodepilocarpina','salagen','salivaartifical','saisminerais','xilitol','solucaohemostaticatopico','cloretodealuminio','hemostop','acidoaminocaproico','ipsilon','acidotranexamico','transamin','eltrombopagueolamina','revolade','oleatodeetanolamina','ethamolin','acetaminofeno','salivaartificial')
$$;

create function booking.pattern_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare library boolean:=tg_table_name='rx_library'; items jsonb; m jsonb; link jsonb; x booking.pharma_forms;
begin
 if library then
   if new.model->'archived'='true'::jsonb then
     if not exists(select from booking.rx_library l where l.id=new.id and l.actor=new.actor
       and l.version=new.version-1 and l.model-'archived'=new.model-'archived') then raise exception using errcode='BK005'; end if;
     return new;
   end if;
   items:=new.model->'medications';
 else
   if new.kind<>'prescription' or new.state='cancelled' then return new; end if;
   items:=new.content->'medications';
 end if;
 perform pg_advisory_xact_lock_shared(25121,1);
 for m in select value from jsonb_array_elements(items) loop
   link:=m->'origin';
   if link is not null then
     if jsonb_typeof(link) is distinct from 'object' or coalesce(link->>'item','') !~ '^ufjf-(0[1-9]|[1-5][0-9]|6[0-7])$'
       then raise exception using errcode='BK005'; end if;
     if library and jsonb_array_length(items)=1 and link-array['item']='{}' then continue; end if;
     select * into x from booking.pharma_forms where id=(link->>'id')::uuid order by version desc limit 1;
     if x.state is distinct from 'approved' or x.form->>'until'<=current_date::text
       or link<>jsonb_build_object('item',x.item,'id',x.id,'version',x.version)
       or exists(select from unnest(array['category','name','dcb','strength','presentation','route','unit']) k
          where m->>k is distinct from x.form->>k)
       then raise exception using errcode='BK023'; end if;
   elsif not library or jsonb_array_length(items)>1 then
     if booking.academic_match(m->>'name') or booking.academic_match(m->>'dcb')
       or exists(select from regexp_split_to_table(m->>'dcb','[+;]|[[:space:]]+com[[:space:]]+','i') part
          where booking.academic_match(part))
       or exists(select from booking.pharma_forms p where booking.pharma_key(p.form->>'dcb')=booking.pharma_key(m->>'dcb')
           or booking.pharma_key(p.form->>'name')=booking.pharma_key(m->>'name'))
       then raise exception using errcode='BK023'; end if;
   end if;
   if m->>'category'<>'controlled' and (booking.pharma_hold(m->>'dcb') or booking.pharma_hold(m->>'name'))
     then raise exception using errcode='BK023'; end if;
 end loop;
 return new;
end$$;
create trigger validate_pattern before insert on booking.rx_library for each row execute function booking.pattern_guard();
create trigger validate_pattern before insert or update on booking.clinical_documents for each row execute function booking.pattern_guard();
revoke all on function booking.rx_clean(jsonb),booking.rx_items_valid(text,jsonb),booking.rx_library_valid(text,jsonb),
 booking.pattern_guard(),booking.academic_match(text),booking.pharma_key(text) from public,anon,authenticated,service_role;

insert into supabase_migrations.schema_migrations(version,name) values('20261217000200','icon_personal_patterns');
do $$
begin
 if (select count(*) from supabase_migrations.schema_migrations)<>40 or not
 (select relrowsecurity from pg_class where oid='booking.pharma_forms'::regclass)
 or has_table_privilege('authenticated','booking.pharma_forms','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('anon','booking_api.admin_pharma(jsonb)','execute')
 or has_function_privilege('authenticated','booking.pharma_39(jsonb)','execute')
 or not has_function_privilege('authenticated','booking_api.admin_pharma(jsonb)','execute')
 then raise exception 'V25.12.1 integridade'; end if;
end$$;
notify pgrst,'reload schema';
commit;
select 'V25.12.1 instalada',(select count(*) from supabase_migrations.schema_migrations),(select not booking_enabled from booking.clinic_settings);
