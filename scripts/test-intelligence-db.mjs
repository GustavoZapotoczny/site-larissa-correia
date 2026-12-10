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

function user(role,grants,staff=null){
  const id=randomUUID(),sid=randomUUID();
  sql(`insert into auth.users(id) values('${id}');
    insert into auth.sessions(id,user_id) values('${sid}','${id}');
    insert into booking.admin_users(user_id,role,active,professional_id,permissions)
      values('${id}',${quote(role)},true,${staff?quote(staff):'null'},array[${['admin.access',...grants].map(quote)}]);`);
  return {id,sid};
}
const admin=user('proprietario',['intelligence.read','intelligence.manage','bi.read','bi.financial','finance.read','controller.read','bi.inventory','inventory.read','inventory.manage']);
const basic=user('proprietario',['intelligence.read','bi.read','bi.financial','finance.read','controller.read']);
const noGrant=user('proprietario',['bi.read','bi.financial','finance.read','controller.read']);
const dentist=user('profissional',['patients.read','agenda.read','reception.read','bi.read','bi.operations','intelligence.read'],
  '10000000-0000-4000-8000-000000000001');
const ctx=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sid,aal}))};set role authenticated;`;
const statement=(actor,name,args='',aal)=>ctx(actor,aal)+`select booking_api.intelligence_${name}(${args});`;
const call=(actor,name,args='',err,aal)=>sql(statement(actor,name,args,aal),err);
const read=(actor,operation)=>JSON.parse(call(actor,'read',quote(operation)));
const start=(actor,q,key=randomUUID(),err)=>{const output=call(actor,'start',quote(key)+','+json(q),err);return output?JSON.parse(output):null;};
const finish=(actor,id,state='complete')=>call(actor,'finish',quote(id)+','+quote(state));
const q={section:'financial',metric:'cost',period:'month',regime:'accrual'};
assert.equal(sql('select test_environment from booking.clinic_settings'),'t');
assert.equal(sql("select count(*) from supabase_migrations.schema_migrations where version='20261210000300'"),'1');
for(const role of ['anon','authenticated','service_role']){
  sql(`set role ${role}; select * from booking.intelligence_history;`,'42501');
  sql(`set role ${role}; select * from booking.intelligence_policy_audit;`,'42501');
}
sql("set role anon; select booking_api.intelligence_read('options');",'42501');
call(noGrant,'read',quote('options'),'42501');
call(admin,'read',quote('options'),'42501','aal1');
assert.deepEqual(read(basic,'options').sections,['financial']);
assert.equal(read(basic,'options').policy,null);
assert.deepEqual(read(dentist,'options').sections,['operations']);
start(basic,{...q,section:'lab'},undefined,'42501');
start(admin,{...q,metric:'clinicalFinal'},undefined,'BK005');
start(admin,{...q,professional:randomUUID()},undefined,'BK005');
start(admin,{...q,period:'custom',from:'2026-01-01',to:'2028-01-01'},undefined,'BK005');

const vacant=start(admin,q);
// The V24 context for this fixture had no Portal grants. Its stored fingerprint
// must still match after exposing the separate Copilot grants in admin_context.
assert.equal(sql(`set request.jwt.claims=${quote(JSON.stringify({sub:admin.id,session_id:admin.sid,aal:'aal2'}))};
  select scope_hash=sha256(convert_to(booking.admin_context_v22()::text,'UTF8'))
  from booking.intelligence_history where actor='${admin.id}' and id='${vacant.id}';`),'t');
assert.equal(vacant.facts.sections[0].metrics.net.state,'empty');
assert.equal(vacant.facts.sections[0].metrics.net.value,null);
assert.equal(finish(basic,vacant.id),'f');
assert.deepEqual(read(basic,'history'),[]);
assert.equal(finish(admin,vacant.id,'degraded'),'t');
assert.equal(finish(admin,vacant.id),'f');
assert.equal(read(admin,'history')[0].state,'degraded');
assert.equal(call(basic,'delete',quote(vacant.id)),'0');

const supplier=randomUUID(),category=randomUUID(),title=randomUUID();
sql(`insert into booking.finance_catalog(id,kind,name) values('${supplier}','supplier','Fornecedor sintético privado'),('${category}','category','Categoria sintética');
insert into booking.finance_titles(id,kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id)
 values('${title}','payable','MARCADOR-PRIVADO','${supplier}','${category}',123456,0,0,0,current_date,'${admin.id}');
insert into booking.controller_recognition(title_id,effective_on,reason,actor)
 values('${title}',current_date,'MARCADOR-PRIVADO','${admin.id}');
insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
 select '${title}',a.id,c.id,'MARCADOR-PRIVADO','${admin.id}' from booking.controller_dimensions a,booking.controller_dimensions c
 where a.code='3' and c.kind='center' and c.code='GERAL';`);
const canonical=JSON.parse(sql(ctx(admin)+`select booking_api.admin_bi_query(${json({op:'report',section:'financial',period:'month',regime:'accrual'})});`));
const ready=start(admin,q);
assert.equal(ready.facts.sections[0].metrics.cost.value,'123456');
assert.deepEqual(ready.facts.sections[0].metrics.cost,canonical.metrics.cost);
assert.equal(ready.facts.sections[0].previous.cost.state,'empty');
assert.ok(!JSON.stringify(ready).includes('MARCADOR-PRIVADO'));
assert.equal('details' in ready.facts.sections[0],false);
assert.equal(finish(admin,ready.id),'t');
const total=start(admin,{...q,section:'executive',metric:'goals'});
assert.deepEqual(total.facts.sections.map((section)=>section.section),['financial','inventory']);
assert.equal(finish(admin,total.id),'t');
const avail=start(dentist,{...q,section:'operations',metric:'availability'});
assert.ok(avail.facts.availability.length<=7);
assert.equal('professional' in (avail.facts.availability[0]??{}),false);
assert.equal(finish(dentist,avail.id),'t');

const options=read(admin,'options'),policy=options.policy;
call(basic,'manage',json(policy),'42501');
assert.equal(call(admin,'manage',json({...policy,user_parallel:1,user_calls:2,clinic_calls:150})),'t');
const overlap=await Promise.all([concurrent(statement(basic,'start',quote(randomUUID())+','+json(q))),
  concurrent(statement(basic,'start',quote(randomUUID())+','+json(q)))]);
assert.equal(overlap.filter((x)=>!x.error).length,1);
assert.match(overlap.find((x)=>x.error).stderr,/BK023/);
const pending=JSON.parse(overlap.find((x)=>!x.error).stdout);
assert.equal(finish(basic,pending.id),'t');
const second=start(basic,q);
assert.equal(finish(basic,second.id),'t');
assert.equal(call(basic,'delete',quote(second.id)),'1');
start(basic,q,undefined,'BK023'); // Deletion cannot replenish the budget.
assert.equal(read(basic,'options').usage.calls,2);

sql(`update booking.admin_users set permissions=array_remove(permissions,'controller.read') where user_id='${basic.id}';`);
assert.deepEqual(read(basic,'history'),[]);
sql(`update booking.intelligence_receipts set created_at=now()-interval '8 days' where id='${ready.id}';`);
assert.equal(read(admin,'history').some((entry)=>entry.id===ready.id),false);
assert.equal(call(admin,'manage',json({...policy,enabled:false})),'t');
start(admin,q,undefined,'BK008');
assert.equal(sql(`select count(*) from booking.intelligence_history where id='${ready.id}';`),'0');
assert.equal(sql('select count(*) from booking.finance_titles;'),'1');
assert.equal(sql('select count(*) from booking.intelligence_policy_audit;'),'2');
console.log('✓ V24: isolamento V23, fontes e centavos V22, concorrência, orçamento, governança e retenção.');
