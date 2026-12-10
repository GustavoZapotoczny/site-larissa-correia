import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, snapshot, verify } from './admin-browser-fixtures.mjs';
import { container, profA, sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v20-homologacao$/);
const api='/api/admin/laboratorio', root='/admin/laboratorio';
const unique=randomUUID().slice(0,8);
const supplierName='Laboratório fictício '+unique;
const planTitle='Plano sintético '+unique;
const today=sql("select (now() at time zone 'America/Sao_Paulo')::date");
const label=(page,name)=>page.getByLabel(name,{exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const title=(page,name)=>page.getByRole('heading',{name,exact:true});
const summary=(page,name)=>page.locator('summary').filter({hasText:new RegExp('^'+name+'$')});
const request=(page,path,body)=>page.request.post(origin+path,{headers:{Origin:origin},data:body});
const read=async(page,query)=>{
  const r=await request(page,api,{action:'read',query});
  assert.equal(r.status(),200,query.op);return r.json();
};
const command=async(page,op,path=api)=>{
  const r=await request(page,path,{action:'write',key:randomUUID(),command:op});
  assert.equal(r.status(),200,op.op);return (await r.json()).id;
};
const confirm=(page)=>page.getByRole('status').filter({hasText:'Operação confirmada.'});
async function submit(page,name,op,waitForNotice=true){
  const response=page.waitForResponse((r)=>r.url()===origin+api&&r.request().postDataJSON()?.command?.op===op);
  await button(page,name).click();
  const result=await response;
  assert.equal(result.status(),200,op);
  assert.match(result.headers()['cache-control'],/no-store/);
  if(waitForNotice)await confirm(page).waitFor();
  return (await result.json()).id;
}
async function login(role,width=1440){
  const account=await fixture(role);
  if(role==='dentista')sql(`update booking.admin_users set permissions=permissions||array['clinical.read'] where user_id='${account.id}';`);
  const page=await browser.newPage({viewport:{width,height:950},locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(22000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  assert.equal((await request(page,api,{action:'read',query:{op:'options'}})).status(),403);
  await verify(page,(await enroll(page)).secret);
  return {page,account};
}
async function capture(page,name){
  await page.addStyleTag({content:'nextjs-portal { display: none !important; }'});
  await snapshot(page,name,[page.locator('.adm-profile')]);
}
function seed(actor){
  const patient=randomUUID(),appointment=randomUUID(),record=randomUUID(),plan=randomUUID(),item=randomUUID(),procedure=randomUUID();
  sql(`begin;
  insert into booking.patients(id,full_name,phone) values('${patient}','Paciente fictício ${unique}','+5510000002090');
  insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
  select '${appointment}','${patient}','${profA}','20000000-0000-4000-8000-000000000001',t,t+interval '15 minutes',tstzrange(t,t+interval '15 minutes','[)'),
    'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v20','solicitado'
  from generate_series(now()-interval '135 days',now()-interval '115 days',interval '1 day') t
  where not exists(select 1 from booking.appointments a where a.professional_id='${profA}'
    and a.occupied && tstzrange(t,t+interval '15 minutes','[)'))
  limit 1;
  update booking.appointments set status='confirmado' where id='${appointment}';
  insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
  values('${record}','${patient}','${profA}','${appointment}','${actor}','draft','{}');
  insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
  values('${plan}','${patient}','${profA}','${record}','${planTitle}','${actor}');
  insert into booking.treatment_procedures(id,code,name,category,description,price)
  values('${procedure}','V20-${unique.toUpperCase()}','Procedimento fictício','Teste','Fixture',0);
  insert into booking.treatment_plan_items(id,plan_id,procedure_id,tooth,surfaces,stage,priority,quantity,notes)
  values('${item}','${plan}','${procedure}',11,'{}',1,'routine',1,'');
  commit;`);
  return {plan,patient,appointment,item};
}

try {
  const {page:admin}=await login('administrador');
  const supplier=await command(admin,{op:'catalog',kind:'supplier',name:supplierName},'/api/admin/financeiro');
  const category=await command(admin,{op:'catalog',kind:'category',name:'Serviço fictício '+unique},'/api/admin/financeiro');
  await admin.goto(origin+root+'/parceiros');
  await title(admin,'Laboratórios parceiros').waitFor();
  await label(admin,'Fornecedor existente').selectOption(supplier);
  await label(admin,'Especialidades').fill('Trabalhos fictícios de prótese');
  await label(admin,'Contato comercial').fill('Contato fictício');
  await submit(admin,'Vincular laboratório parceiro','partner');
  await button(admin.getByRole('row').filter({hasText:supplierName}),'Editar e ver catálogo').click();
  await label(admin,'Código do serviço').fill('QA-'+unique);
  await label(admin,'Nome do serviço').fill('Peça de teste');
  await label(admin,'Preço de referência (R$)').fill('91,50');
  const service=await submit(admin,'Cadastrar serviço','service');

  const {page:dentist,account}=await login('dentista');
  const seedIds=seed(account.id);
  await dentist.goto(origin+root+'?plano='+seedIds.plan);
  await title(dentist,'Central laboratorial').waitFor();
  await summary(dentist,'Nova ordem de serviço').click();
  await label(dentist,'Procedimento no plano').selectOption(seedIds.item);
  await label(dentist,'Atendimento de origem').selectOption(seedIds.appointment);
  await label(dentist,'Trabalho do catálogo').selectOption(service);
  await label(dentist,'Material').fill('Resina fictícia');
  await label(dentist,'Cor').fill('A2');
  await label(dentist,'Dentes FDI separados por espaço').fill('11 12');
  await label(dentist,'Referências internas, uma por linha').fill('stl:ARQUIVO-FICTICIO');
  const id=await submit(dentist,'Criar rascunho','create',false);
  await dentist.waitForURL(origin+root+'/'+id);
  await title(dentist,'Especificações técnicas').waitFor();
  await capture(dentist,'ordem-servico');
  const dentistStage=button(dentist,'Confirmar etapa').locator('xpath=ancestor::form');
  await label(dentistStage,'Próxima etapa').selectOption('requested');
  await label(dentistStage,'Justificativa').fill('Solicitação fictícia');
  await submit(dentist,'Confirmar etapa','transition');
  const job=await read(dentist,{op:'order',id});
  assert.equal(job.state,'requested');

  await admin.goto(origin+root+'/'+id);
  await title(admin,'Acompanhamento').waitFor();
  const adminStage=button(admin,'Confirmar etapa').locator('xpath=ancestor::form');
  await label(adminStage,'Próxima etapa').selectOption('sent');
  await label(adminStage,'Justificativa').fill('Expedição fictícia');
  await submit(admin,'Confirmar etapa','transition');
  for(const state of ['production','finished','received','checked']){
    const current=await read(admin,{op:'order',id});
    await command(admin,{op:'transition',id,version:current.version,state,reason:'Ocorrência fictícia',date:today});
  }
  await admin.reload();
  await title(admin,'Financeiro e custo').waitFor();
  const options=await read(admin,{op:'options'});
  await summary(admin,'Autorizar conta a pagar').click();
  const financeForm=button(admin,'Gerar obrigação financeira').locator('xpath=ancestor::form');
  await label(financeForm,'Categoria financeira').selectOption(category);
  await label(financeForm,'Centro de custo').selectOption(options.centers[0].id);
  await label(financeForm,'Justificativa').fill('Obrigação fictícia');
  await submit(admin,'Gerar obrigação financeira','payable');
  await summary(admin,'Reconhecer custo na DRE').click();
  const costForm=button(admin,'Reconhecer custo laboratorial').locator('xpath=ancestor::form');
  await label(costForm,'Centro de custo').selectOption(options.centers[0].id);
  await label(costForm,'Justificativa').fill('Conferência de custo fictício');
  await submit(admin,'Reconhecer custo laboratorial','cost');
  assert.equal((await read(admin,{op:'order',id})).cost.amount,9150);
  await capture(admin,'acompanhamento');
  await admin.goto(origin+root);
  await title(admin,'Central laboratorial').waitFor();
  await admin.getByRole('row').filter({hasText:supplierName}).waitFor();
  await capture(admin,'central-laboratorial');

  const {page:finance}=await login('financeiro',390);
  await finance.goto(origin+root+'/'+id);
  await title(finance,'Acompanhamento').waitFor();
  assert.equal(await finance.getByText('ARQUIVO-FICTICIO',{exact:false}).count(),0);
  assert.equal((await read(finance,{op:'order',id})).patient,null);
  assert.equal(await finance.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal((await finance.request.post(production+api,{data:{}})).status(),404);
  assert.equal((await finance.goto(production+root)).status(),404);
  console.log('✓ Chromium V20: MFA, parceiro, catálogo, ordem clínica, recebimento, conta a pagar, custo, segregação e bloqueio de produção.');
}finally{await browser.close();}
