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

const ids=()=>randomUUID();
const secret=()=>ids().replaceAll('-','')+ids().replaceAll('-','');
const professional='10000000-0000-4000-8000-000000000001';
const service='20000000-0000-4000-8000-000000000001';
function user(role=null,grants=[]){
  const id=ids(),sid=ids();
  sql(`insert into auth.users(id,email,email_confirmed_at) values('${id}','qa-${id}@example.invalid',now());
    insert into auth.sessions(id,user_id) values('${sid}','${id}');`);
  if(role)sql(`insert into booking.admin_users(user_id,role,active,professional_id,permissions)
    values('${id}',${quote(role)},true,${role==='profissional'?quote(professional):'null'},array[${['admin.access',...grants].map(quote)}]);`);
  return {id,sid};
}
const admin=user('proprietario',['portal.identity','portal.requests','portal.publish','patients.read','patients.link','agenda.read','agenda.create',
  'agenda.confirm','agenda.status','agenda.cancel','agenda.reschedule','budgets.read']);
const reception=user('recepcao',['portal.requests','patients.read','agenda.read']);
const dentist=user('profissional',['portal.publish','clinical.read','plans.read','documents.clinical','patients.read','agenda.read']);
const finance=user('operador',['admin.finance','portal.publish','finance.read','budgets.read']);
const a=user(),b=user(),unlinked=user();
const patientA=ids(),patientB=ids(),visit=ids(),recordA=ids(),plan=ids(),procedure=ids(),item=ids(),doc=ids(),budget=ids(),invoice=ids(),pay=ids();
const ctx=(user,aal='aal2',extras={})=>`set request.jwt.claims=${quote(JSON.stringify({sub:user.id,session_id:user.sid,aal,...extras}))};set role authenticated;`;
const call=(user,name,parameters,aal)=>ctx(user,aal)+`select booking_api.${name}(${parameters});`;
const read=(user,query,expected)=>{const value=sql(call(user,'portal_read',json(query)),expected);return value?JSON.parse(value):null;};
const write=(user,command,key=ids(),expected)=>{const value=sql(call(user,'portal_write',quote(key)+','+json(command)),expected);return value?JSON.parse(value).id:null;};
const staff=(user,command,key=ids(),expected)=>{const value=sql(call(user,'portal_staff_write',quote(key)+','+json(command)),expected);return value?JSON.parse(value).id:null;};
const gate=(user,aal)=>sql(call(user,'portal_gate','',aal));
const claim=(user,code,aal)=>sql(call(user,'portal_claim',quote(code),aal));
const issue=(user,patient,code=secret())=>staff(admin,{op:'issue',patient,account:user.id,code,validated:true,reason:'Conferência fictícia em duas etapas'});
const newSession=(user)=>sql(`update auth.sessions set created_at=clock_timestamp(),not_after=null where id='${user.sid}';`);
assert.equal(sql('select test_environment from booking.clinic_settings'),'t');
assert.equal(sql("select exists (select 1 from supabase_migrations.schema_migrations where version='20261210000200')"),'t');
for(const role of ['anon','authenticated','service_role']){
  for(const table of ['portal_members','portal_requests','portal_invites','portal_releases','portal_revoked_sessions','portal_audit','portal_rate']){
    sql(`set role ${role}; select * from booking.${table};`,'42501');
  }
}
sql("set role anon;select booking_api.portal_gate();",'42501');
sql(call(a,'portal_rate_limit',quote('a'.repeat(64))+',false'),'42501');
const limit=`set role service_role;select booking_api.portal_rate_limit('${'a'.repeat(64)}',false);`;
for(let i=0;i<8;i++)assert.equal(sql(limit),'t');
assert.equal(sql(limit),'f');
sql(`insert into booking.patients(id,full_name,phone,email) values
 ('${patientA}','Pessoa A fictícia V23','+5510000002311','paciente-a@example.invalid'),
 ('${patientB}','Pessoa B fictícia V23','+5510000002312','paciente-b@example.invalid');`);
assert.equal(gate(unlinked),'');
assert.equal(gate(admin),'');
staff(admin,{op:'issue',patient:patientA,account:admin.id,code:secret(),validated:true,reason:'Conferência fictícia'},undefined,'BK008');
staff(admin,{op:'issue',patient:patientA,account:a.id,code:secret(),validated:false,reason:'Conferência fictícia'},undefined,'BK005');
staff(finance,{op:'issue',patient:patientA,account:a.id,code:secret(),validated:true,reason:'Conferência fictícia'},undefined,'42501');
const tokenA=secret(),tokenExpired=secret(),tokenRevoked=secret(),tokenB=secret();
issue(a,patientA,tokenA);
assert.equal(gate(a),''); // Session predating the explicit authorization.
newSession(a);
assert.equal(gate(a,'aal1'),'mfa');
assert.equal(gate(a),'invite');
sql(call(a,'portal_read',json({op:'profile'}),'aal1'),'42501');
read(a,{op:'profile'},'42501');
assert.equal(claim(a,tokenA,'aal1'),'f');
assert.equal(claim(a,secret()),'f');
assert.equal(gate(unlinked),'');
assert.equal(claim(unlinked,tokenA),'f');
const parallelClaims=await Promise.all([concurrent(call(a,'portal_claim',quote(tokenA))),concurrent(call(a,'portal_claim',quote(tokenA)))]);
assert.deepEqual(parallelClaims.map((result)=>result.stdout.trim()).sort(),['f','t']);
assert.equal(claim(a,tokenA),'f');
assert.equal(gate(a),'authorized');
assert.equal(sql(call(a,'admin_context','')),'');
sql(call(a,'portal_staff_read',json({op:'people',search:'Pessoa'})),'42501');

const expired=issue(b,patientB,tokenExpired);
newSession(b);
sql(`update booking.portal_invites set expires_at=clock_timestamp()-interval '1 second' where id='${expired}';`);
assert.equal(claim(b,tokenExpired),'f');
issue(b,patientB,tokenRevoked);
newSession(b);
staff(admin,{op:'revoke-invite',patient:patientB,validated:true,reason:'Revogação fictícia registrada'});
assert.equal(claim(b,tokenRevoked),'f');
issue(b,patientB,tokenB);
newSession(b);
assert.equal(claim(b,tokenB),'t');
assert.equal(read(a,{op:'home',patient:patientB}).name,'Pessoa A fictícia V23');
assert.equal(read(b,{op:'profile',patient:patientA}).name,'Pessoa B fictícia V23');
sql(call(unlinked,'portal_read',json({op:'profile'}),'aal2'),'42501');
const misclaimed=call(a,'portal_staff_read',json({op:'requests'})).replace('"aal":"aal2"','"aal":"aal2","user_metadata":{"role":"administrador"}');
sql(misclaimed,'42501');

const free=JSON.parse(sql(`select to_jsonb(x) from (
  select (d.day)::text as day,to_char(d.starts_at at time zone 'America/Sao_Paulo','HH24:MI') as time,d.professional_id staff
  from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),current_date+1,current_date+28,now(),'${professional}') d
  order by d.starts_at limit 1) x`));
const slots=read(a,{op:'slots',service,day:free.day});
assert.ok(slots.some((slot)=>slot.staff===free.staff&&slot.time===free.time));
const scheduling={op:'schedule',service,...free};
const attempt=ids();
const parallelWrites=await Promise.all([concurrent(call(a,'portal_write',quote(attempt)+','+json(scheduling))),concurrent(call(a,'portal_write',quote(attempt)+','+json(scheduling)))]);
assert.equal(parallelWrites.every((result)=>!result.error),true);
const [pending,replayed]=parallelWrites.map((value)=>JSON.parse(value.stdout).id);
assert.equal(pending,replayed);
write(a,{...scheduling,time:'08:00'},attempt,'BK004');
assert.equal(sql(`select count(*) from booking.appointments where patient_id='${patientA}';`),'0');
staff(reception,{op:'decide',id:pending,decision:'accepted',reason:'Horário conferido'},undefined,'42501');
staff(admin,{op:'decide',id:pending,decision:'accepted',reason:'Horário fictício confirmado'});
const root=read(a,{op:'agenda'}).visits[0].id;
assert.equal(read(a,{op:'home'}).next.id,root);
assert.equal(read(b,{op:'agenda'}).visits.length,0);
read(b,{op:'slots',id:root,day:free.day},'BK009');
write(b,{op:'cancel',id:root},undefined,'BK009');
write(a,{op:'attendance',id:root});
assert.equal(read(a,{op:'agenda'}).visits[0].attendance,true);
assert.equal(read(a,{op:'agenda'}).visits[0].status,'confirmado');
const alternate=slots.find((slot)=>slot.staff===free.staff&&slot.time!==free.time);
if(alternate){
  const move=write(a,{op:'move',id:root,staff:alternate.staff,time:alternate.time,day:free.day});
  staff(admin,{op:'decide',id:move,decision:'accepted',reason:'Remarcada na agenda fictícia'});
  const result=read(a,{op:'agenda'}).visits[0];
  assert.equal(result.id,root);
  assert.notEqual(result.starts_at,free.day+'T'+free.time);
}
const cancel=write(a,{op:'cancel',id:root});
assert.equal(read(a,{op:'agenda'}).visits[0].status,'confirmado');
staff(admin,{op:'decide',id:cancel,decision:'accepted',reason:'Cancelada na agenda fictícia'});
assert.equal(read(a,{op:'agenda'}).visits[0].status,'cancelado');

sql(`insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
  select '${visit}','${patientA}','${professional}','${service}',t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),
    'TST-'||upper(replace('${visit}','-','')),'seed-teste','qa-v23','solicitado' from (select now()-interval '125 days' t) q;
update booking.appointments set status='confirmado' where id='${visit}';
update booking.appointments set status='concluido' where id='${visit}';
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
  values('${recordA}','${patientA}','${professional}','${visit}','${dentist.id}','final','{"private":"ANOTACAO-FICTICIA-INTERNA"}');
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
  values('${plan}','${patientA}','${professional}','${recordA}','Plano sintético','${dentist.id}');
insert into booking.treatment_procedures(id,code,name,category,description,price)
  values('${procedure}','V23-TST','Procedimento fictício','Teste','Fixture',100);
insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
  values('${item}','${plan}','${procedure}',11,'{}',1,'routine',1,'NOTA-CLINICA-PRIVADA');
insert into booking.clinical_documents(id,kind,patient_id,professional_id,appointment_id,record_id,author_id,state,content,facts,issued_at)
  values('${doc}','certificate','${patientA}','${professional}','${visit}','${recordA}','${dentist.id}','final',
    '{"leave":"Período fictício","notes":"NOTA-PRIVADA"}','{"patient":"Pessoa A fictícia V23","professional":"Profissional fictício","visitDate":"2026-01-01"}',now());
insert into booking.treatment_budgets(id,plan_id,author_id,status) values('${budget}','${plan}','${admin.id}','approved');
insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
  values('${budget}',1,'approved','{"total":10000,"private":"CONTEUDO-INTERNO"}','{"total":9000}','${admin.id}','accept');
insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
  values('${invoice}','receivable','DESCRICAO-INTERNA', '${patientA}','${budget}',1,array['${item}'::uuid],10000,1000,0,0,current_date,'${finance.id}');
insert into booking.finance_installments(title_id,number,due_on,amount) values('${invoice}',1,current_date,9000);
insert into booking.finance_events(id,kind,installment_id,amount,actor_id,effective_on)
  select '${pay}','post',i.id,3500,'${finance.id}',current_date from booking.finance_installments i where i.title_id='${invoice}';`);
const tx={op:'publish',patient:patientA,id:item,kind:'treatment',stage:'planned',guidance:'Orientação liberada',title:'Etapa fictícia'};
assert.equal(read(a,{op:'treatment'}).length,0);
staff(finance,tx,undefined,'BK009');
staff(dentist,{...tx,patient:patientB},undefined,'BK009');
staff(dentist,{...tx,stage:'performed'},undefined,'BK008');
const release=staff(dentist,tx);
const treatment=read(a,{op:'treatment'});
assert.equal(treatment[0].id,release);
assert.equal(treatment[0].guidance,'Orientação liberada');
assert.ok(!JSON.stringify(treatment).includes('NOTA-CLINICA'));
assert.equal(read(b,{op:'treatment'}).length,0);
const file=staff(dentist,{op:'publish',patient:patientA,id:doc,kind:'document',title:'Atestado fictício'});
const pdf=read(a,{op:'file',id:file});
assert.equal(pdf.content.leave,'Período fictício');
assert.ok(!JSON.stringify(pdf).includes('NOTA-PRIVADA'));
read(a,{op:'file',id:doc},'BK009');
read(b,{op:'file',id:file},'BK009');
read(a,{op:'file',id:ids()},'BK009');
const successor=ids();
sql(`insert into booking.clinical_documents(id,kind,patient_id,professional_id,appointment_id,record_id,author_id,state,replaces_id,content,facts,issued_at)
  select '${successor}',kind,patient_id,professional_id,appointment_id,record_id,author_id,'final',id,content,facts,now()
  from booking.clinical_documents where id='${doc}';`);
assert.equal(read(a,{op:'documents'})[0].state,'replaced');
read(a,{op:'file',id:file},'BK009');
sql(`update booking.clinical_documents set state='cancelled',version=2 where id='${successor}';`);
assert.equal(read(a,{op:'documents'})[0].state,'replaced');
read(a,{op:'file',id:file},'BK009');
sql(`update booking.clinical_documents set state='cancelled',version=2 where id='${doc}';`);
assert.equal(read(a,{op:'documents'})[0].state,'cancelled');
read(a,{op:'file',id:file},'BK009');
staff(dentist,{op:'retract',id:file});
assert.equal(read(a,{op:'documents'})[0].title,'Documento retirado');

const quoteId=staff(admin,{op:'publish',patient:patientA,id:budget,kind:'budget',title:'Orçamento fictício'});
const receipt=staff(finance,{op:'publish',patient:patientA,id:pay,kind:'receipt',title:'Comprovante fictício'});
const ledger=read(a,{op:'financial'});
assert.equal(ledger.titles[0].parts[0].paid,'3500');
assert.equal(ledger.titles[0].parts[0].balance,'5500');
assert.equal(ledger.titles[0].payments.length,1);
assert.equal(ledger.releases.find((r)=>r.id===quoteId).amount,'9000');
assert.ok(!JSON.stringify(ledger).includes('DESCRICAO-INTERNA'));
assert.equal(read(a,{op:'file',id:receipt}).facts.amount,'3500');
read(b,{op:'file',id:receipt},'BK009');
assert.deepEqual(read(b,{op:'financial'}),{titles:[],releases:[]});
sql(call(finance,'portal_staff_read',json({op:'candidates',patient:patientB})),'BK009');
sql(call(finance,'portal_staff_read',json({op:'candidates',patient:ids()})),'BK009');
assert.ok(JSON.parse(sql(call(finance,'portal_staff_read',json({op:'candidates',patient:patientA})))).length>0);
write(a,{op:'access',message:'Pedido fictício de acesso'});
write(a,{op:'correction',message:'Pedido fictício de correção'});
write(a,{op:'privacy',message:'Pedido fictício de privacidade'});
assert.equal(read(b,{op:'requests'}).length,0);
write(a,{op:'consent',channel:'email',accepted:true});
assert.equal(sql(`select booking.crm_promotional_allowed('${patientA}','email');`),'t');
write(a,{op:'revoke',channel:'email'});
assert.equal(sql(`select booking.crm_promotional_allowed('${patientA}','email');`),'f');
write(a,{op:'block'});
assert.equal(read(a,{op:'profile'}).preferences.blocked,true);
assert.equal(read(b,{op:'profile'}).preferences.blocked,false);
sql(`insert into booking.portal_audit(actor,action) select '${b.id}','request' from generate_series(1,30);`);
write(b,{op:'message',message:'Pedido sintético acima do limite'},undefined,'BK023');

sql(`update auth.sessions set not_after=clock_timestamp()-interval '1 second' where id='${b.sid}';`);
assert.equal(gate(b),'');
newSession(b);
assert.equal(sql(call(b,'portal_session',quote('logout'))),'t');
assert.equal(gate(b),'');
assert.equal(sql(call(a,'portal_session',quote('logout-all'))),'t');
assert.equal(gate(a),'');
staff(admin,{op:'block',patient:patientA,validated:true,reason:'Conta bloqueada para revisão'});
assert.equal(gate(a),'');
assert.equal(claim(a,tokenA),'f');
assert.equal(sql(`select count(*) from booking.portal_invites where digest=sha256(convert_to('${tokenA}','UTF8'));`),'1');
console.log('✓ V23: convites, AAL2, duas identidades, RLS, Agenda Pro, publicações, documentos, financeiro, consentimento, sessões, auditoria e concorrência.');
