\set ON_ERROR_STOP on
begin;
select 1/(exists (
  select 1 from booking.clinic_settings where id=:'clinic'::uuid and test_environment
) and (select count(*) from supabase_migrations.schema_migrations)>=29
  and exists(select 1 from booking.admin_users where user_id=:'actor'::uuid and active))::integer;
create temporary table volume(posts int check(posts in (12000,60000)),actor uuid) on commit drop;
insert into volume values(:posts,:'actor');
create function pg_temp.finance_id(prefix text,seq int) returns uuid language sql immutable as $$
  select (substr(h,1,12)||'4'||substr(h,14,3)||'8'||substr(h,18,15))::uuid
  from (select md5('v259-'||prefix||':'||seq) as h) hashed;
$$;
insert into booking.finance_catalog(kind,name,code)
values ('supplier','Fornecedor sintético V25.9','private-supplier'),('category','Categoria sintética V25.9','private-category')
on conflict (code) do nothing;
insert into booking.finance_titles(id,kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
select pg_temp.finance_id('title',i),'payable','Despesa sintética V25.9 '||i,s.id,c.id,1000+i%251,0,0,0,current_date-(i%365),actor
from volume cross join lateral generate_series(1,posts) i
cross join booking.finance_catalog s cross join booking.finance_catalog c
where s.code='private-supplier' and c.code='private-category'
on conflict(id) do nothing;
insert into booking.finance_installments(id,title_id,number,due_on,amount)
select pg_temp.finance_id('part',i),pg_temp.finance_id('title',i),1,current_date-(i%365),1000+i%251
from volume cross join lateral generate_series(1,posts) i on conflict(id) do nothing;
insert into booking.finance_events(id,kind,installment_id,account_id,method_id,amount,effective_on,actor_id)
select pg_temp.finance_id('post',i),'post',pg_temp.finance_id('part',i),a.id,m.id,1000+i%251,current_date-(i%365),actor
from volume cross join lateral generate_series(1,posts) i
cross join booking.finance_catalog a cross join booking.finance_catalog m
where a.code=case when i%3=0 then 'cash' else 'bank' end and m.code=case when i%3=0 then 'cash-payment' else 'pix' end
on conflict(id) do nothing;
commit;
analyze booking.finance_events;
analyze booking.finance_titles;
analyze booking.finance_installments;
