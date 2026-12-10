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

assert.equal(sql('select test_environment from booking.clinic_settings'),'t');
assert.equal(sql("select exists (select 1 from supabase_migrations.schema_migrations where version='20261209000400')"),'t');
const [today,closed]=JSON.parse(sql("select jsonb_build_array(d,booking.controller_month(d-40)) from (select (now() at time zone 'America/Sao_Paulo')::date d) t"));
const prof='10000000-0000-4000-8000-000000000001',otherProf='10000000-0000-4000-8000-000000000002';
const bookingService='20000000-0000-4000-8000-000000000001';
function user(role,permissions,professional=null){
  const id=randomUUID(),sid=randomUUID();
  sql(`insert into auth.users(id) values('${id}');
    insert into auth.sessions(id,user_id) values('${sid}','${id}');
    insert into booking.admin_users(user_id,role,professional_id,permissions,active)
    values('${id}',${quote(role)},${professional?quote(professional):'null'},array[${['admin.access','admin.finance',...permissions].map(quote)}],true);`);
  return {id,sid};
}
const dentistGrants=['clinical.read','lab.read','lab.request','lab.inspect','lab.install','inventory.read','inventory.consume','patients.read'];
const dentist=user('profissional',dentistGrants,prof),other=user('profissional',dentistGrants,otherProf);
const owner=user('proprietario',['lab.read','lab.manage','lab.operate','lab.receive','lab.inspect','lab.schedule','lab.finance','agenda.read','agenda.create','patients.read','patients.link',
  'finance.read','finance.manage','finance.create','finance.pay','controller.read','controller.classify','controller.close','inventory.read','inventory.manage','inventory.purchase','inventory.receive']);
const finance=user('operador',['lab.read','lab.finance','finance.read','finance.create','finance.pay','controller.read','controller.classify']);
const reception=user('recepcao',['lab.read','lab.operate','lab.receive','lab.schedule','agenda.read','agenda.create','patients.read','patients.link']);
const ctx=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sid,aal}))};set role authenticated;`;
const call=(command,key=randomUUID(),actor=owner,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_lab_write('${key}',${json(command)});`;
const save=(command,actor=owner,key)=>JSON.parse(sql(call(command,key,actor))).id;
const error=(command,code,actor=owner)=>sql(call(command,undefined,actor),code);
const query=(data,actor=owner,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_lab_query(${json(data)});`;
const read=(data,actor=owner)=>JSON.parse(sql(query(data,actor))||'null');
const linked=(module,cmd,actor=owner)=>sql(ctx(actor)+`select booking_api.admin_${module}_write('${randomUUID()}',${json(cmd)});`);
const v19=(cmd,actor=owner)=>JSON.parse(linked('inventory',cmd,actor)).id;
const dre=(regime)=>JSON.parse(sql(ctx(owner)+`select booking_api.admin_controller_query(${json({op:'report',date:today,regime})});`));
const note='Confirmação fictícia V20';

for(const role of ['anon','authenticated','service_role']){
  for(const table of ['lab_orders','lab_order_versions','lab_payables','lab_costs','lab_current_partners','lab_stock_links']){
    sql(`set role ${role};select * from booking.${table};`,'42501');
  }
}
sql(query({op:'options'},dentist,'aal1'),'42501');
sql(ctx(finance)+"select booking_api.admin_clinical_list('');",'42501');
const supplier=linked('finance',{op:'catalog',kind:'supplier',name:'Parceiro laboratorial fictício'});
const category=linked('finance',{op:'catalog',kind:'category',name:'Despesa laboratorial fictícia'});
const center=read({op:'options'},finance).centers[0].id;
const partner={op:'partner',supplier,version:0,specialties:'Prótese fictícia',contact:'Contato fictício',email:'contato@example.invalid',days:7,active:true};
assert.equal(save(partner),supplier);
error(partner,'BK010');
const service=save({op:'service',supplier,version:0,code:'V20-SIM',name:'Trabalho laboratorial fictício',price:9150,days:9,active:true});
assert.equal(read({op:'partner-history',id:supplier}).catalog[0].reference_price,9150);

const patient=randomUUID(),appointment=randomUUID(),record=randomUUID(),plan=randomUUID(),item=randomUUID(),procedure=randomUUID();
sql(`insert into booking.patients(id,full_name,phone) values('${patient}','Paciente Fictício Laboratório','+5510000000200');
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
select '${appointment}','${patient}','${prof}','${bookingService}',t,t+interval '15 minutes',tstzrange(t,t+interval '15 minutes','[)'),
 'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v20','solicitado'
from (select greatest(now()-interval '1 minute',date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') t) q;
update booking.appointments set status='confirmado' where id='${appointment}';
insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at)
 select id,professional_id,starts_at,starts_at from booking.appointments where id='${appointment}';
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
 values('${record}','${patient}','${prof}','${appointment}','${dentist.id}','draft','{}');
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
 values('${plan}','${patient}','${prof}','${record}','Plano sintético V20','${dentist.id}');
insert into booking.treatment_procedures(id,code,name,category,description,price)
 values('${procedure}','V20-SYN','Procedimento fictício','Teste','Fixture',0);
insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
 values('${item}','${plan}','${procedure}',11,'{}',1,'routine',1,'');`);
assert.equal(read({op:'options',plan},dentist).plans[0].items[0].id,item);
const create={op:'create',plan,item,appointment,service,teeth:[11,12],material:'Resina fictícia',shade:'A2',technical:'Nota técnica fictícia',
  references:[{kind:'stl',code:'STL-FICTICIO-001'}],quantity:2,price:9100};
error(create,'BK009',other);
error({...create,teeth:[59]},'BK005',dentist);
error({...create,references:[{kind:'stl',code:'https://example.invalid/model'}]},'BK005',dentist);
const key=randomUUID(), id=save(create,dentist,key);
assert.equal(save(create,dentist,key),id);
assert.equal(read({op:'recover',id:key},dentist).id,id);
assert.equal(read({op:'recover',id:key},other),null);
sql(call({...create,price:9000},key,dentist),'BK004');
const order=(actor=owner)=>read({op:'order',id},actor);
const edit={op:'edit',id,version:1,material:create.material,shade:'A3',arch:'upper',quantity:2,price:9150,reason:note};
save(edit,dentist);
assert.equal(order(dentist).versions[1].specification.shade,'A2');
assert.equal(order(finance).patient,null);
assert.equal(order(finance).origin_appointment,null);
assert.equal(order(finance).versions[0].specification,null);
assert.equal(read({op:'orders',patient},dentist).length,1);
sql(query({op:'orders',patient},finance),'42501');
sql(query({op:'order',id},other),'BK009');
const transition=(state,extra={})=>({op:'transition',id,version:order().version,state,date:today,reason:note,...extra});
error(transition('received'),'BK008',reception);
const requested=transition('requested'),requestKey=randomUUID();
save(requested,dentist,requestKey);
assert.equal(save(requested,dentist,requestKey),id);
error({...edit,version:order().version},'BK008',dentist);
const send=transition('sent');
const race=await Promise.all([concurrent(call(send,undefined,owner)),concurrent(call(send,undefined,reception))]);
assert.equal(race.filter(({error})=>!error).length,1);
assert.match(race.find(({error})=>error).stderr,/BK010/);
save(transition('production'),reception);
save(transition('proof'),owner);
const slot=JSON.parse(sql(`select jsonb_build_object('date',day,'time',to_char(starts_at at time zone 'America/Sao_Paulo','HH24:MI'))
 from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),current_date+1,current_date+20,now())
 where professional_id='${prof}' order by starts_at limit 1;`));
const scheduled=save({op:'schedule',id,version:order().version,kind:'proof',service:bookingService,...slot},reception);
assert.equal(order().appointments[0].id,scheduled);
save({op:'event',id,version:order().version,kind:'proof',date:today,appointment,reason:note},dentist);
save(transition('adjustment'),dentist);
assert.equal(order().events.filter((e)=>e.kind==='rework').length,1);
save(transition('finished'),reception);
save(transition('received'),reception);
assert.equal(sql(`select performed_at is null from booking.treatment_plan_items where id='${item}';`),'t');
const divergence=save({op:'event',id,version:order().version,kind:'divergence',reason:note},dentist);
error(transition('checked'),'BK008',dentist);
save({op:'event',id,version:order().version,kind:'resolved',related:divergence,reason:note},dentist);
save(transition('checked'),owner);
error(transition('installed',{appointment,confirm:false}),'BK005',dentist);
error(transition('installed',{appointment,confirm:true}),'42501',owner);

const material=v19({op:'material',code:'LAB-MAT',name:'Insumo fictício de laboratório',description:'',category:'Teste',manufacturer:'Fictício',
  purchaseUnit:'un',consumptionUnit:'un',conversion:1000,minimum:0,maximum:5000,location:'Bancada',reason:note});
v19({op:'move',kind:'purchase',id:material,quantity:3000,amount:301,date:today,reason:note});
const lot=sql(`select id from booking.inventory_lots where material_id='${material}';`);
const stock=save({op:'consume',id,version:order().version,appointment,lot,quantity:1000,center,date:today,confirm:true,reason:note},dentist);
assert.equal(order(dentist).stock[0].id,stock);
assert.equal(dre('accrual').direct,-100);
const payable={op:'payable',id,version:order().version,center,category,due:today,date:today,parts:2,reason:note};
const bill=save(payable,finance);
error(payable,'BK010',finance);
assert.equal(order(finance).payable,bill);
assert.equal(dre('accrual').direct,-100);
sql(ctx(owner)+`select booking_api.admin_controller_write('${randomUUID()}',${json({op:'recognize',id:bill,date:today,reason:note})});`,'BK008');
const cost={op:'cost',id,version:order().version,center,date:today,reason:note};
linked('controller',{op:'close',date:closed,reason:note});
error({...cost,date:closed},'BK018',finance);
save(cost,finance);
error(cost,'BK010',finance);
assert.equal(dre('accrual').direct,-18400);
const installment=sql(`select id from booking.finance_installments where title_id='${bill}' and number=1;`);
const bank=sql("select id from booking.finance_catalog where code='bank'"),pix=sql("select id from booking.finance_catalog where code='pix'");
linked('finance',{op:'pay',id:installment,date:today,amount:9150,account:bank,method:pix},finance);
assert.equal(dre('cash').direct,-9150);
assert.equal(dre('accrual').direct,-18400);
save(transition('installed',{appointment,confirm:true}),dentist);
assert.equal(order().state,'installed');
assert.equal(order(dentist).versions[0].appointment,appointment);
error({...edit,version:order().version},'BK008',dentist);
save({op:'event',id,version:order().version,kind:'warranty',reason:note},owner);
assert.equal(sql(`select count(*) from booking.lab_payables where order_id='${id}';`),'1');
assert.equal(read({op:'metrics'},finance).cost,18300);
assert.equal(read({op:'metrics'},finance).reworks,1);
sql(`delete from booking.lab_order_versions where order_id='${id}';`,'BK022');
console.log('✓ V20: cadastro, versões e transições, vínculo clínico e Agenda, ocorrências, estoque, contas a pagar, DRE, AAL2, RLS, concorrência e idempotência.');
