\set ON_ERROR_STOP on
\set patient 25200000-0000-4000-8000-000000000001
\set visit 25200000-0000-4000-8000-000000000002
\set record 25200000-0000-4000-8000-000000000003
\set plan 25200000-0000-4000-8000-000000000004
\set budget 25200000-0000-4000-8000-000000000005
\set document 25200000-0000-4000-8000-000000000006
\set title 25200000-0000-4000-8000-000000000007
\set center 25200000-0000-4000-8000-000000000008
\set material 25200000-0000-4000-8000-000000000009
\set supplier 25200000-0000-4000-8000-000000000012
\set labservice 25200000-0000-4000-8000-000000000013
\set laborder 25200000-0000-4000-8000-000000000014
\set procedure 25200000-0000-4000-8000-000000000015
\set item 25200000-0000-4000-8000-000000000016
\set contact 25200000-0000-4000-8000-000000000017
\set opportunity 25200000-0000-4000-8000-000000000018
\set release 25200000-0000-4000-8000-000000000019
\set installment 25200000-0000-4000-8000-000000000020
\set professional 10000000-0000-4000-8000-000000000001

begin;
set local timezone='America/Sao_Paulo';
insert into booking.patients(id,full_name,phone) values
  (:'patient',:'marker'||' Paciente','+5510000002520'),(:'exclusive',:'marker'||' Exclusivo','+5510000002521');
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
select :'visit',:'patient',:'professional','20000000-0000-4000-8000-000000000001',t,t+interval '15 minutes',
  tstzrange(t,t+interval '15 minutes','[)'),'TST-'||upper(replace(:'visit','-','')),'seed-teste','qa-v252','solicitado'
from generate_series(current_date-interval '1 day 8 hours',current_date-interval '1 day',interval '15 minutes') t
where not exists(select 1 from booking.appointments a where a.professional_id=:'professional'
  and a.occupied&&tstzrange(t,t+interval '15 minutes','[)')) limit 1;
update booking.appointments set status='confirmado' where id=:'visit';
update booking.appointments set status='concluido' where id=:'visit';
insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at)
select id,professional_id,starts_at-interval '5 minutes',starts_at,ends_at from booking.appointments where id=:'visit';

insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
values (:'record',:'patient',:'professional',:'visit',:'actor','draft',jsonb_build_object('notes',:'marker'||' Prontuário'));
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
values (:'plan',:'patient',:'professional',:'record',:'marker'||' Plano',:'actor');
insert into booking.treatment_procedures(id,code,name,category,description,price)
values (:'procedure','QA-V252','Procedimento fictício','Teste','Fixture',0);
insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
values (:'item',:'plan',:'procedure',11,'{}',1,'routine',1,'');
insert into booking.clinical_documents(id,kind,patient_id,professional_id,appointment_id,record_id,author_id,state,content,facts,issued_at)
values (:'document','certificate',:'patient',:'professional',:'visit',:'record',:'actor','final',
  jsonb_build_object('leave','Um dia fictício','notes',:'marker'),
  jsonb_build_object('patient',:'marker'||' Paciente','professional','Profissional de teste','visitDate',current_date-1),now());
insert into booking.clinical_document_versions(document_id,version,author_id,operation,snapshot)
select id,version,author_id,'finalize',booking.document_snapshot(d) from booking.clinical_documents d where id=:'document';
insert into booking.treatment_budgets(id,plan_id,author_id,status) values (:'budget',:'plan',:'actor','approved');
insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
values (:'budget',1,'approved',jsonb_build_object('total',:amount,'patient',:'marker'||' Paciente','professional','Profissional fictício'),
  jsonb_build_object('total',:amount),:'actor','accept');
insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
values (:'title','receivable',:'marker'||' Título',:'patient',:'budget',1,array[:'item'::uuid],:amount,0,0,0,current_date,:'actor');
insert into booking.finance_installments(id,title_id,number,due_on,amount) values (:'installment',:'title',1,current_date,:amount);
insert into booking.controller_dimensions(id,kind,code,name) values (:'center','center','QA-V252',:'marker'||' Centro');
insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
select :'title',id,:'center',:'marker'||' Classificação',:'actor' from booking.controller_dimensions where code='1';
insert into booking.controller_recognition(title_id,effective_on,reason,actor) values (:'title',current_date,:'marker'||' Reconhecimento',:'actor');

insert into booking.finance_catalog(id,kind,name) values (:'supplier','supplier',:'marker'||' Fornecedor');
insert into booking.inventory_materials(id,code,name,description,category,manufacturer,purchase_unit,consumption_unit,conversion,supplier_id,
  minimum,maximum,location,tracks_lot,tracks_expiry)
values (:'material','QA-V252',:'marker'||' Material','Fixture','Categoria','Fabricante','un','un',1000,:'supplier',1000,4000,'Local fictício',true,false);
insert into booking.inventory_lots(material_id,code) values (:'material',:'marker'||' Lote');
insert into booking.lab_partners(supplier_id) values (:'supplier');
insert into booking.lab_partner_versions(supplier_id,version,specialties,contact,email,phone,lead_days,terms,active,actor)
values (:'supplier',1,'Teste local','','','',2,'',true,:'actor');
insert into booking.lab_services(id,supplier_id,code) values (:'labservice',:'supplier','LAB-V252');
insert into booking.lab_service_versions(service_id,version,name,reference_price,lead_days,active,actor)
values (:'labservice',1,:'marker'||' Serviço',100,2,true,:'actor');
insert into booking.lab_orders(id,patient_id,professional_id,appointment_id,plan_id,item_id,clinical_record_id,service_id,service_version,supplier_id,
  expected_on,quantity,unit_cost)
values (:'laborder',:'patient',:'professional',:'visit',:'plan',:'item',:'record',:'labservice',1,:'supplier',current_date,1,100);
insert into booking.lab_order_versions(order_id,version,state,action,effective_on,expected_on,quantity,unit_cost,specification,note,actor)
values (:'laborder',1,'draft','create',current_date,current_date,1,100,
  jsonb_build_object('material',:'marker'||' Material','arch',null),:'marker',:'actor');

insert into booking.crm_contacts(id,name,email) values (:'contact',:'marker'||' Contato','fixture-252@example.invalid');
insert into booking.crm_opportunities(id,contact_id,origin,channel,owner,interest,stage,version)
values (:'opportunity',:'contact','referral','phone',:'actor',:'marker','lost',1);
insert into booking.crm_history(opportunity_id,version,operation,stage,actor,owner,reason,snapshot)
values (:'opportunity',1,'move','lost',:'actor',:'actor','='||:'marker','{}');
insert into booking.portal_members(user_id,patient_id,state,session_floor,verified_by,verified_at)
values (:'portal',:'patient','active',now()-interval '1 day',:'actor',now());
insert into booking.portal_releases(id,patient_id,kind,source_id,source_version,title,released_by)
values (:'release',:'patient','document',:'document',1,:'marker'||' Documento publicado',:'actor');
commit;
