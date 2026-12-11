\set ON_ERROR_STOP on
begin;
set local timezone='America/Sao_Paulo';
set local statement_timeout='240s';
select 1/(exists(select 1 from booking.clinic_settings
  where id=:'clinic'::uuid and test_environment and display_name in ('Clínica Fictícia A','Clínica Fictícia B'))
  and exists(select 1 from supabase_migrations.schema_migrations where version='20261211000100')
  and exists(select 1 from booking.admin_users where user_id=:'actor'::uuid and active))::integer;
create temporary table volume(n int,staff int,visits int,posts int,actor uuid) on commit drop;
insert into volume values(:patients,:staff,:visits,:posts,:'actor');
alter table volume add check ((n,staff,visits,posts) in ((1000,3,5000,10000),(5000,10,30000,60000),(20000,30,150000,300000)));
create function pg_temp.ident(p text,i int) returns uuid language sql immutable
as $$
  select (substr(digest,1,12)||'4'||substr(digest,14,3)||'8'||substr(digest,18))::uuid
  from (select md5('icon-v255:'||p||':'||i) digest) hashed
$$;

insert into booking.professionals(id,display_name,active)
select pg_temp.ident('staff',i),'Profissional sintético '||i,true
from volume cross join lateral generate_series(3,staff) i on conflict do nothing;
create temporary table load_staff(id uuid primary key,idx int unique) on commit drop;
insert into load_staff values
('10000000-0000-4000-8000-000000000001',1),('10000000-0000-4000-8000-000000000002',2);
insert into load_staff select pg_temp.ident('staff',i),i from volume cross join lateral generate_series(3,staff) i;

insert into booking.patients(id,full_name,phone,created_at)
select pg_temp.ident('patient',i),'Pessoa Sintética V255 '||i,'+5510'||lpad(i::text,9,'0'),current_date - (i%365+20)
from volume cross join lateral generate_series(1,n) i on conflict do nothing;

insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,created_at)
select pg_temp.ident('visit',i),pg_temp.ident('patient',1+(i-1)%n),p.id,'20000000-0000-4000-8000-000000000001',
 t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),
 'TST-'||upper(replace(pg_temp.ident('visit',i)::text,'-','')),'seed-teste','qa-v255',t-interval '2 days'
from volume cross join lateral generate_series(1,visits) i join load_staff p on p.idx=1+(i-1)%staff
cross join lateral (select (current_date-
 case when i<=5000 then interval '1 day' when i<=30000 then interval '40 days' else interval '100 days' end)::timestamptz
 - (case when i<=5000 then (i-1)/3 when i<=30000 then (i-5001)/10 else (i-30001)/30 end)*interval '30 minutes' t) d
where not exists (select 1 from booking.appointments a where a.id=pg_temp.ident('visit',i))
on conflict(id) do nothing;
update booking.appointments a set status='confirmado'
where a.privacy_notice_version='qa-v255' and a.status='solicitado';
insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at)
select a.id,a.professional_id,a.starts_at-interval '5 minutes',a.starts_at,a.ends_at
from booking.appointments a where a.privacy_notice_version='qa-v255' on conflict(appointment_id) do nothing;

create temporary table clinical_fixture on commit drop as
select i,a.id appointment,a.patient_id,a.professional_id,a.starts_at,
 pg_temp.ident('record',i) record, pg_temp.ident('document',i) document,
 pg_temp.ident('plan',i) plan, pg_temp.ident('budget',i) budget, pg_temp.ident('item',i) item, actor
from volume cross join lateral generate_series(1,n/5) i join booking.appointments a on a.id=pg_temp.ident('visit',i);
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content,created_at)
select record,patient_id,professional_id,appointment,actor,'final',
 '{"complaint":"Avaliação fictícia de desempenho","history":"","assessment":"","diagnoses":"","procedures":"","evolution":"","observations":""}',starts_at
from clinical_fixture on conflict do nothing;
insert into booking.clinical_record_versions(record_id,version,operation,author_id,content,created_at)
select r.id,r.version,'finalize',r.author_id,jsonb_build_object('fields',r.content,'appointment',r.appointment_id,'state',r.state),r.created_at
from clinical_fixture f join booking.clinical_records r on r.id=f.record on conflict do nothing;
insert into booking.clinical_documents(id,kind,patient_id,professional_id,appointment_id,record_id,author_id,state,content,facts,issued_at,created_at)
select document,'certificate',patient_id,professional_id,appointment,record,actor,'final','{"leave":"Modelo fictício","notes":"Ensaio local"}',
 jsonb_build_object('patient','Paciente QA '||i,'professional','Profissional QA','visitDate',starts_at::date),starts_at,starts_at
from clinical_fixture on conflict do nothing;
insert into booking.clinical_document_versions(document_id,version,author_id,operation,snapshot)
select d.id,d.version,d.author_id,'finalize',booking.document_snapshot(d)
from clinical_fixture f join booking.clinical_documents d on d.id=f.document on conflict do nothing;
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id,created_at)
select plan,patient_id,professional_id,record,'Plano sintético '||i,actor,starts_at
from clinical_fixture on conflict do nothing;
insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
select item,plan,'25200000-0000-4000-8000-000000000015',11,'{}',1,'routine',1,''
from clinical_fixture on conflict do nothing;
insert into booking.treatment_budgets(id,plan_id,author_id,status,created_at)
select budget,plan,actor,'approved',starts_at from clinical_fixture on conflict do nothing;
insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
select budget,1,'approved',jsonb_build_object('total',12000,'patient','Paciente QA '||i,'professional','Profissional QA'),
 '{"total":12000}'::jsonb,actor,'accept'
from clinical_fixture on conflict do nothing;

insert into booking.finance_catalog(id,kind,name) values
(pg_temp.ident('category',1),'category','Insumos sintéticos V255') on conflict do nothing;
insert into booking.finance_titles(id,kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
select pg_temp.ident('payable',i),'payable','Compra sintética V255 '||i,'25200000-0000-4000-8000-000000000012',
 pg_temp.ident('category',1),1000+i%100,0,0,0,current_date-(i%365),actor
from volume cross join lateral generate_series(1,posts) i on conflict do nothing;
insert into booking.finance_installments(id,title_id,number,due_on,amount)
select pg_temp.ident('part',i),pg_temp.ident('payable',i),1,current_date-(i%365),1000+i%100
from volume cross join lateral generate_series(1,posts) i on conflict do nothing;
insert into booking.finance_events(id,kind,installment_id,account_id,method_id,amount,effective_on,actor_id)
select pg_temp.ident('movement',i),'post',pg_temp.ident('part',i),bank.id,pix.id,1000+i%100,current_date-(i%365),actor
from volume cross join lateral generate_series(1,posts) i
cross join booking.finance_catalog bank cross join booking.finance_catalog pix
where bank.code='bank' and pix.code='pix' on conflict do nothing;

insert into booking.inventory_movements(id,material_id,lot_id,kind,quantity,value,effective_on,reason,direct_cost,actor)
select pg_temp.ident('stock',i),l.material_id,l.id,'purchase',1000,300,current_date-(i%365),'Entrada sintética documentada',0,actor
from volume cross join lateral generate_series(1,n/2) i cross join booking.inventory_lots l
where l.material_id='25200000-0000-4000-8000-000000000009' on conflict do nothing;
insert into booking.lab_orders(id,patient_id,professional_id,appointment_id,plan_id,item_id,clinical_record_id,
 service_id,service_version,supplier_id,expected_on,quantity,unit_cost,created_at)
select pg_temp.ident('lab',i),patient_id,professional_id,appointment,plan,item,record,
 '25200000-0000-4000-8000-000000000013',1,'25200000-0000-4000-8000-000000000012',starts_at::date+7,1,800,starts_at
from clinical_fixture on conflict do nothing;
insert into booking.lab_order_versions(order_id,version,state,action,effective_on,expected_on,quantity,unit_cost,specification,note,actor)
select pg_temp.ident('lab',i),1,'draft','create',starts_at::date,starts_at::date+7,1,800,'{"material":"Modelo de ensaio","arch":"upper"}',
 'Carga fictícia',actor from clinical_fixture on conflict do nothing;

insert into booking.crm_contacts(id,name,email)
select pg_temp.ident('contact',i),'Contato fictício de carga '||i,'v255-'||i||'@example.invalid'
from clinical_fixture on conflict do nothing;
insert into booking.crm_opportunities(id,contact_id,origin,channel,owner,interest,stage,version)
select pg_temp.ident('lead',i),pg_temp.ident('contact',i),'referral','phone',actor,'Retorno fictício','lost',1
from clinical_fixture on conflict do nothing;
insert into booking.crm_history(opportunity_id,version,operation,stage,actor,owner,reason,snapshot)
select pg_temp.ident('lead',i),1,'move','lost',actor,actor,'Simulação de histórico','{}'
from clinical_fixture on conflict do nothing;
insert into booking.audit_logs(id,actor_id,action,subject_id,created_at)
select pg_temp.ident('audit',i),actor,'agenda.status',appointment,starts_at
from clinical_fixture on conflict do nothing;
commit;
select format('analyze booking.%I',tablename) from pg_tables where schemaname='booking'
\gexec
