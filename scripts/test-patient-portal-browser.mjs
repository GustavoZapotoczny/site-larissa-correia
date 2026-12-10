import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { auth,browser,enroll,fixture,origin,otp,production,sensitive,showMfa,snapshot,verify } from './admin-browser-fixtures.mjs';
import { container,profA,sql } from './admin-local-fixtures.mjs';

assert.equal(container,'supabase_db_icon-v23-homologacao');
const portal='/portal',path=portal+'/api/data',session=portal+'/api/session/',staffApi='/api/admin/portal-paciente';
const label=(scope,name)=>scope.getByLabel(name,{exact:true});
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const heading=(scope,name)=>scope.getByRole('heading',{name,exact:true});
const request=(page,url,payload,host=origin)=>page.request.post(origin+url,{headers:{Origin:host},data:payload});
const waitStatus=(page,message)=>page.getByRole('status').filter({hasText:message}).waitFor();
const mark=()=>randomUUID().slice(0,8);
const adminGrants=['portal.identity','portal.requests','portal.publish','budgets.read'];
const dentistGrants=['portal.publish','clinical.read','plans.read','documents.clinical'];
const service='20000000-0000-4000-8000-000000000001';
function grant(account,permissions){
  sql(`update booking.admin_users set permissions=(select array_agg(distinct g) from unnest(permissions||array[${permissions.map((g)=>"'"+g+"'")}]) g)
    where user_id='${account.id}';`);
}
async function adminPage(role,permissions){
  const account=await fixture(role);
  grant(account,permissions);
  const page=await browser.newPage({viewport:{width:1280,height:900},locale:'pt-BR'});
  page.setDefaultTimeout(25000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  await verify(page,(await enroll(page)).secret);
  return {page,account};
}
async function patientAccount(){
  const email='portal-'+mark()+'@example.invalid',password=randomBytes(30).toString('base64url')+'!aB8';
  const {data,error}=await auth.privileged.auth.admin.createUser({email,password,email_confirm:true});
  assert.equal(Boolean(error),false);
  assert.ok(data.user);
  sensitive.push(email,password,data.user.id);
  return {id:data.user.id,email,password};
}
function seed(dentist,administrator){
  const patient=randomUUID(),second=randomUUID(),visit=randomUUID(),record=randomUUID(),plan=randomUUID(),proc=randomUUID(),item=randomUUID(),document=randomUUID();
  const budget=randomUUID(),title=randomUUID(),payment=randomUUID();
  const name='Pessoa fictícia '+mark(),other='Outra pessoa fictícia '+mark();
  sql(`begin;
  insert into booking.patients(id,full_name,phone,email) values
    ('${patient}','${name}','+5510000002341','qa-a@example.invalid'),('${second}','${other}','+5510000002342',null);
  insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
    select '${visit}','${patient}','${profA}','${service}',t,t+interval '15 minutes',tstzrange(t,t+interval '15 minutes','[)'),
    'TST-'||upper(replace('${visit}','-','')),'seed-teste','qa-v23','solicitado'
    from generate_series(now()-interval '130 days',now()-interval '110 days',interval '1 day') t
    where not exists(select 1 from booking.appointments a where a.professional_id='${profA}' and a.occupied && tstzrange(t,t+interval '15 minutes','[)')) limit 1;
  update booking.appointments set status='confirmado' where id='${visit}';
  update booking.appointments set status='concluido' where id='${visit}';
  insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
    values('${record}','${patient}','${profA}','${visit}','${dentist}','final','{"private":"PRIVADO-FICTICIO"}');
  insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
    values('${plan}','${patient}','${profA}','${record}','Plano sintético V23','${dentist}');
  insert into booking.treatment_procedures(id,code,name,category,description,price)
    values('${proc}','QA-${mark().toUpperCase()}','Procedimento fictício','Teste','Fixture',0);
  insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
    values('${item}','${plan}','${proc}',11,'{}',1,'routine',1,'');
  insert into booking.clinical_documents(id,kind,patient_id,professional_id,appointment_id,record_id,author_id,state,content,facts,issued_at)
    values('${document}','certificate','${patient}','${profA}','${visit}','${record}','${dentist}','final',
      '{"leave":"Um dia de teste","notes":"PRIVADO-FICTICIO"}',jsonb_build_object('patient','${name}','professional','Profissional fictícia','visitDate',current_date),now());
  insert into booking.treatment_budgets(id,plan_id,author_id,status) values('${budget}','${plan}','${administrator}','approved');
  insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
    values('${budget}',1,'approved','{"total":100000}','{"total":92500}','${administrator}','accept');
  insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
    values('${title}','receivable','Título sintético','${patient}','${budget}',1,array['${item}'::uuid],100000,7500,0,0,current_date,'${administrator}');
  insert into booking.finance_installments(title_id,number,due_on,amount) values('${title}',1,current_date,92500);
  insert into booking.finance_events(id,kind,installment_id,amount,actor_id,effective_on)
    select '${payment}','post',i.id,32500,'${administrator}',current_date from booking.finance_installments i where i.title_id='${title}';
  commit;`);
  return {patient,second,name,other,item,document,budget,payment};
}
async function staff(page,command){
  const response=await request(page,staffApi,{action:'write',key:randomUUID(),command});
  assert.equal(response.status(),200,'Operação administrativa: '+command.op);
  return response.json();
}
async function portalData(page,query){
  const response=await request(page,path,{action:'read',query});
  assert.equal(response.status(),200,query.op);
  assert.match(response.headers()['cache-control'],/private, no-store/);
  return response.json();
}
async function activate(account,invitation,otherCode){
  const page=await browser.newPage({viewport:{width:1050,height:900},locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(24000);
  await page.goto(origin+portal+'/entrar');
  assert.equal(await page.locator('form').getAttribute('method'),'post');
  await label(page,'E-mail').fill(account.email);
  await label(page,'Senha').fill(account.password);
  await button(page,'Entrar').click();
  await heading(page,'Verificação em duas etapas').waitFor();
  assert.equal((await request(page,path,{action:'read',query:{op:'home'}})).status(),403);
  const cookie=(await page.context().cookies(origin+portal)).find((item)=>item.name==='icon_patient_access');
  assert.equal(cookie.path,'/portal');
  assert.equal(cookie.httpOnly,true);
  assert.equal(cookie.sameSite,'Strict');
  assert.equal((await page.context().cookies(origin+'/admin')).some((item)=>item.name.startsWith('icon_patient_')),false);
  const enrollment=page.waitForResponse((response)=>response.url()===origin+session+'enroll'&&response.request().method()==='POST');
  await button(page,'Configurar autenticador').click();
  const started=await enrollment;
  assert.equal(started.status(),200,'Configuração do autenticador');
  const key=await page.locator('.pt-factor code').innerText();
  sensitive.push(key);
  await label(page,'Código de seis dígitos').fill(otp(key));
  await button(page,'Verificar código').click();
  await heading(page,'Ative o seu convite').waitFor();
  assert.equal((await request(page,path,{action:'read',query:{op:'home'}})).status(),403);
  if(otherCode)assert.equal((await request(page,session+'claim',{code:otherCode})).status(),401);
  await label(page,'Código do convite').fill(invitation);
  assert.equal(await page.locator('form').getAttribute('method'),'post');
  const activation=page.waitForResponse((response)=>response.url()===origin+session+'claim'&&response.request().method()==='POST');
  await button(page,'Ativar acesso').click();
  const accepted=await activation;
  assert.equal(accepted.status(),200,'Ativação do convite');
  await page.waitForURL(origin+portal);
  await heading(page,'Próxima consulta').waitFor();
  assert.equal((await request(page,session+'claim',{code:invitation})).status(),401);
  return page;
}
try{
  const {page:admin,account:owner}=await adminPage('administrador',adminGrants);
  const {page:clinician,account:doctor}=await adminPage('dentista',dentistGrants);
  const linked=seed(doctor.id,owner.id);
  const patientA=await patientAccount(),patientB=await patientAccount();
  const issue=(patient,account)=>staff(admin,{op:'issue',patient,account:account.id,validated:true,reason:'Identidade fictícia conferida'});
  const invitedA=await issue(linked.patient,patientA);
  const invitedB=await issue(linked.second,patientB);
  sensitive.push(invitedA.invitation,invitedB.invitation);
  assert.match(invitedA.invitation,/^[a-f0-9]{64}$/);

  const {id:publishedDocument}=await staff(clinician,{op:'publish',patient:linked.patient,id:linked.document,kind:'document',title:'Atestado fictício'});
  await staff(clinician,{op:'publish',patient:linked.patient,id:linked.item,kind:'treatment',stage:'planned',title:'Avaliação do sorriso',
    guidance:'Orientação fictícia liberada pela profissional.'});
  await staff(admin,{op:'publish',patient:linked.patient,id:linked.budget,kind:'budget',title:'Orçamento da avaliação'});
  await staff(admin,{op:'publish',patient:linked.patient,id:linked.payment,kind:'receipt',title:'Comprovante fictício'});

  const denied=await browser.newPage();
  const invalidKnown=await request(denied,session+'login',{email:patientA.email,password:'Senha inválida fictícia'});
  const invalidUnknown=await request(denied,session+'login',{email:'desconhecido-'+mark()+'@example.invalid',password:'Senha inválida fictícia'});
  assert.equal(invalidKnown.status(),401);
  assert.equal(invalidUnknown.status(),401);
  assert.deepEqual(await invalidKnown.json(),await invalidUnknown.json());
  const recoveryA=await request(denied,session+'recovery',{email:patientA.email});
  const recoveryB=await request(denied,session+'recovery',{email:'inexistente-'+mark()+'@example.invalid'});
  assert.deepEqual(await recoveryA.json(),await recoveryB.json());

  const a=await activate(patientA,invitedA.invitation);
  const b=await activate(patientB,invitedB.invitation,invitedA.invitation);
  assert.equal((await portalData(a,{op:'home'})).name,linked.name);
  assert.equal((await portalData(b,{op:'home'})).name,linked.other);
  assert.equal((await request(a,path,{action:'read',query:{op:'home',patient:linked.second}})).status(),400);
  assert.equal((await request(a,path,{action:'read',query:{op:'home'}},'http://127.0.0.1:9999')).status(),403);
  assert.equal((await request(b,path,{action:'file',id:publishedDocument})).status(),404);
  assert.equal((await request(b,path,{action:'file',id:randomUUID()})).status(),404);
  assert.equal((await portalData(b,{op:'treatment'})).length,0);
  assert.equal((await portalData(b,{op:'financial'})).titles.length,0);
  await b.goto(origin+'/admin');
  await b.waitForURL(origin+'/admin/login');
  assert.equal((await request(b,staffApi,{action:'read',query:{op:'requests'}})).status(),401);

  const slot=JSON.parse(sql(`select to_jsonb(x) from (select d.day::text as day,
    to_char(d.starts_at at time zone 'America/Sao_Paulo','HH24:MI') as time,
    d.professional_id staff from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),
      current_date+1,current_date+28,now(),'${profA}') d order by d.starts_at limit 1) x`));
  await a.goto(origin+portal+'/agenda');
  assert.ok((await portalData(a,{op:'agenda'})).services.some((choice)=>choice.id===service));
  await heading(a,'Solicitar nova consulta').waitFor();
  await label(a,'Serviço').selectOption(service);
  await label(a,'Data pretendida').fill(slot.day);
  await button(a,'Consultar horários').click();
  await label(a,'Horário e profissional').selectOption(slot.staff+'|'+slot.time);
  await button(a,'Solicitar agendamento').click();
  await waitStatus(a,'Operação registrada.');
  const booking=(await portalData(a,{op:'requests'})).find((r)=>r.kind==='schedule');
  assert.equal(booking.state,'pending');
  await staff(admin,{op:'decide',id:booking.id,decision:'accepted',reason:'Consulta fictícia confirmada pela equipe.'});
  await a.goto(origin+portal);
  await heading(a,'Próxima consulta').waitFor();
  assert.ok((await portalData(a,{op:'home'})).next);
  await a.getByText('Avaliação Geral',{exact:false}).first().waitFor();
  await snapshot(a,'inicio-portal');

  await a.goto(origin+portal+'/tratamento');
  await a.getByText('Orientação fictícia liberada pela profissional.',{exact:true}).waitFor();
  assert.equal(await a.getByText('PRIVADO-FICTICIO').count(),0);
  await snapshot(a,'tratamento-portal');
  await a.goto(origin+portal+'/documentos');
  const download=a.waitForEvent('download');
  await button(a,'Baixar PDF fictício').click();
  assert.equal((await download).suggestedFilename(),'icon-portal.pdf');
  const pdf=await request(a,path,{action:'file',id:publishedDocument});
  assert.equal(pdf.status(),200);
  assert.match(pdf.headers()['cache-control'],/private, no-store/);
  assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-');

  await a.goto(origin+portal+'/financeiro');
  await a.getByText('Orçamento da avaliação',{exact:true}).waitFor();
  await a.locator('summary').filter({hasText:'Título de'}).click();
  await a.getByText(/Pagamento · R\$/).waitFor();
  await snapshot(a,'financeiro-portal');

  await a.goto(origin+portal+'/perfil');
  await heading(a,'Preferências de comunicação').waitFor();
  await label(a,'Preferência').selectOption('consent');
  await label(a,'Aceito comunicações promocionais da clínica nesse canal e posso revogar quando quiser.').check();
  await button(a,'Salvar preferência').click();
  await a.getByText('Consentimento registrado',{exact:true}).waitFor();
  await label(a,'Preferência').selectOption('revoke');
  await button(a,'Salvar preferência').click();
  await a.getByText('Consentimento revogado',{exact:true}).waitFor();
  await a.setViewportSize({width:390,height:844});
  assert.equal(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await button(a,'Encerrar todas as minhas sessões').click();
  await a.waitForURL(origin+portal+'/entrar');
  assert.equal((await request(a,path,{action:'read',query:{op:'home'}})).status(),401);
  assert.equal((await b.request.post(production+path,{data:{}})).status(),404);
  assert.equal((await b.goto(production+portal)).status(),404);
  console.log('✓ Chromium V23: dois pacientes distintos, MFA, convite, Agenda Pro, publicações, PDF, financeiro, preferências, recuperação bloqueada e produção fechada.');
}finally{await browser.close();}
