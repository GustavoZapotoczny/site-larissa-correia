import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accounts, auth, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, available, exactButton as button, safeAdminMask, services } from './agenda-browser-actions.mjs';

const tool='/api/admin/operacoes';
const path='/admin/solicitacoes';
const form='/agendamento?tratamento=clareamento-dental';
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const dialog=(page)=>page.getByRole('dialog');
const tag=randomUUID().slice(0,6).replace(/\d/g,(digit)=>String.fromCharCode(107+Number(digit)));
const name='Pessoa Fictícia Solicitação '+tag;

async function capture(page,file){
  await snapshot(page,file,[...safeAdminMask(page),page.locator('input[name=protocol],input[type=tel],.footer-legal')]);
  console.log('Captura '+file+' · '+new URL(page.url()).pathname);
}
async function search(page,protocol){
  await page.getByRole('searchbox',{name:'Protocolo',exact:true}).fill(protocol);
  await button(page,'Buscar').click();
  await page.locator('code').getByText(protocol,{exact:true}).waitFor();
}
async function submit(page,op,label){
  const result=page.waitForResponse((response)=>response.url().endsWith(adminAgenda) && response.request().method()==='POST' &&
    response.request().postDataJSON()?.command?.op===op);
  await button(dialog(page),label).click();
  const response=await result;
  const data=await response.json();
  assert.equal(response.status(),200,data.mensagem);
  await dialog(page).waitFor({state:'hidden'});
  return data;
}
async function register(page){
  await page.goto(origin+form);
  await button(page,'Continuar').click();
  const calendar=page.getByRole('table',{name:/^Calendário:/});
  await calendar.waitFor();
  let date,time;
  for(let month=0;month<3&&!date;month++){
    const days=await calendar.locator('button[data-date][aria-disabled="false"]').evaluateAll((nodes)=>nodes.map((button)=>button.dataset.date).reverse());
    for(const day of days){
      const response=await page.request.get(origin+'/api/agendamento/disponibilidade?data='+day,{headers:{'X-Booking-Service':'clareamento-dental'}});
      const slots=await response.json();
      if(slots.length>=2 && Date.parse(slots.at(-1).id)-Date.parse(slots[0].id)>=75*60000){
        date=day;time=slots[0].inicio;break;
      }
    }
    if(!date&&!(await button(page,'Próximo mês').isDisabled())){
      const prior=await calendar.getAttribute('aria-label');
      await button(page,'Próximo mês').click();
      await page.waitForFunction((value)=>{
        const label=document.querySelector('.agenda-days')?.getAttribute('aria-label');
        return label && label!==value;
      },prior);
    }
  }
  assert.ok(date&&time,'Faltam duas vagas independentes da V12 para esta fixture.');
  await calendar.locator('button[data-date="'+date+'"]').click();
  await button(page,'Continuar').click();
  await button(page,time).click();
  await button(page,'Continuar').click();
  await button(page,'Preencher dados fictícios').click();
  await page.getByLabel('Nome completo').fill(name);
  await page.getByRole('checkbox').check();
  await button(page,'Continuar').click();
  await button(page,'Continuar').click();
  const saved=page.waitForResponse((response)=>response.url().endsWith('/api/agendamento/solicitacoes')&&response.status()===200);
  await button(page,'Enviar solicitação').click();
  const receipt=await(await saved).json();
  return {protocol:receipt.protocolo,date,time};
}
try {
  const context=await browser.newContext({viewport:{width:1540,height:1050},locale:'pt-BR',reducedMotion:'reduce'});
  const page=await context.newPage();
  watch(page);
  await page.goto(origin+'/admin/login');
  await showMfa(page,await fixture('recepcao'),true);
  await verify(page,(await enroll(page)).secret);
  const publicPage=await browser.newPage();
  const existing=await register(publicPage);
  await page.goto(origin+path);
  await heading(page,'Central de Solicitações').waitFor();
  await search(page,existing.protocol);
  const row=page.locator('.adm-ops-record').filter({has:heading(page,name)});
  await button(row,'Abrir solicitação').click();
  await button(dialog(page),'Remarcar').click();
  const free=(await available(page,existing.date,services.whitening)).filter((time)=>time!==existing.time);
  assert.ok(free.length);
  await dialog(page).getByLabel('Horário inicial').fill(free[0]);
  await dialog(page).getByText('Horário disponível para confirmação.',{exact:true}).waitFor();
  await capture(page,'22-remarcacao-central');
  const moved=await submit(page,'move','Confirmar remarcação');
  assert.ok((await agendaRead(page,existing.date)).events.some(({id,protocol,status})=>id===moved.id&&protocol===existing.protocol&&status==='solicitado'));
  await button(row,'Abrir solicitação').click();
  await button(dialog(page),'Cancelar solicitação').click();
  await capture(page,'23-cancelamento-central');
  const cancelled=await submit(page,'cancel','Confirmar cancelamento');
  assert.equal(cancelled.id,moved.id);
  assert.equal(cancelled.status,'cancelado');
  await row.getByText('Cancelado',{exact:true}).waitFor();
  await page.reload();
  await search(page,existing.protocol);
  await row.getByText('Cancelado',{exact:true}).waitFor();

  await page.route('**'+tool,(interception)=>interception.fulfill({status:503,json:{mensagem:'Falha simulada na consulta.'}}));
  await page.reload();
  await page.getByRole('alert').getByText('Falha simulada na consulta.',{exact:true}).waitFor();
  await page.unroute('**'+tool);
  await button(page,'Tentar novamente').click();
  await page.getByRole('searchbox',{name:'Protocolo',exact:true}).fill('TST-'+'0'.repeat(32));
  await button(page,'Buscar').click();
  await page.getByText('Nenhuma solicitação encontrada',{exact:true}).waitFor();
  assert.deepEqual(observed,[]);
  console.log('OK busca exata, remarcação e cancelamento mantêm referência, protocolo e histórico. Estados de erro e vazio verificados.');
} catch(error){
  console.error(redact(error?.stack ?? error));process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
