import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, snapshot, verify } from './admin-browser-fixtures.mjs';
import { container, sql } from './admin-local-fixtures.mjs';

assert.equal(container,'supabase_db_icon-v21-homologacao');
const endpoint='/api/admin/crm',root='/admin/crm';
const label=(s,name)=>s.getByLabel(name,{exact:true});
const button=(s,name)=>s.getByRole('button',{name,exact:true});
const heading=(s,name)=>s.getByRole('heading',{name,exact:true});
const summary=(s,name)=>s.locator('summary').filter({hasText:new RegExp('^'+name+'$')});
const request=(page,data)=>page.request.post(origin+endpoint,{headers:{Origin:origin},data});
const today=sql("select (now() at time zone 'America/Sao_Paulo')::date");
const yesterday=sql(`select '${today}'::date - 1`);
const notify=(page,text='Operação confirmada.')=>page.getByRole('status').filter({hasText:text});
const suffix=randomUUID().slice(0,8);
const leadName='Contato fictício '+suffix;
const email='crm-'+suffix+'@example.invalid';
const staffGrants=['crm.read','crm.write','crm.values','crm.privacy','crm.campaign','crm.assign','budgets.read'];
const submit=async(page,container,name,op)=>{
  const pending=page.waitForResponse((r)=>r.url()===origin+endpoint&&r.request().postDataJSON()?.command?.op===op);
  await button(container,name).click();
  const response=await pending;
  const body=await response.json();
  assert.equal(response.status(),200,JSON.stringify(body));
  assert.match(response.headers()['cache-control'],/private, no-store/);
  return body.id;
};
const command=async(page,command)=>{
  const response=await request(page,{action:'write',key:randomUUID(),command});
  const body=await response.json();
  assert.equal(response.status(),200,JSON.stringify(body));
  return body.id;
};
const read=async(page,query)=>{
  const response=await request(page,{action:'read',query});
  const body=await response.json();
  assert.equal(response.status(),200,JSON.stringify(body));
  return body;
};
async function login(role,viewport={width:1440,height:960}){
  const account=await fixture(role);
  if(role==='administrador')sql(`update booking.admin_users set permissions=permissions||array[${staffGrants.map((v)=>"'"+v+"'")}] where user_id='${account.id}';`);
  const page=await browser.newPage({viewport,locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  assert.equal((await request(page,{action:'read',query:{op:'list'}})).status(),403);
  await verify(page,(await enroll(page)).secret);
  return page;
}
async function capture(page,name){
  await page.addStyleTag({content:'nextjs-portal { display:none !important; }'});
  await snapshot(page,name,[page.locator('.adm-profile')]);
}
try {
  const admin=await login('administrador');
  await admin.goto(origin+root);
  await heading(admin,'Funil comercial').waitFor();
  await summary(admin,'Nova oportunidade').click();
  const create=button(admin,'Criar oportunidade').locator('xpath=ancestor::form');
  await label(create,'Nome do contato').fill(leadName);
  await label(create,'E-mail do contato').fill(email);
  await label(create,'Interesse declarado').fill('Avaliação inicial fictícia');
  await label(create,'Próxima ação').fill('Retornar durante a semana');
  await label(create,'Valor estimado (R$)').fill('1650,00');
  await button(create,'Verificar duplicidades').click();
  await notify(admin,'Nenhuma correspondência encontrada.').waitFor();
  const lead=await submit(admin,create,'Criar oportunidade','create');
  await admin.waitForURL(origin+root+'/'+lead);
  await heading(admin,'Oportunidade').waitFor();
  await summary(admin,'Nova tarefa').click();
  const taskForm=button(admin,'Criar tarefa').locator('xpath=ancestor::form');
  await label(taskForm,'Prazo do follow-up').fill(yesterday);
  await label(taskForm,'Lembrete interno').fill(yesterday);
  const task=await submit(admin,taskForm,'Criar tarefa','task');
  await admin.getByText('Lembrete ativo',{exact:true}).waitFor();
  await summary(admin,'Nova tarefa').click();
  await capture(admin,'oportunidade');
  await admin.goto(origin+root);
  const card=admin.locator('.adm-crm-deal').filter({hasText:leadName});
  await card.waitFor();
  const contacted=admin.getByRole('region',{name:'Contato realizado',exact:true});
  await card.dragTo(contacted,{sourcePosition:{x:8,y:8},targetPosition:{x:50,y:70}});
  await contacted.getByText(leadName,{exact:true}).waitFor();
  const stagePicker=label(card,'Mover '+leadName+' para');
  await stagePicker.focus();
  await admin.keyboard.press('End');
  assert.equal(await stagePicker.inputValue(),'lost');
  await button(card,'Mover').focus();
  await admin.keyboard.press('Enter');
  const to=admin.getByRole('region',{name:'Perdido',exact:true});
  await heading(admin,'Registrar perda').waitFor();
  await admin.getByRole('textbox',{name:'Motivo da mudança',exact:true}).fill('Prazo fictício incompatível');
  await submit(admin,admin,'Confirmar mudança','move');
  await to.getByText(leadName,{exact:true}).waitFor();
  assert.equal((await read(admin,{op:'opportunity',id:lead})).stage,'lost');
  await command(admin,{op:'create',name:'Contato fictício de referência '+suffix,email:'crm-reference-'+suffix+'@example.invalid',
    origin:'referral',channel:'phone',interest:'Retorno comercial fictício',priority:'high',nextAction:'Confirmar disponibilidade'});
  await admin.reload();
  await admin.getByText('Contato fictício de referência '+suffix,{exact:true}).waitFor();
  await label(admin,'Buscar oportunidade').fill(suffix);
  await button(admin,'Aplicar filtros').click();
  await admin.getByText(leadName,{exact:true}).waitFor();
  await capture(admin,'funil');

  await admin.goto(origin+root+'/follow-up');
  await heading(admin,'Follow-up').waitFor();
  const taskRow=admin.getByRole('row').filter({hasText:leadName});
  await taskRow.getByText('Lembrete ativo',{exact:true}).waitFor();
  await button(taskRow,'Abrir tarefa').click();
  await heading(admin,'Acompanhamento comercial').waitFor();
  await capture(admin,'follow-up');
  const edit=button(admin,'Atualizar tarefa').locator('xpath=ancestor::form');
  await label(edit,'Nova situação').selectOption('done');
  await submit(admin,edit,'Atualizar tarefa','task-edit');
  assert.equal((await read(admin,{op:'task-history',id:task}))[0].state,'done');

  await admin.goto(origin+root+'/campanhas');
  await heading(admin,'Campanhas').waitFor();
  await summary(admin,'Nova campanha').click();
  await label(admin,'Nome da campanha').fill('Campanha de teste '+suffix);
  await label(admin,'Finalidade promocional').fill('Prévia de ações de relacionamento');
  await label(admin,'Canal planejado').selectOption('email');
  await label(admin,'Modelo de mensagem').fill('Comunicado de {{clinica}}.');
  const campaign=await submit(admin,admin,'Criar campanha','campaign');
  await button(admin.getByRole('row').filter({hasText:suffix}),'Abrir campanha').click();
  await heading(admin,'Prévia da mensagem').waitFor();
  assert.equal((await read(admin,{op:'preview',id:campaign})).audience,0);
  await admin.getByText('Comunicado de ICON Smile Clinic.',{exact:true}).waitFor();
  assert.equal((await admin.request.post(production+endpoint,{data:{}})).status(),404);
  assert.equal((await admin.goto(production+root)).status(),404);

  const finance=await login('financeiro',{width:390,height:844});
  assert.equal((await request(finance,{action:'read',query:{op:'list'}})).status(),403);
  await admin.goto(origin+root);
  await admin.setViewportSize({width:390,height:844});
  await heading(admin,'Funil comercial').waitFor();
  await admin.getByRole('region',{name:'Quadro de etapas do funil'}).waitFor();
  assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await button(admin,'Lista').click();
  await admin.getByRole('table',{name:'Lista de oportunidades'}).waitFor();
  assert.equal(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log('✓ Chromium V21: MFA, lead, duplicidade, teclado, arraste, follow-up, campanhas, segregação, formato móvel e bloqueio de produção.');
}finally{await browser.close();}
