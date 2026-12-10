import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database=process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database??'',/^icon_booking_test_[a-f0-9]{12}$/);
const args=['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const quote=(v)=>"'"+String(v).replaceAll("'","''")+"'";
const json=(value)=>quote(JSON.stringify(value))+'::jsonb';
const input=(s)=>'\\set VERBOSITY verbose\n'+s+'\n';
function sql(s,expected){
  const r=spawnSync('docker',args,{input:input(s),encoding:'utf8',timeout:15000});
  if(expected){assert.notEqual(r.status,0);assert.match(r.stderr,new RegExp('ERROR:\\s+'+expected));}
  else assert.equal(r.status,0,r.stderr);
  return r.stdout.trim();
}
function concurrent(s){
  return new Promise((resolve,reject)=>{
    const child=execFile('docker',args,{timeout:15000},(error,stdout,stderr)=>resolve({error,stdout,stderr}));
    child.stdin.on('error',reject);child.stdin.end(input(s));
  });
}

function user(role,permissions,professional=null){
  const id=randomUUID(),sid=randomUUID();
  sql(`insert into auth.users(id) values('${id}');
    insert into auth.sessions(id,user_id) values('${sid}','${id}');
    insert into booking.admin_users(user_id,role,professional_id,permissions,active)
    values('${id}',${quote(role)},${professional?quote(professional):'null'},array[${['admin.access',...permissions].map(quote)}],true);`);
  return {id,sid};
}
const staff=randomUUID(), otherStaff=randomUUID(), service='20000000-0000-4000-8000-000000000001';
const admin=user('proprietario',['bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals',
  'finance.read','finance.manage','finance.receivables','finance.receive','finance.pay','finance.reverse','controller.read','controller.export','budgets.read','patients.read','patients.link','agenda.read','reception.read',
  'crm.read','crm.write','crm.values','crm.assign','inventory.read','inventory.manage','lab.read','lab.finance']);
const sales=user('recepcao',['bi.read','bi.commercial','bi.export','crm.read','crm.write','patients.read','patients.link']);
const limited=user('operador',['admin.finance','bi.read','bi.financial','finance.read','controller.read','bi.export']);
const blocked=user('recepcao',['bi.read','bi.financial','bi.commercial']);
const ctx=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sid,aal}))};set role authenticated;`;
const query=(payload,actor=admin,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_bi_query(${json(payload)});`;
const read=(payload,actor=admin)=>JSON.parse(sql(query(payload,actor)));
const invoke=(name,payload,key=randomUUID(),actor=admin)=>ctx(actor)+`select booking_api.admin_${name}_write('${key}',${json(payload)});`;
const section=(name,extra={},actor=admin)=>read({op:'report',section:name,period:'month',anchor:today,...extra},actor);
const metric=(report,key)=>report.metrics[key].value;
const [today,month,prior,operatingDay,operatingEarlier,monthEnd]=JSON.parse(sql(`select jsonb_build_array(
  d,date_trunc('month',d)::date,(date_trunc('month',d)-interval '1 month')::date,d-42,d-49,
  (date_trunc('month',d)+interval '1 month - 1 day')::date)
  from (select (now() at time zone 'America/Sao_Paulo')::date d) x`));
assert.equal(sql('select test_environment from booking.clinic_settings'),'t');
assert.equal(sql("select exists (select 1 from supabase_migrations.schema_migrations where version='20261210000100')"),'t');
sql(`insert into booking.professionals(id,display_name,active) values
  ('${staff}','Profissional fictício V22',true),('${otherStaff}','Profissional fictício sem eventos',true);`);
const doctor=user('profissional',['bi.read','bi.operations','bi.lab','patients.read','agenda.read','reception.read','lab.read','clinical.read'],staff);
for(const role of ['anon','authenticated','service_role']){
  sql(`set role ${role};select * from booking.bi_goals;`,'42501');
  sql(`set role ${role};select booking.bi_minutes('{}');`,'42501');
}
sql(query({op:'options'},admin,'aal1'),'42501');
assert.deepEqual(read({op:'options'},blocked).sections,[]);
assert.deepEqual(read({op:'options'},limited).sections,['financial']);
assert.equal(read({op:'options'},limited).professionals.length,0);
assert.equal(read({op:'options'},limited).exportable.length,0);
sql(query({op:'export',section:'financial'},limited),'42501');
sql(query({op:'report',section:'operations'},limited),'42501');
sql(query({op:'report',section:'operations',professional:otherStaff},doctor),'42501');
sql(query({op:'report',section:'financial',professional:staff},limited),'42501');
sql(query({op:'report',section:'operations',period:'custom',from:today,to:prior}),'BK005');
const empty=section('financial');
assert.equal(empty.metrics.net.state,'empty');
assert.equal(empty.metrics.treatmentMargin.state,'unavailable');
assert.equal(empty.previousFrom,prior);

const patient=randomUUID(), another=randomUUID(), record=randomUUID(), plan=randomUUID(), item=randomUUID(), procedure=randomUUID();
const visit=randomUUID(), earlier=randomUUID(), absent=randomUUID(), cancelled=randomUUID();
const budget=randomUUID(), invoice=randomUUID(), payable=randomUUID(), center=randomUUID(), supplier=randomUUID(), category=randomUUID();
const lot=randomUUID(), material=randomUUID(), labService=randomUUID(), order=randomUUID(), lateOrder=randomUUID();
const beforeReport=sql("select count(*) from booking.appointments");
sql(`insert into booking.patients(id,full_name,phone) values
  ('${patient}','Pessoa sintética V22','+5510000002211'),('${another}','Outra pessoa sintética V22','+5510000002212');
insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
  values('${staff}',extract(dow from '${operatingDay}'::date),'08:00','12:00',daterange('${operatingDay}','${operatingDay}'::date+1,'[)'),true);
insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
  values('${staff}',extract(dow from '${operatingDay}'::date),'09:00','11:00',daterange('${operatingDay}','${operatingDay}'::date+1,'[)'),true);
insert into booking.schedule_blocks(professional_id,starts_at,ends_at,kind)
  values('${staff}','${operatingDay} 08:00:00-03','${operatingDay} 08:30:00-03','folga');
insert into booking.schedule_blocks(professional_id,starts_at,ends_at,kind)
  values('${staff}','${operatingDay} 08:15:00-03','${operatingDay} 09:00:00-03','folga');
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
  select v.id,v.patient,'${staff}','${service}',v.start_time,v.start_time+interval '30 minutes',
    tstzrange(v.start_time,v.start_time+interval '30 minutes','[)'),'TST-'||upper(replace(v.id::text,'-','')),'seed-teste','qa-v22','solicitado'
  from (values ('${visit}'::uuid,'${patient}'::uuid,'${operatingDay} 09:00:00-03'::timestamptz),
    ('${earlier}','${patient}','${operatingEarlier} 09:00:00-03'),('${absent}','${another}','${operatingDay} 10:00:00-03'),
    ('${cancelled}','${another}','${operatingDay} 11:00:00-03')) v(id,patient,start_time);
update booking.appointments set status='confirmado' where id in ('${visit}','${earlier}','${absent}','${cancelled}');
update booking.appointments set status='concluido' where id='${earlier}';
update booking.appointments set status='nao-compareceu' where id='${absent}';
update booking.appointments set status='cancelado' where id='${cancelled}';
insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at)
 values('${visit}','${staff}','${operatingDay} 08:55:00-03','${operatingDay} 09:10:00-03','${operatingDay} 09:35:00-03');
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
 values('${record}','${patient}','${staff}','${visit}','${doctor.id}','final','{"private":"SEGREDO-CLINICO-FICTICIO"}');
insert into booking.clinical_record_versions(record_id,version,operation,author_id,content,created_at)
 values('${record}',1,'finalize','${doctor.id}','{}','${operatingDay} 10:00:00-03');
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
 values('${plan}','${patient}','${staff}','${record}','Plano sintético V22','${doctor.id}');
insert into booking.treatment_procedures(id,code,name,category,description,price)
 values('${procedure}','V22-SYN','Tratamento fictício','Teste','Fixture',0);
insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes,performed_at,performed_by,performance_record_id)
 values('${item}','${plan}','${procedure}',11,'{}',1,'routine',1,'',now(),'${doctor.id}','${record}');
insert into booking.treatment_budgets(id,plan_id,author_id,status,version) values('${budget}','${plan}','${admin.id}','partial',2);
insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
 values('${budget}',1,'presented','{"total":11500}',null,'${admin.id}','present'),
  ('${budget}',2,'partial','{"total":11500}','{"total":10000}','${admin.id}','decide');
insert into booking.finance_catalog(id,kind,name) values('${supplier}','supplier','Fornecedor fictício V22'),('${category}','category','Categoria fictícia V22');
insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
 values('${invoice}','receivable','Receita fictícia','${patient}','${budget}',2,array['${item}'::uuid],10300,300,0,0,'${today}','${admin.id}');
insert into booking.finance_titles(id,kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
 values('${payable}','payable','Custo fictício','${supplier}','${category}',2500,0,0,0,'${today}','${admin.id}');
insert into booking.finance_installments(title_id,number,due_on,amount) values
 ('${invoice}',1,'${today}'::date-1,10000),('${payable}',1,'${today}',2500);
insert into booking.controller_dimensions(id,kind,code,name) values('${center}','center','V22','Centro fictício V22');
insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
 select t.id,c.id,'${center}','Classificação fictícia','${admin.id}' from booking.finance_titles t join booking.controller_dimensions c
 on c.kind='account' and c.code=case t.kind when 'receivable' then '1' else '3' end
 where t.id in ('${invoice}','${payable}');
insert into booking.controller_recognition(title_id,effective_on,reason,actor)
 values('${invoice}','${today}','Receita reconhecida fictícia','${admin.id}'),('${payable}','${today}','Custo reconhecido fictício','${admin.id}');
insert into booking.controller_goals(month,revenue,result,reason,actor) values('${month}',11000,6800,'Meta fictícia','${admin.id}');`);

const financial=section('financial',{regime:'accrual'});
assert.equal(financial.from,month);
assert.equal(financial.to,monthEnd);
const ops=section('operations',{period:'custom',from:operatingDay,to:operatingDay,professional:staff,trend:true});
assert.equal(metric(ops,'configured'),'240.00');
assert.equal(metric(ops,'usable'),'180.00');
assert.equal(metric(ops,'reserved'),'60.00');
assert.equal(metric(ops,'occupation'),'33.33');
assert.equal(metric(ops,'attendance'),'50.00');
assert.equal(metric(ops,'completed'),'1');
assert.equal(ops.details.rows[0].metrics.completed.value,'1');
assert.equal(metric(ops,'returning'),'1');
assert.equal(metric(ops,'cancelled'),'1');
assert.equal(metric(ops,'duration'),'25.00');
assert.equal(metric(ops,'wait'),'15.00');
assert.equal(metric(ops,'actual'),'25.00');
assert.equal(ops.metrics.newPatients.state,'unavailable');
assert.equal(ops.metrics.clinicalFinal.state,'unavailable');
assert.equal(ops.trend.length,1);
const doctorOps=section('operations',{period:'custom',from:operatingDay,to:operatingDay},doctor);
assert.equal(metric(doctorOps,'clinicalFinal'),'1');
assert.ok(!JSON.stringify(doctorOps).includes('SEGREDO-CLINICO'));
assert.equal(doctorOps.details.rows.length,1);

const bank=sql("select id from booking.finance_catalog where code='bank'");
const cash=sql("select id from booking.finance_catalog where code='cash'");
const pix=sql("select id from booking.finance_catalog where code='pix'");
const credit=sql("select id from booking.finance_catalog where code='credit-card'");
const part=sql(`select id from booking.finance_installments where title_id='${invoice}';`);
const liability=sql(`select id from booking.finance_installments where title_id='${payable}';`);
const finance=(event)=>sql(invoke('finance',event));
finance({op:'receive',id:part,date:today,account:bank,method:pix,amount:5000});
const unsettled=finance({op:'receive',id:part,date:today,account:bank,method:credit,amount:3000,fee:150,due:today,parts:1});
finance({op:'settle',id:unsettled,date:today});
const reversed=finance({op:'receive',id:part,date:today,account:bank,method:pix,amount:700});
finance({op:'reverse',id:reversed,date:today,reason:'Estorno sintético V22'});
finance({op:'pay',id:liability,date:today,account:bank,method:pix,amount:500});
finance({op:'transfer',date:today,account:bank,destination:cash,amount:1000,reason:'Transferência sintética V22'});

sql(`insert into booking.inventory_materials(id,code,name,description,category,manufacturer,purchase_unit,consumption_unit,conversion,
  minimum,maximum,location,tracks_lot,tracks_expiry) values('${material}','V22-MAT','Material fictício','','Teste','Fabricante de teste',
  'unidade','unidade',1000,1000,100000,'Local fictício',true,true);
insert into booking.inventory_lots(id,material_id,code,expires) values('${lot}','${material}','TESTE-V22','${today}'::date+12);
insert into booking.inventory_movements(material_id,lot_id,kind,quantity,value,effective_on,reason,direct_cost,center_id,actor)
 values('${material}','${lot}','purchase',2000,200,'${today}','Entrada fictícia',0,null,'${admin.id}'),
 ('${material}','${lot}','loss',-1000,-100,'${today}','Perda fictícia',100,'${center}','${admin.id}');
insert into booking.lab_partners(supplier_id) values('${supplier}');
insert into booking.lab_services(id,supplier_id,code) values('${labService}','${supplier}','V22-LAB');
insert into booking.lab_service_versions(service_id,version,name,reference_price,lead_days,active,actor)
 values('${labService}',1,'Trabalho fictício',400,1,true,'${admin.id}');
insert into booking.lab_orders(id,patient_id,professional_id,appointment_id,plan_id,item_id,clinical_record_id,
 service_id,service_version,supplier_id,state,expected_on,quantity,unit_cost) values
 ('${order}','${patient}','${staff}','${visit}','${plan}','${item}','${record}','${labService}',1,'${supplier}','received','${today}',1,400),
 ('${lateOrder}','${patient}','${staff}','${visit}','${plan}','${item}','${record}','${labService}',1,'${supplier}','production','${today}'::date-1,1,300);
insert into booking.lab_order_versions(order_id,version,state,action,effective_on,expected_on,quantity,unit_cost,specification,note,actor)
 values('${order}',1,'received','received','${today}','${today}',1,400,'{}','','${admin.id}'),
 ('${lateOrder}',1,'production','production','${today}'::date-1,'${today}'::date-1,1,300,'{}','','${admin.id}');
insert into booking.lab_costs(order_id,center_id,effective_on,amount,reason,actor)
 values('${order}','${center}','${today}',400,'Custo laboratorial fictício','${admin.id}');
insert into booking.lab_events(order_id,kind,effective_on,reason,actor)
 values('${order}','rework','${today}','Retrabalho sintético','${admin.id}');`);

const accrual=section('financial',{regime:'accrual'});
const paid=section('financial',{regime:'cash'});
assert.equal(metric(accrual,'net'),'10000');
assert.equal(metric(accrual,'cost'),'3000');
assert.equal(metric(accrual,'result'),'6850');
assert.equal(metric(accrual,'margin'),'68.50');
assert.equal(metric(accrual,'treatmentMargin'),'96.00');
assert.equal(metric(paid,'cost'),'500');
assert.equal(metric(paid,'result'),'7350');
assert.equal(metric(paid,'cashIn'),'7850');
assert.equal(metric(paid,'cashOut'),'500');
assert.equal(metric(paid,'cashNet'),'7350');
assert.equal(metric(paid,'receivable'),'2000');
assert.equal(metric(paid,'payable'),'2000');
assert.equal(metric(paid,'overdue'),'2000');
assert.equal(metric(paid,'delinquency'),'100.00');
assert.equal(metric(paid,'quoted'),'11500');
assert.equal(metric(paid,'approved'),'10000');
assert.equal(metric(paid,'billed'),'10000');
assert.equal(metric(paid,'revenueGoal'),'11000');
assert.equal(metric(paid,'resultGoal'),'6800');
const centered=section('financial',{center});
assert.equal(metric(centered,'net'),'10000');
assert.equal(centered.metrics.approved.state,'unavailable');
assert.equal(centered.metrics.revenueGoal.state,'unavailable');
assert.equal(accrual.details.rows.some((r)=>r.group==='treatment'),true);
assert.equal(section('financial',{},limited).metrics.quoted.state,'unavailable');
assert.equal(section('financial',{},limited).metrics.treatmentMargin.state,'unavailable');
const exported=read({op:'export',section:'financial',period:'year',anchor:today},admin);
assert.equal(exported.section,'financial');

const stock=section('inventory',{period:'custom',from:today,to:today});
assert.equal(metric(stock,'stockValue'),'100');
assert.equal(metric(stock,'critical'),'1');
assert.equal(metric(stock,'expiredLots'),'0');
assert.equal(metric(stock,'lostMaterials'),'1');
assert.equal(metric(stock,'materialCost'),'100');
assert.equal(Number(stock.details.rows[0].metrics.lostQuantity.value),1);
const lab=section('lab',{supplier});
assert.equal(metric(lab,'labCost'),'400');
assert.equal(metric(lab,'delivered'),'1');
assert.equal(metric(lab,'rework'),'1');
assert.equal(metric(lab,'labOverdue'),'1');
assert.equal(metric(lab,'onTime'),'100.00');
assert.equal(section('lab',{supplier},doctor).metrics.labCost.state,'unavailable');

const makeLead=(name,actor,email,origin='referral')=>JSON.parse(sql(invoke('crm',{op:'create',name,email,origin,channel:'phone',
  priority:'normal',interest:'Contato fictício'},undefined,actor))).id;
const lead=makeLead('Lead comercial sintético',admin,'bi-new@example.invalid');
const loss=makeLead('Lead perdido sintético',sales,'bi-lost@example.invalid','instagram');
sql(invoke('crm',{op:'move',id:loss,version:1,stage:'lost',reason:'=Motivo fictício'} ,undefined,sales));
sql(`update booking.crm_opportunities set stage='converted',owner='${sales.id}',version=2,budget_id='${budget}' where id='${lead}';
insert into booking.crm_history(opportunity_id,version,operation,stage,actor,owner,snapshot)
 values('${lead}',2,'move','converted','${admin.id}','${admin.id}','{}');`);
const commercial=section('commercial');
assert.equal(metric(commercial,'leads'),'2');
assert.equal(metric(commercial,'lost'),'1');
assert.equal(metric(commercial,'converted'),'1');
assert.equal(metric(commercial,'conversion'),'50.00');
assert.equal(metric(commercial,'ticket'),'10000');
assert.equal(commercial.details.rows.find((r)=>r.group==='owner').id,admin.id);
assert.equal(commercial.details.rows.find((r)=>r.group==='loss').label,'=Motivo fictício');
assert.equal(commercial.previous.open.state,'unavailable');
assert.equal(metric(section('commercial',{origin:'referral'}),'leads'),'1');
assert.equal(section('commercial',{},sales).metrics.approved.state,'unavailable');
assert.equal(section('commercial',{},sales).details.rows.some((r)=>r.group==='owner'),false);

const goal={section:'commercial',key:'leads',month,target:3,reason:'Meta fictícia da equipe',command:randomUUID()};
const goalWrite=(data,actor=admin)=>ctx(actor)+`select booking_api.admin_bi_goal(${json(data)});`;
assert.deepEqual(JSON.parse(sql(goalWrite(goal))),{saved:true});
assert.deepEqual(JSON.parse(sql(goalWrite(goal))),{saved:true});
sql(goalWrite({...goal,target:5}),'BK004');
sql(goalWrite(goal,sales),'42501');
assert.deepEqual(section('commercial').goals,[{month,key:'leads',target:3}]);
assert.equal(Number(sql('select count(*) from booking.appointments;')),Number(beforeReport)+4);
assert.equal(sql('select count(*) from booking.finance_titles;'),'2');
const identical=await Promise.all([concurrent(query({op:'report',section:'operations',period:'custom',from:operatingDay,to:operatingDay,professional:staff})),
  concurrent(query({op:'report',section:'operations',period:'custom',from:operatingDay,to:operatingDay,professional:staff}))]);
assert.equal(identical.every((r)=>!r.error&&JSON.parse(r.stdout).metrics.occupation.value==='33.33'),true);
console.log('✓ V22: DRE, caixa, competência, metas, atribuição, ocupação, coortes, estoque, laboratório, permissões, exportação e idempotência.');
