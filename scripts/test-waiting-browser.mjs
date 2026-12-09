import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accounts, auth, browser, fixture, enroll, observed, origin, production, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { profA, removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, available, createPayload, exactButton as button, futureDay, runCommand, safeAdminMask, services } from './agenda-browser-actions.mjs';

const operations='/api/admin/operacoes';
const waiting='/admin/lista-de-espera';
const options={viewport:{width:1540,height:1050},locale:'pt-BR',reducedMotion:'reduce'};
const tag=randomUUID().slice(0,6).replace(/\d/g,(digit)=>String.fromCharCode(107+Number(digit)));
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const dialog=(page)=>page.getByRole('dialog');
const card=(scope,name)=>scope.locator('.adm-ops-record').filter({hasText:name});
const short=(id)=>id.replaceAll('-','').slice(0,12);
const command=(response,op)=>response.url().endsWith(adminAgenda) && response.request().method()==='POST' &&
  response.request().postDataJSON()?.command?.op===op;
const weekday=(day)=>new Date(day+'T12:00Z').getUTCDay();

async function shot(page,name){
  if(!name) return;
  await page.evaluate(()=>document.fonts.ready);
  await snapshot(page,name,[...safeAdminMask(page),page.locator('input[type=tel],input[name=referencia],tbody td:nth-child(3),tbody td:nth-child(5),.footer-legal')]);
  console.log('Captura '+name+' · '+new URL(page.url()).pathname);
}
async function send(page,op,label,code=200){
  const result=page.waitForResponse((response)=>command(response,op));
  await button(dialog(page),label).click();
  const response=await result;
  const body=await response.json();
  assert.equal(response.status(),code,body.mensagem);
  if(code===200) await dialog(page).waitFor({state:'hidden'});
  return body;
}
async function listings(page,module,filters={}){
  const response=await page.request.post(origin+operations,{headers:{Origin:origin},data:{kind:'read',module,filters}});
  const payload=await response.json();
  assert.equal(response.status(),200,payload.mensagem);
  return payload;
}
async function publicSlots(page,date){
  const response=await page.request.get(origin+'/api/agendamento/disponibilidade?data='+date,{headers:{'X-Booking-Service':'clareamento-dental'}});
  assert.equal(response.status(),200);
  return (await response.json()).map(({inicio})=>inicio);
}
async function open(page){
  await page.goto(origin+waiting);
  await heading(page,'Smart Waiting List').waitFor();
  await page.getByLabel('Situação',{exact:true}).waitFor();
}
async function requestEntry(page,name,day,number){
  await button(page,'Adicionar à lista de espera').click();
  await dialog(page).getByLabel('Nome do contato fictício').fill(name);
  await dialog(page).getByLabel('Telefone fictício com DDD').fill('10000000000');
  await dialog(page).getByLabel('Serviço desejado').selectOption(services.whitening);
  await dialog(page).getByLabel('Profissional preferencial').selectOption(profA);
  await dialog(page).getByLabel('Aceita outro profissional elegível').uncheck();
  await dialog(page).getByLabel('Data inicial').fill(day);
  await dialog(page).getByLabel('Data final').fill(day);
  await dialog(page).getByLabel('Horário desde').fill('14:15');
  await dialog(page).getByLabel('Horário até').fill('15:00');
  assert.ok(weekday(day)>0 && weekday(day)<6);
  await shot(page,number && '25-formulario-lista');
  return send(page,'wait-create','Salvar entrada');
}

try {
  const context=await browser.newContext(options);
  const page=await context.newPage();
  watch(page);
  await page.goto(origin+'/admin/login');
  await showMfa(page,await fixture('administrador'),true);
  await verify(page,(await enroll(page)).secret);
  const service=services.whitening;
  const date=await futureDay(page,async(day)=>weekday(day)>0 && weekday(day)<6 && (await available(page,day,service,profA)).includes('14:15'));
  const name='Pessoa Fictícia Encaixe '+tag;
  const other='Pessoa Fictícia Concorrência '+tag;
  await open(page);
  await button(page,'Adicionar à lista de espera').waitFor();
  await page.waitForFunction(()=>!document.querySelector('.adm-heading .adm-primary')?.disabled);
  await shot(page,'24-lista-de-espera');
  const entry=await requestEntry(page,name,date,true);
  await card(page,name).waitFor();
  await shot(page,'26-entrada-persistida');
  await page.reload();
  await page.getByLabel('Buscar contato').fill(name);
  await button(page,'Buscar').click();
  await button(card(page,name),'Abrir entrada').click();
  await button(dialog(page),'Alterar preferências').click();
  await dialog(page).getByLabel('Prioridade administrativa').selectOption('1');
  await shot(page,'27-preferencias-lista');
  await send(page,'wait-update','Salvar preferências');
  assert.equal((await listings(page,'waiting',{entry:entry.id})).rows[0].priority,1);

  const occupied=await runCommand(page,createPayload(date,'14:15',service,'Pessoa Fictícia Reserva '+tag));
  assert.ok(!(await listings(page,'suggestions',{from:date,entry:entry.id})).rows.length);
  assert.ok(!(await publicSlots(page,date)).includes('14:15'));
  const initial=(await agendaRead(page,date)).events.find(({id})=>id===occupied.id);
  await runCommand(page,{op:'cancel',id:initial.id,version:initial.version});
  assert.ok((await publicSlots(page,date)).includes('14:15'));
  await card(page,name).waitFor();
  await button(card(page,name),'Abrir entrada').click();
  await button(dialog(page),'Consultar encaixes').click();
  await card(dialog(page),name).waitFor();
  await shot(page,'28-horario-liberado');
  await shot(page,'29-candidato-compativel');
  await button(dialog(page),'Fechar painel').click();
  await open(page);
  const alternative=await requestEntry(page,other,date,false);
  await page.goto(origin+'/admin/agenda?data='+date);
  await button(page,'Encaixes').click();
  await heading(dialog(page),'Encaixes').waitFor();
  await card(dialog(page),name).waitFor();
  await shot(page,'30-painel-encaixes');
  await button(card(dialog(page),name),'Selecionar encaixe').click();
  await shot(page,'31-confirmacao-encaixe');
  const blocked=await runCommand(page,{op:'block',professionalId:profA,date,time:'14:00',end:'15:15',reason:'indisponibilidade'});
  await send(page,'wait-match','Confirmar encaixe',409);
  await dialog(page).getByRole('alert').first().waitFor();
  await shot(page,'34-recusa-encaixe');
  assert.equal((await listings(page,'waiting',{entry:entry.id})).rows[0].status,'aguardando');
  const block=(await agendaRead(page,date)).events.find(({id})=>id===blocked.id);
  await runCommand(page,{op:'unblock',id:block.id,version:block.version});

  let committed;
  await page.route('**'+adminAgenda,async(interception)=>{
    if(interception.request().method()!=='POST' || interception.request().postDataJSON()?.command?.op!=='wait-match') return interception.continue();
    const response=await interception.fetch();
    assert.equal(response.status(),200);
    committed=await response.json();
    await interception.fulfill({status:503,json:{mensagem:'Perda de resposta simulada.'}});
  });
  await send(page,'wait-match','Confirmar encaixe',503);
  await page.unroute('**'+adminAgenda);
  await button(dialog(page),'Fechar painel').click();
  await page.reload();
  await button(page,'Verificar operação anterior').click();
  await page.getByText(/Operação recuperada/).waitFor();
  await shot(page,'35-recuperacao');
  assert.equal((await agendaRead(page,date)).events.filter(({id})=>id===committed.appointmentId).length,1);
  assert.ok(!(await publicSlots(page,date)).includes('14:15'));
  assert.equal((await listings(page,'waiting',{entry:alternative.id})).rows[0].status,'aguardando');
  await page.locator('[data-id="'+committed.appointmentId+'"]').waitFor();
  await shot(page,'32-encaixe-na-agenda');
  await open(page);
  await card(page,name).getByText('Encaixado',{exact:true}).waitFor();
  await shot(page,'33-entrada-encaixada');
  await button(card(page,name),'Abrir entrada').click();
  await dialog(page).getByText('Confirmação de encaixe',{exact:true}).waitFor();
  await shot(page,'36-historico-lista');
  await page.goto(origin+'/admin/auditoria');
  await page.getByLabel('Tipo de evento').selectOption('espera');
  await page.locator('select[name=operacao]').selectOption('wait-match');
  await page.getByLabel('Referência do evento').fill(short(entry.id));
  await button(page,'Filtrar').click();
  await page.getByRole('row').filter({hasText:short(entry.id)}).getByText('Confirmação de encaixe',{exact:true}).waitFor();
  await shot(page,'38-auditoria-encaixe');
  console.log('OK fluxo completo de encaixe, disponibilidade, bloqueio concorrente, resposta perdida, recuperação e auditoria.');

  if(process.argv.includes('--smoke')) await listings(page,'waiting');
  const closed=await browser.newPage();
  assert.equal((await closed.goto(production+'/admin/recepcao')).status(),404);
  assert.equal((await closed.goto(production+'/admin/solicitacoes')).status(),404);
  assert.equal((await closed.goto(production+'/admin/lista-de-espera')).status(),404);
  assert.equal((await closed.request.post(production+operations,{data:{},headers:{Origin:production}})).status(),404);
  assert.equal((await closed.request.post(production+'/api/agendamento/solicitacoes',{data:{}})).status(),503);
  await closed.goto(production+'/agendamento');
  await closed.getByText('O envio online está indisponível.',{exact:true}).waitFor();
  await shot(closed,'51-producao-bloqueada');
  assert.deepEqual(observed,[]);
} catch(error){
  console.error(redact(error?.stack ?? error));process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
