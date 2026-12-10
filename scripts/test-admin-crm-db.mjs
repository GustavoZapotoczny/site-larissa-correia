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
const prof='10000000-0000-4000-8000-000000000001', otherProf='10000000-0000-4000-8000-000000000002';
const service='20000000-0000-4000-8000-000000000001';
assert.equal(sql('select test_environment from booking.clinic_settings'),'t');
assert.equal(sql("select exists (select 1 from supabase_migrations.schema_migrations where version='20261209000500')"),'t');
const today=sql("select (now() at time zone 'America/Sao_Paulo')::date");
const yesterday=sql(`select '${today}'::date-1`);
const operations=['crm.read','crm.write','patients.read','patients.link','requests.read','agenda.read','budgets.read'];
const owner=user('proprietario',[...operations,'crm.values','crm.assign','crm.privacy','crm.campaign']);
const sales=user('recepcao',operations);
const unrelated=user('recepcao',operations);
const dentist=user('profissional',['crm.care','crm.read','clinical.read','patients.read','agenda.read'],prof);
const outsider=user('profissional',['crm.care','crm.read','clinical.read','patients.read','agenda.read'],otherProf);
const finance=user('operador',['crm.read','crm.values','patients.read','finance.read']);
const ctx=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sid,aal}))};set role authenticated;`;
const call=(command,key=randomUUID(),actor=owner)=>ctx(actor)+`select booking_api.admin_crm_write('${key}',${json(command)});`;
const save=(command,actor=owner,key)=>JSON.parse(sql(call(command,key,actor))).id;
const error=(command,code,actor=owner)=>sql(call(command,undefined,actor),code);
const query=(data,actor=owner,aal='aal2')=>ctx(actor,aal)+`select booking_api.admin_crm_query(${json(data)});`;
const read=(data,actor=owner)=>JSON.parse(sql(query(data,actor))||'null');
for(const table of ['crm_opportunities','crm_history','crm_contacts','crm_tasks','crm_task_history','crm_preferences','crm_campaigns','crm_campaign_history','crm_commands']){
  for(const role of ['anon','authenticated','service_role'])sql(`set role ${role};select * from booking.${table};`,'42501');
}
sql('set role anon;select booking_api.admin_crm_query('+json({op:'list'})+');','42501');
sql(query({op:'list'},owner,'aal1'),'42501');
sql(query({op:'list'},finance),'42501');
sql(ctx(owner)+"select booking.crm_promotional_allowed(null,null);",'42501');

const patient=randomUUID(),appointment=randomUUID(),record=randomUUID(),plan=randomUUID(),budget=randomUUID(),wrongPatient=randomUUID();
sql(`insert into booking.patients(id,full_name,phone,email) values
  ('${patient}','Paciente Sintético CRM','+5510000002111','v21-paciente@example.invalid'),
  ('${wrongPatient}','Outro Paciente Fictício','+5510000002112',null);
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
select '${appointment}','${patient}','${prof}','${service}',t,t+interval '15 minutes',tstzrange(t,t+interval '15 minutes','[)'),
  'TST-'||upper(replace('${appointment}','-','')),'web-teste','qa-v21','solicitado'
from (select now()-interval '30 days' t) q;
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
  values('${record}','${patient}','${prof}','${appointment}','${dentist.id}','draft','{"private":"DETALHE-PRIVADO-CRM"}');
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
  values('${plan}','${patient}','${prof}','${record}','Plano fictício V21','${dentist.id}');
insert into booking.treatment_budgets(id,plan_id,author_id) values('${budget}','${plan}','${dentist.id}');
insert into booking.treatment_budget_versions(budget_id,version,status,terms,author_id,operation)
  values('${budget}',1,'draft','{"total":128000}','${dentist.id}','create');`);

const lead={op:'create',name:'Lead sintético único',phone:'+5510000002113',email:'lead-v21@example.invalid',interest:'Avaliação fictícia',
  priority:'normal',origin:'instagram',channel:'instagram'};
assert.equal(read({op:'duplicates',phone:'+5510000002111'}).patients[0].id,patient);
error({...lead,phone:'+5510000002111'},'BK004');
const key=randomUUID(), id=save(lead,owner,key);
assert.equal(save(lead,owner,key),id);
assert.deepEqual(read({op:'recover',id:key}),{id});
assert.equal(read({op:'recover',id:key},sales),null);
sql(call({...lead,priority:'high'},key),'BK004');
error({...lead,email:'different@example.invalid'},'BK004');
assert.equal(read({op:'duplicates',email:'lead-v21@example.invalid'}).existingLead,true);
assert.equal(read({op:'board',origin:'instagram'}).rows[0].id,id);
assert.equal(read({op:'board',origin:'referral'}).rows.length,0);
sql(query({op:'opportunity',id},unrelated),'BK009');

const inbox=read({op:'inbox',search:'Paciente Sintético CRM'});
assert.equal(inbox[0].id,appointment);
const web={op:'create',appointment,origin:'website',channel:'website',interest:'Avaliação declarada',priority:'high',owner:sales.id,estimate:150000};
const webId=save(web);
assert.equal(read({op:'inbox',search:'Paciente Sintético CRM'}).length,0);
error(web,'BK004');
error({...lead,patient},'BK004');
const opportunity=(actor=owner)=>read({op:'opportunity',id:webId},actor);
const move=(stage,reason)=>({op:'move',id:webId,version:opportunity().version,stage,reason});
assert.equal(opportunity(sales).estimate,null);
assert.equal(opportunity().estimate,150000);
assert.equal(opportunity().appointment.status,'solicitado');
error(move('evaluated'),'BK008');
const contacted=move('contacted');
const contest=await Promise.all([concurrent(call(contacted)),concurrent(call(contacted))]);
assert.equal(contest.filter((r)=>!r.error).length,1);
assert.match(contest.find((r)=>r.error).stderr,/BK010/);
error(move('scheduled'),'BK008');
error(move('lost'),'BK008');
save(move('lost','Perda fictícia por prazo'));
assert.equal(read({op:'metrics',from:today,to:today}).lossReasons[0].total,1);
save(move('contacted','Reabertura solicitada'));
sql(`update booking.appointments set status='confirmado' where id='${appointment}';`);
save(move('scheduled'));
error(move('evaluated'),'BK008');
sql(`update booking.appointments set status='nao-compareceu' where id='${appointment}';`);
const absence=save({op:'task',id:webId,kind:'no_show',purpose:'relationship',name:'Acompanhar ausência',priority:'urgent',due:yesterday,remind:yesterday},sales);
assert.equal(read({op:'tasks',id:webId},sales)[0].overdue,true);
const completed=randomUUID();
sql(`insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
select '${completed}','${patient}','${prof}','${service}',t,t+interval '15 minutes',tstzrange(t,t+interval '15 minutes','[)'),
  'TST-'||upper(replace('${completed}','-','')),'seed-teste','qa-v21','solicitado' from (select now()-interval '29 days' t) q;
update booking.appointments set status='confirmado' where id='${completed}';
update booking.appointments set status='concluido' where id='${completed}';`);
save({op:'link',id:webId,version:opportunity().version,appointment:completed,budget});
save(move('evaluated'));
error(move('presented'),'BK008');
const treatmentTerms={total:128000,validUntil:today};
sql(`update booking.treatment_budgets set version=2,status='presented' where id='${budget}';
insert into booking.treatment_budget_versions(budget_id,version,status,terms,author_id,operation)
values('${budget}',2,'presented',${json(treatmentTerms)},'${dentist.id}','present');`);
save(move('presented'));
const reminder=save({op:'task',id:webId,kind:'budget',purpose:'relationship',name:'Retornar orçamento fictício',priority:'normal',due:today,remind:today},sales);
save({op:'contact',id:webId,purpose:'relationship',task:reminder,channel:'phone',outcome:'reached',occurred:new Date().toISOString()},sales);
save({op:'task-edit',id:absence,version:1,purpose:'relationship',state:'done'},sales);
assert.equal(read({op:'task-history',id:absence},sales)[0].state,'done');
assert.equal(opportunity().interactions[0].outcome,'reached');
const delegated=save({op:'task',id:webId,owner:unrelated.id,kind:'contact',purpose:'relationship',name:'Retorno delegado fictício',
  priority:'normal',due:today,remind:today});
assert.equal(read({op:'tasks',id:webId},unrelated)[0].id,delegated);
assert.equal(opportunity(unrelated).id,webId);
error(move('lost','Sem permissão para mudar a oportunidade'),'BK009',unrelated);
save({op:'task-edit',id:delegated,version:1,purpose:'relationship',state:'done'},unrelated);
sql(query({op:'opportunity',id:webId},unrelated),'BK009');

save(move('negotiation'));
error(move('converted'),'BK008');
sql(`update booking.treatment_budgets set version=3,status='partial' where id='${budget}';
insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
values('${budget}',3,'partial',${json(treatmentTerms)},'{"total":50000}','${dentist.id}','decide');`);
save(move('converted'));
assert.equal(opportunity().budget.approved,50000);
assert.equal(opportunity(sales).budget.approved,undefined);
const stats=read({op:'metrics',from:today,to:today});
assert.equal(stats.cohort,2);
assert.equal(stats.origins.website,1);
assert.equal(stats.stages.converted,1);
assert.equal(stats.presented,1);
assert.equal(stats.approved,1);
assert.equal(stats.approvedValue,50000);
assert.equal(stats.estimatedValue,0);
assert.equal(read({op:'metrics',from:yesterday,to:yesterday}).approved,0);
assert.equal(sql('select count(*) from booking.finance_titles'),'0');
assert.equal(sql(`select status from booking.appointments where id='${completed}';`),'concluido');

const careCommand={op:'task',id:webId,kind:'care',purpose:'care',appointment:completed,name:'Será substituído',priority:'normal',due:today,remind:today};
error(careCommand,'42501',sales);
error(careCommand,'BK009',outsider);
const care=save(careCommand,dentist);
assert.equal(read({op:'tasks',id:webId},dentist)[0].title,'Retorno assistencial autorizado');
assert.ok(!read({op:'tasks',id:webId}).some((t)=>t.id===care));
assert.equal(opportunity(dentist).estimate,null);
assert.equal(opportunity(dentist).budget,null);
assert.equal(opportunity(dentist).phone,null);
assert.ok(!JSON.stringify(opportunity()).includes('DETALHE-PRIVADO-CRM'));

const campaign=save({op:'campaign',name:'Campanha fictícia',channel:'email',purpose:'Relacionamento promocional autorizado',
  template:'Comunicado de {{clinica}}',basis:'consent',origin:'website',state:'draft'});
const preview=()=>read({op:'preview',id:campaign});
assert.equal(preview().audience,0);
assert.equal(preview().message,'Comunicado de ICON Smile Clinic');
const promoted={op:'task',id:webId,kind:'reactivation',purpose:'promotion',channel:'email',name:'Reativação fictícia',priority:'normal',due:today,remind:today};
error(promoted,'BK008');
const pref=(preference,channel)=>save({op:'preference',id:webId,preference,channel,evidence:'Manifestação fictícia registrada'});
pref('consent','email');
assert.equal(preview().audience,1);
const reactivation=save(promoted);
assert.equal(read({op:'metrics',from:today,to:today}).reactivation.patients,1);
pref('revoke','email');
assert.equal(preview().audience,0);
assert.equal(read({op:'tasks',id:webId}).find((t)=>t.id===reactivation).blocked,true);
error({op:'task-edit',id:reactivation,version:1,purpose:'promotion',state:'done'},'BK008');
pref('consent','email');
pref('block');
assert.equal(preview().audience,0);
error({op:'contact',id:webId,purpose:'promotion',channel:'email',outcome:'reached',occurred:new Date().toISOString()},'BK008');
save({op:'task-edit',id:reactivation,version:1,purpose:'promotion',state:'cancelled'});
assert.equal(opportunity().preferences.history.length,4);
assert.equal(read({op:'campaigns'})[0].version,1);
sql(query({op:'preview',id:campaign},sales),'42501');
sql("update booking.crm_preferences set source_note='invalid';",'BK022');
console.log('✓ V21: CRM, duplicidade, Agenda, orçamento, funil, indicadores, tarefas, AAL2, RLS, idempotência, consentimento, revogação e bloqueio.');
