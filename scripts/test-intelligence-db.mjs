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
const availabilityGrants=['patients.read','agenda.read','reception.read','bi.read','bi.operations','intelligence.read'];
const dentist=user('profissional',availabilityGrants,'10000000-0000-4000-8000-000000000001');
const dentistB=user('profissional',availabilityGrants,'10000000-0000-4000-8000-000000000002');
const noAgenda=user('proprietario',availabilityGrants.filter((grant)=>grant!=='agenda.read'));
const commercial=user('proprietario',['intelligence.read','bi.read','bi.commercial','bi.goals','patients.read','crm.read','crm.write','crm.values','budgets.read']);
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

const previousTitle=randomUUID();
sql(`insert into booking.finance_titles(id,kind,description,supplier_id,category_id,original,discount,surcharge,entry,competency,author_id,created_at)
 values('${previousTitle}','payable','Custo anterior fictício','${supplier}','${category}',34567,0,0,0,
   date_trunc('month',current_date)::date-1,'${admin.id}',date_trunc('month',current_date)-interval '12 hours');
insert into booking.controller_recognition(title_id,effective_on,reason,actor)
 values('${previousTitle}',date_trunc('month',current_date)::date-1,'Fixture V25.7','${admin.id}');
insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
 select '${previousTitle}',a.id,c.id,'Fixture V25.7','${admin.id}' from booking.controller_dimensions a,booking.controller_dimensions c
 where a.code='3' and c.kind='center' and c.code='GERAL';`);
const compared=start(admin,q);
const accrual=compared.facts.sections[0];
assert.equal(Number(accrual.metrics.cost.value)-Number(accrual.previous.cost.value),123456-34567);
assert.deepEqual(accrual.metrics.net,{state:'value',value:'0'});
assert.deepEqual(accrual.metrics.cashNet,{state:'empty',value:null});
assert.equal(finish(admin,compared.id),'t');
const cash=start(admin,{...q,regime:'cash'});
assert.equal(cash.facts.sections[0].metrics.cost.state,'empty');
assert.equal(finish(admin,cash.id),'t');

const staffA='10000000-0000-4000-8000-000000000001';
const staffB='10000000-0000-4000-8000-000000000002';
const visitDay='2009-07-14';
const patient=randomUUID();
sql(`insert into booking.patients(id,full_name,phone) values('${patient}','Paciente fictício V25.7','+5510000025700');
insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
 values('${staffA}',2,'08:00','12:00',daterange('${visitDay}','${visitDay}'::date+1,'[)'),true);
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
 select v.id,'${patient}',v.staff,s.id,v.start_time,v.start_time+interval '30 minutes',
  tstzrange(v.start_time,v.start_time+interval '30 minutes','[)'),'TST-'||upper(replace(v.id::text,'-','')),'seed-teste','qa-v257','solicitado'
 from (values ('${randomUUID()}'::uuid,'${staffA}'::uuid,'${visitDay} 09:00:00-03'::timestamptz),
              ('${randomUUID()}'::uuid,'${staffB}'::uuid,'${visitDay} 10:00:00-03'::timestamptz)) v(id,staff,start_time)
 cross join (select id from booking.services where slug='avaliacao-geral' and online and active) s;
update booking.appointments set status='confirmado' where patient_id='${patient}';
update booking.appointments set status='concluido' where patient_id='${patient}';`);
const opQuery={...q,section:'operations',metric:'occupation',period:'custom',from:visitDay,to:visitDay};
const scoped=start(dentist,opQuery);
const scopeMetrics=scoped.facts.sections[0].metrics;
assert.equal(Number(scopeMetrics.occupation.value),100*30/(4*60));
assert.equal(scopeMetrics.completed.value,'1');
assert.equal(scopeMetrics.noShow.value,'0');
assert.equal(finish(dentist,scoped.id),'t');
const operations=user('proprietario',['intelligence.read','bi.read','bi.operations','agenda.read','patients.read','reception.read']);
const clinicOperations=start(operations,opQuery);
assert.equal(clinicOperations.facts.sections[0].metrics.completed.value,'2');
assert.equal(finish(operations,clinicOperations.id),'t');

const estimates=[50000,70000];
for(const estimate of estimates){
  const lead={op:'create',name:`Lead fictício ${estimate}`,email:`lead-${estimate}@example.invalid`,origin:'referral',channel:'phone',
    priority:'normal',interest:'Interesse fictício V25.7',estimate};
  sql(ctx(commercial)+`select booking_api.admin_crm_write(${quote(randomUUID())},${json(lead)});`);
}
const month=sql("select date_trunc('month',now() at time zone 'America/Sao_Paulo')::date;");
const goal={section:'commercial',key:'leads',month,target:3,reason:'Meta fictícia V25.7',command:randomUUID()};
sql(ctx(commercial)+`select booking_api.admin_bi_goal(${json(goal)});`);
const commercialQuery={...q,section:'commercial',metric:'estimate'};
const pipeline=start(commercial,commercialQuery);
const commercialFacts=pipeline.facts.sections[0];
assert.equal(Number(commercialFacts.metrics.estimate.value),estimates[0]+estimates[1]);
assert.equal(Number(commercialFacts.metrics.leads.value),estimates.length);
assert.equal(Number(commercialFacts.metrics.conversion.value),0);
assert.deepEqual(commercialFacts.metrics.approved,{state:'empty',value:null});
assert.deepEqual(commercialFacts.goals,[{month,key:'leads',target:3}]);
assert.equal(finish(commercial,pipeline.id),'t');
sql(`update booking.admin_users set permissions=array_remove(permissions,'crm.values') where user_id='${commercial.id}';`);
assert.deepEqual(read(commercial,'history'),[]);
const masked=start(commercial,commercialQuery);
assert.deepEqual(masked.facts.sections[0].metrics.estimate,{state:'unavailable',value:null});
assert.equal(finish(commercial,masked.id),'t');

const total=start(admin,{...q,section:'executive',metric:'goals'});
assert.deepEqual(total.facts.sections.map((section)=>section.section),['financial','inventory']);
assert.equal(finish(admin,total.id),'t');
const availabilityQuery={...q,section:'operations',metric:'availability'};
function availability(actor) {
  const response=start(actor,availabilityQuery);
  assert.equal(finish(actor,response.id),'t');
  return response.facts.availability;
}
const service="booking.online_service('avaliacao-geral')";
const today=sql("select (statement_timestamp() at time zone (booking.test_clinic()).timezone)::date;");
const idSql=`select (${service}).id`;
const configuredService=sql(idSql);
const general="where slug='avaliacao-geral'";
const clinicAvailability=availability(operations);
const professionalAvailability=availability(dentist);
assert.ok(professionalAvailability.length>0&&professionalAvailability.length<=7);
assert.ok(professionalAvailability.every((entry)=>Object.keys(entry).sort().join(',')==='day,times'));
assert.deepEqual(availability(dentistB),[]);
start(noAgenda,availabilityQuery,undefined,'42501');

const futureDay=professionalAvailability.find(({day})=>day>today)?.day;
assert.ok(futureDay);
const publicSlots=JSON.parse(sql(`select booking_api.availability('avaliacao-geral','${futureDay}','${futureDay}',false);`));
assert.deepEqual(clinicAvailability.find(({day})=>day===futureDay)?.times,publicSlots.map(({inicio})=>inicio));
const scheduler=user('proprietario',['agenda.read','agenda.create']);
const agenda=JSON.parse(sql(ctx(scheduler)+
  `select booking_api.admin_agenda_availability(('${configuredService}')::uuid,'${staffA}','${futureDay}',null);`));
assert.deepEqual(professionalAvailability.find(({day})=>day===futureDay)?.times,agenda);

// Another active service can have this treatment slug. It is irrelevant to the exact public slug.
sql(`insert into booking.services(slug,display_name,treatment_slug,duration_minutes,active,online)
  values('outra-avaliacao','Outra avaliação fictícia','avaliacao-geral',80,true,true);`);
sql(`insert into booking.services(slug,display_name,duration_minutes,active,online)
  values('avaliacao-geral','Duplicata fictícia',30,true,true);`,'23505');
assert.deepEqual(availability(dentist).filter(({day})=>day>today),professionalAvailability.filter(({day})=>day>today));
for(const [change,restore] of [['online=false','online=true'],['active=false','active=true'],
  ["slug='avaliacao-geral-desconfigurada'","slug='avaliacao-geral'"]]){
  sql(`update booking.services set ${change} ${general};`);
  assert.deepEqual(availability(dentist),[]);
  sql(idSql,'BK002');
  sql(`update booking.services set ${restore} where id='${configuredService}';`);
}

const block=sql(`insert into booking.schedule_blocks(professional_id,starts_at,ends_at,kind)
  select professional_id,lower(occupied),upper(occupied),'indisponibilidade'
  from booking.available_slots(${service},booking.test_clinic(),'${futureDay}','${futureDay}',now(),'${staffA}')
  order by starts_at limit 1 returning id;`);
assert.ok(block);
const blocked=availability(dentist).find(({day})=>day===futureDay)?.times??[];
assert.ok(blocked.length<agenda.length);
assert.ok(blocked.every((time)=>agenda.includes(time)));
sql(`update booking.clinic_settings set booking_enabled=false;`);
start(dentist,availabilityQuery,undefined,'BK001');
sql(`update booking.clinic_settings set booking_enabled=true;`);
console.log('Disponibilidade geral conferida no Copilot, na Agenda e no agendamento público.');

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
assert.equal(sql('select count(*) from booking.finance_titles;'),'2');
assert.equal(sql('select count(*) from booking.crm_opportunities;'),'2');
assert.equal(sql(`select count(*) from booking.appointments where patient_id='${patient}' and status='concluido';`),'2');
assert.equal(sql('select count(*) from booking.intelligence_policy_audit;'),'2');
console.log('✓ Copilot: cálculos independentes, períodos, caixa, ocupação, estimativa, metas, escopo, concorrência, orçamento e retenção.');
