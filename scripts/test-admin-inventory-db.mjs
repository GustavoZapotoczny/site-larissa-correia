import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database=process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database??'',/^icon_booking_test_[a-f0-9]{12}$/);
const args=['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const quote=(value)=>"'"+String(value).replaceAll("'","''")+"'";
const json=(value)=>quote(JSON.stringify(value))+'::jsonb';
const source=(statement)=>'\\set VERBOSITY verbose\n'+statement+'\n';
function sql(statement,expected){
  const r=spawnSync('docker',args,{input:source(statement),encoding:'utf8',timeout:15000});
  if(expected){assert.notEqual(r.status,0);assert.match(r.stderr,new RegExp('ERROR:\\s+'+expected));}
  else assert.equal(r.status,0,r.stderr);
  return r.stdout.trim();
}
function parallel(statement){
  return new Promise((resolve,reject)=>{
    const child=execFile('docker',args,{timeout:15000},(error,stdout,stderr)=>resolve({error,stdout,stderr}));
    child.stdin.on('error',reject);
    child.stdin.end(source(statement));
  });
}

assert.equal(sql("select test_environment from booking.clinic_settings"),'t');
assert.equal(sql("select exists(select 1 from supabase_migrations.schema_migrations where version='20261209000300')"),'t');
const grants=['inventory.read','inventory.manage','inventory.purchase','inventory.receive','inventory.consume','inventory.adjust','inventory.payable',
  'finance.read','finance.create','finance.pay','finance.manage','controller.read','controller.close','controller.classify'];
const staff='10000000-0000-4000-8000-000000000001',otherStaff='10000000-0000-4000-8000-000000000002';
function account(role,permissions,professional=null){
  const id=randomUUID(),sid=randomUUID();
  sql(`insert into auth.users(id) values('${id}');
    insert into auth.sessions(id,user_id) values('${sid}','${id}');
    insert into booking.admin_users(user_id,role,professional_id,permissions,active)
    values('${id}',${quote(role)},${professional?quote(professional):'null'},array[${['admin.access','admin.finance',...permissions].map(quote)}],true);`);
  return {id,sid};
}
const owner=account('proprietario',grants);
const finance=account('operador',grants);
const reception=account('recepcao',grants);
const dentist=account('profissional',grants,staff);
const other=account('profissional',grants,otherStaff);
const ctx=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sid,aal}))};set role authenticated;`;
const call=(cmd,key=randomUUID(),actor=owner,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_inventory_write('${key}',${json(cmd)});`;
const save=(cmd,key,actor)=>JSON.parse(sql(call(cmd,key,actor))).id;
const status=(cmd,code,actor=owner)=>sql(call(cmd,undefined,actor),code);
const query=(data,actor=owner,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_inventory_query(${json(data)});`;
const read=(data,actor)=>JSON.parse(sql(query(data,actor))||'null');
const base=(name,cmd,actor=owner)=>sql(ctx(actor)+`select booking_api.admin_${name}_write('${randomUUID()}',${json(cmd)});`);
const report=(regime,day)=>JSON.parse(sql(ctx(owner)+`select booking_api.admin_controller_query(${json({op:'report',date:day,regime})});`));
const [today,tomorrow,later,yesterday,closedMonth]=JSON.parse(sql(`select jsonb_build_array(d,d+1,d+30,d-1,booking.controller_month(d-40))
  from (select (now() at time zone 'America/Sao_Paulo')::date d) x;`));
const center=read({op:'options'}).centers[0].id;
const supplier=base('finance',{op:'catalog',kind:'supplier',name:'Fornecedor fictício de estoque'});
const category=base('finance',{op:'catalog',kind:'category',name:'Compra fictícia de materiais'});
const reason='Lançamento fictício testado';
const materialInput={op:'material',code:'GAZE-TESTE',barcode:'7890000000111',name:'Gaze fictícia',category:'Insumos sintéticos',
  manufacturer:'Fabricante fictício',purchaseUnit:'caixa',consumptionUnit:'un',conversion:10000,
  minimum:1000,maximum:20000,location:'Armário de teste',tracksLot:true,tracksExpiry:true,supplier,reason};
const key=randomUUID();
const material=save(materialInput,key);
assert.equal(save(materialInput,key),material);
assert.equal(read({op:'recover',id:key}).id,material);
assert.equal(read({op:'recover',id:key},reception),null);
sql(call({...materialInput,name:'Outro material'},key),'BK004');
sql(call(materialInput,undefined,owner,'aal1'),'42501');
sql(query({op:'options'},owner,'aal1'),'42501');
sql(query({op:'orders'},dentist),'42501');
sql(ctx(finance)+"select booking_api.admin_clinical_list('');",'42501');
for(const role of ['anon','authenticated','service_role']){
  for(const table of ['inventory_materials','inventory_movements','inventory_payables','inventory_templates','inventory_lot_balance']){
    sql(`set role ${role}; select * from booking.${table};`,'42501');
  }
}
const po=save({op:'order',supplier,expected:today,freight:100,items:[{material,quantity:2000,price:1001,discount:101}],reason});
const purchase=()=>read({op:'orders',id:po})[0];
assert.equal(purchase().total,2001);
assert.equal(purchase().items[0].quantity,20000);
assert.equal(purchase().items[0].purchase_quantity,2000);
const line=purchase().items[0].id;
assert.equal(read({op:'orders',id:po},reception)[0].total,null);
status({op:'move',kind:'purchase',id:material,quantity:1000,amount:100,date:today,lotCode:'AVULSO',expiry:later,reason},'42501',reception);
const receive={op:'receive',id:line,quantity:5000,date:today,lotCode:'L1',expiry:tomorrow,reason};
const receipt=save(receive,undefined,reception);
assert.equal(purchase().status,'partial');
assert.equal(purchase().items[0].received,5000);
assert.equal(purchase().items[0].receipts[0].value,500);
const payable={op:'payable',id:receipt,categoryId:category,due:today,parts:2,reason};
status(payable,'42501',reception);
const bill=save(payable,undefined,finance);
assert.equal(sql(`select total from booking.finance_titles where id='${bill}';`),'500');
assert.equal(sql(`select string_agg(amount::text,',' order by number) from booking.finance_installments where title_id='${bill}';`),'250,250');
status(payable,'BK010',finance);
assert.equal(report('accrual',today).direct,0);
sql(ctx(owner)+`select booking_api.admin_controller_write('${randomUUID()}',${json({op:'recognize',id:bill,date:today,reason})});`,'BK008');
const second=save({...receive,quantity:15000,lotCode:'L2',expiry:later},undefined,reception);
assert.equal(purchase().status,'received');
assert.equal(purchase().items[0].receipts.find(({id})=>id===second).value,1501);
status({...receive,quantity:1000},'BK008');
const findLot=(code)=>read({op:'lots',id:material}).find((lot)=>lot.code===code).id;
const stock=()=>read({op:'materials',id:material})[0];
const first=findLot('L1'), last=findLot('L2');
assert.equal(stock().inventory_value,2001);
assert.equal(read({op:'materials',id:material},dentist)[0].inventory_value,null);
const expired=save({op:'move',kind:'purchase',id:material,quantity:1000,amount:400,date:today,lotCode:'VENCIDO',expiry:yesterday,reason});
const expiredLot=findLot('VENCIDO');
const consume={op:'move',kind:'consume',id:first,quantity:1000,date:today,center,confirm:true,reason};
status({...consume,id:expiredLot},'BK008');
status({...consume,id:last},'BK008');
save({op:'block',id:first,blocked:true,reason});
status(consume,'BK008');
save({op:'block',id:first,blocked:false,reason});
save({op:'reverse',id:expired,date:today,reason});
status({...consume,confirm:false},'BK005');
status({...consume,quantity:5001},'BK008');
const procedure=randomUUID(),patient=randomUUID(),appointment=randomUUID();
sql(`insert into booking.patients(id,full_name,phone) values('${patient}','Paciente fictício de estoque','+5510000000980');
insert into booking.treatment_procedures(id,code,name,category,description,price) values('${procedure}','V19-SIM','Procedimento fictício','Teste','Fixture',0);
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
select '${appointment}','${patient}','${staff}','20000000-0000-4000-8000-000000000001',
  t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v19','solicitado'
from (select now()-interval '101 days' t) q;
update booking.appointments set status='confirmado' where id='${appointment}';
insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at)
select id,professional_id,starts_at,starts_at,ends_at from booking.appointments where id='${appointment}';`);
save({op:'template',id:material,procedure,quantity:1000,active:true,reason});
assert.equal(read({op:'templates',id:procedure},dentist)[0].quantity,1000);
assert.equal(stock().balance,20000);
assert.equal(report('accrual',today).direct,0);
status({...consume,appointment,procedure},'42501',other);
status(consume,'BK009',dentist);
const r=await Promise.all([
  parallel(call({...consume,quantity:4000,appointment,procedure},undefined,dentist)),
  parallel(call({...consume,quantity:4000,appointment,procedure},undefined,owner)),
]);
assert.equal(r.filter((row)=>!row.error).length,1);
assert.match(r.find((row)=>row.error).stderr,/BK008/);
const consumed=JSON.parse(r.find((row)=>!row.error).stdout).id;
assert.equal(stock().balance,16000);
assert.equal(stock().inventory_value,1601);
assert.equal(report('accrual',today).direct,-400);
assert.equal(report('cash',today).direct,0);
assert.equal(read({op:'movements',kind:'consume'},other).length,0);
assert.equal(read({op:'movements',kind:'consume'},dentist)[0].value,null);
assert.equal(sql(`select patient_id||':'||professional_id from booking.inventory_movements where id='${consumed}';`),patient+':'+staff);
status({op:'return',id:consumed,date:today,reason},'42501',other);
save({op:'return',id:consumed,date:today,reason},undefined,dentist);
assert.equal(report('accrual',today).direct,0);
assert.equal(stock().inventory_value,2001);
const paymentPart=sql(`select id from booking.finance_installments where title_id='${bill}' and number=1`);
const bank=sql("select id from booking.finance_catalog where code='bank'");
const pix=sql("select id from booking.finance_catalog where code='pix'");
base('finance',{op:'pay',id:paymentPart,date:today,account:bank,method:pix,amount:250});
assert.equal(report('cash',today).direct,-250);
assert.equal(report('accrual',today).direct,0);
const count=save({op:'count',id:first,quantity:4000,reason});
save({op:'move',kind:'loss',id:first,quantity:1000,date:today,center,reason});
status({op:'approve',id:count,date:today,center,reason},'BK010');
const adjustment=save({op:'count',id:first,quantity:3000,reason});
save({op:'approve',id:adjustment,date:today,center,reason});
assert.equal(stock().balance,18000);
assert.equal(report('accrual',today).direct,-200);
assert.ok(read({op:'counts'}).some((row)=>row.id===adjustment&&row.approved_at));
sql(`delete from booking.inventory_movements where id='${consumed}';`,'BK022');
// A count can report stock without granting authorization to invent its initial valuation.
const emptyMaterial=save({...materialInput,code:'SEM-SALDO-TESTE',barcode:'7890000000112'});
const intake={op:'move',kind:'purchase',id:emptyMaterial,quantity:1000,amount:179,date:today,lotCode:'COST-1',expiry:later,reason};
save(intake);
const lotId=sql(`select id from booking.inventory_lots where material_id='${emptyMaterial}' and code='COST-1'`);
save({op:'move',kind:'loss',id:lotId,quantity:1000,date:today,center,reason});
const found=save({op:'count',id:lotId,quantity:2000,reason});
const denied=status({op:'approve',id:found,date:today,center,reason},'BK008');
assert.equal(denied,'');
assert.equal(sql(`select balance||':'||inventory_value from booking.inventory_material_balance where id='${emptyMaterial}'`),'0:0');
assert.equal(sql(`select count(*) from booking.inventory_count_approvals where count_id='${found}'`),'0');
assert.equal(sql(`select count(*) from booking.inventory_movements where material_id='${emptyMaterial}'`),'2');
save({...intake,quantity:2000,amount:357});
assert.equal(sql(`select balance||':'||inventory_value from booking.inventory_material_balance where id='${emptyMaterial}'`),'2000:357');
const otherPo=save({op:'order',supplier,expected:today,freight:0,items:[{material,quantity:1000,price:1000,discount:0}],reason});
save({op:'cancel',id:otherPo,reason});
assert.equal(read({op:'orders',id:otherPo})[0].status,'cancelled');
base('controller',{op:'close',date:closedMonth,reason});
status({...consume,date:closedMonth},'BK018');
assert.ok(read({op:'summary'}).period.some((row)=>row.material===materialInput.name&&row.consumed===0&&row.lost===1000));
console.log('✓ V19: unidades, lotes/FEFO, custo médio, compras, contas a pagar e DRE, escopo clínico, contagens, concorrência, períodos, AAL2 e RLS.');
