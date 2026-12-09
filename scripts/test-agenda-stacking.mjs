import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accounts, auth, browser, enroll, fixture, origin, redact, showMfa, verify } from './admin-browser-fixtures.mjs';
import { removeAccount } from './admin-local-fixtures.mjs';
import { agendaRead, available, createPayload, exactButton as button, futureDay, runCommand, services } from './agenda-browser-actions.mjs';

try {
  const page=await browser.newPage({viewport:{width:1440,height:1020},reducedMotion:'reduce'});
  const account=await fixture('administrador');
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  await verify(page,(await enroll(page)).secret);

  const time='11:00';
  const date=await futureDay(page,async(day)=>(await available(page,day,services.short)).includes(time));
  const suffix=randomUUID().slice(0,6);
  const historicalName='Pessoa Fictícia Histórica '+suffix;
  const activeName='Pessoa Fictícia Ativa '+suffix;
  const historical=await runCommand(page,createPayload(date,time,services.short,historicalName));
  const prior=(await agendaRead(page,date)).events.find(({id})=>id===historical.id);
  await runCommand(page,{op:'cancel',id:prior.id,version:prior.version});
  const active=await runCommand(page,createPayload(date,time,services.short,activeName));

  await page.goto(origin+'/admin/agenda?data='+date);
  const reservation=page.locator('[data-id="'+active.id+'"] .adm-event-open');
  const past=page.locator('[data-id="'+historical.id+'"] .adm-event-open');
  await past.waitFor();
  await reservation.scrollIntoViewIfNeeded();
  const hit=await reservation.evaluate((element)=>{
    const {left,top,width,height}=element.getBoundingClientRect();
    return document.elementFromPoint(left+width/2,top+height/2)?.closest('[data-id]')?.getAttribute('data-id');
  });
  assert.equal(hit,active.id);
  await reservation.click();
  await page.getByRole('dialog').getByRole('heading',{name:activeName}).waitFor();
  await button(page.getByRole('dialog'),'Fechar painel').click();
  await page.getByLabel('Situação',{exact:true}).selectOption('cancelado');
  await past.click();
  await page.getByRole('dialog').getByRole('heading',{name:historicalName}).waitFor();
  await page.keyboard.press('Escape');
  await past.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByRole('heading',{name:historicalName}).waitFor();
  console.log('OK clique abre reserva ativa sobreposta ao cancelamento. Filtro mantém a consulta ao histórico pelo mouse e teclado.');
} catch(error){
  console.error(redact(error?.stack ?? error));process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
