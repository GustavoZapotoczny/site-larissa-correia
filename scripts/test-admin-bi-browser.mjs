import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, snapshot, verify } from './admin-browser-fixtures.mjs';
import { container, profA, sql } from './admin-local-fixtures.mjs';

assert.equal(container,'supabase_db_icon-v22-homologacao');
const route='/admin/indicadores',api='/api/admin/indicadores';
const all=['bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab','bi.export','bi.goals',
  'controller.export','crm.read','crm.write','crm.values','crm.assign','budgets.read'];
const limited=['bi.read','bi.financial','bi.export'];
const today=sql("select (now() at time zone 'America/Sao_Paulo')::date");
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const label=(page,name)=>page.getByLabel(name,{exact:true});
const request=(page,payload)=>page.request.post(origin+api,{headers:{Origin:origin},data:payload});
async function login(role,grants){
  const account=await fixture(role);
  sql(`update booking.admin_users set permissions=(select array_agg(distinct g) from unnest(permissions||array[${grants.map((g)=>"'"+g+"'")}]) g)
    where user_id='${account.id}';`);
  const page=await browser.newPage({viewport:{width:1440,height:950},locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(25000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  assert.equal((await request(page,{action:'read',filters:{section:'financial',period:'month',anchor:today}})).status(),403);
  await verify(page,(await enroll(page)).secret);
  return {page,account};
}
async function capture(page,name){
  await page.addStyleTag({content:'nextjs-portal { display:none !important; }'});
  await snapshot(page,name,[page.locator('.adm-profile')]);
}
function seed(actor){
  const patient=randomUUID(),visit=randomUUID(),record=randomUUID(),plan=randomUUID(),budget=randomUUID(),title=randomUUID();
  const center=randomUUID(),opportunity=randomUUID(),contact=randomUUID();
  const suffix=opportunity.slice(0,8);
  sql(`begin;
  insert into booking.patients(id,full_name,phone) values('${patient}','Pessoa sintética BI ${suffix}','+5510000002299');
  insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
    select '${visit}','${patient}','${profA}','20000000-0000-4000-8000-000000000001',t,t+interval '15 minutes',
      tstzrange(t,t+interval '15 minutes','[)'),'TST-'||upper(replace('${visit}','-','')),'seed-teste','qa-v22','solicitado'
    from generate_series(0,90) slot
    cross join lateral (select '${today} 09:00:00-03'::timestamptz+slot*interval '15 min' t) q
    where not exists(select 1 from booking.appointments a where a.professional_id='${profA}'
      and a.occupied && tstzrange(t,t+interval '15 minutes','[)')) limit 1;
  update booking.appointments set status='confirmado' where id='${visit}';
  update booking.appointments set status='concluido' where id='${visit}';
  insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at)
   select id,professional_id,starts_at-interval '8 minutes',starts_at+interval '2 minutes',ends_at+interval '9 minutes'
   from booking.appointments where id='${visit}';
  insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
    values('${record}','${patient}','${profA}','${visit}','${actor}','draft','{}');
  insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
    values('${plan}','${patient}','${profA}','${record}','Plano fictício V22','${actor}');
  insert into booking.treatment_budgets(id,plan_id,author_id,version,status) values('${budget}','${plan}','${actor}',2,'approved');
  insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
    values('${budget}',1,'presented','{"total":148000}',null,'${actor}','present'),
    ('${budget}',2,'approved','{"total":148000}','{"total":137000}','${actor}','decide');
  insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
    values('${title}','receivable','Título sintético BI','${patient}','${budget}',2,array[gen_random_uuid()],142000,5000,0,0,'${today}','${actor}');
  insert into booking.finance_installments(title_id,number,due_on,amount) values('${title}',1,'${today}'::date-1,137000);
  insert into booking.controller_dimensions(id,kind,code,name) values('${center}','center','QA-${suffix}','Centro fictício BI');
  insert into booking.controller_classifications(title_id,account_id,center_id,reason,actor)
    select '${title}',id,'${center}','Classificação sintética','${actor}' from booking.controller_dimensions where code='1';
  insert into booking.controller_recognition(title_id,effective_on,reason,actor) values('${title}','${today}','Reconhecimento sintético','${actor}');
  insert into booking.crm_contacts(id,name,email) values('${contact}','Lead fictício BI','bi-${suffix}@example.invalid');
  insert into booking.crm_opportunities(id,contact_id,origin,channel,owner,interest,stage,version)
    values('${opportunity}','${contact}','referral','phone','${actor}','Interesse sintético','lost',2);
  insert into booking.crm_history(opportunity_id,version,operation,stage,actor,owner,reason,snapshot)
    values('${opportunity}',1,'create','new','${actor}','${actor}',null,'{}'),
    ('${opportunity}',2,'move','lost','${actor}','${actor}','=Motivo fictício protegido','{}');
  commit;`);
  return center;
}

try{
  const {page,account}=await login('administrador',all);
  const center=seed(account.id);
  await page.goto(origin+route);
  await heading(page,'Painel executivo').waitFor();
  await heading(page,'Financeiro').waitFor();
  await heading(page,'Laboratório').waitFor();
  await capture(page,'dashboard-executivo');

  await button(page,'Financeiro').click();
  await heading(page,'Indicadores e critérios').waitFor();
  await heading(page,'Evolução histórica').waitFor();
  await label(page,'Indicador do gráfico').selectOption('net');
  await page.locator('.adm-bi-bar').last().focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.adm-bi-bar').last().getAttribute('aria-pressed'),'true');
  await capture(page,'analise-financeira');
  const dl=page.waitForEvent('download');
  await button(page,'Exportar CSV').click();
  assert.equal((await dl).suggestedFilename(),'icon-bi-financial.csv');
  const financial={section:'financial',period:'month',anchor:today,center};
  const pdf=await request(page,{action:'export',filters:financial,format:'pdf'});
  assert.equal(pdf.status(),200);
  assert.match(pdf.headers()['cache-control'],/private, no-store/);
  assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-');
  const csv=await request(page,{action:'export',filters:{section:'commercial',period:'month',anchor:today},format:'csv'});
  assert.equal(csv.status(),200);
  assert.ok((await csv.text()).includes('"\'=Motivo fictício protegido"'));
  const unauthorizedOrigin=await page.request.post(origin+api,{headers:{Origin:'http://127.0.0.1:9999'},data:{action:'read',filters:financial}});
  assert.equal(unauthorizedOrigin.status(),403);

  await button(page,'Operações').click();
  await heading(page,'Operações',{exact:true}).waitFor();
  await heading(page,'Detalhamento').waitFor();
  await label(page,'Período').selectOption('custom');
  await label(page,'Data inicial').fill(today);
  await label(page,'Data final').fill(today);
  await label(page,'Profissional').selectOption(profA);
  const filtered=page.waitForResponse((r)=>r.url()===origin+api&&r.request().postDataJSON()?.filters?.professional===profA);
  await button(page,'Aplicar filtros').click();
  assert.equal((await filtered).status(),200);
  await page.getByRole('table',{name:'Detalhamento agregado'}).waitFor();
  await capture(page,'analise-operacional');

  await page.setViewportSize({width:390,height:844});
  await button(page,'Ativar tema escuro').click();
  await page.locator('.adm-shell[data-theme="escuro"]').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);

  const {page:financialUser}=await login('financeiro',limited);
  await financialUser.goto(origin+route);
  await heading(financialUser,'Financeiro').waitFor();
  assert.equal(await button(financialUser,'Operações').count(),0);
  const denied=await request(financialUser,{action:'read',filters:{section:'operations',period:'month',anchor:today}});
  assert.equal(denied.status(),403);
  assert.equal((await page.request.post(production+api,{data:{}})).status(),404);
  assert.equal((await page.goto(production+route)).status(),404);
  console.log('✓ Chromium V22: MFA, dashboard, gráficos, datas, escopo, CSV protegido, PDF, tema escuro, mobile e bloqueio de produção.');
}finally{await browser.close();}
