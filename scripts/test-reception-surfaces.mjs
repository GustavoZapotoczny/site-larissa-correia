import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accounts, auth, axe, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { profA, profB, removeAccount, sql } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, agendaPost, exactButton as button, safeAdminMask, services } from './agenda-browser-actions.mjs';

const target={reception:'/admin/recepcao',requests:'/admin/solicitacoes',waiting:'/admin/lista-de-espera'};
const labels={reception:'Reception Pro',requests:'Central de Solicitações',waiting:'Smart Waiting List'};
const options={viewport:{width:1540,height:1000},locale:'pt-BR',reducedMotion:'reduce'};
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const dialog=(page)=>page.getByRole('dialog');
const card=(page,name)=>page.locator('.adm-ops-record').filter({has:heading(page,name)});
const mark=randomUUID().slice(0,7).replace(/\d/g,(digit)=>String.fromCharCode(107+Number(digit)));

async function shot(page,name){
  if(!name)return;
  await snapshot(page,name,[...safeAdminMask(page),page.locator('.footer-legal,input[type=tel],input[type=email],input[name=protocol],input[name=referencia]')]);
  console.log('Captura '+name+' · '+new URL(page.url()).pathname);
}
async function enter(page,role){
  await page.goto(origin+'/admin/login');
  await showMfa(page,await fixture(role),true);
  await verify(page,(await enroll(page)).secret);
}
function createPast(today, starts, status='confirmado', professional=profA){
  const id=randomUUID();
  const name='Pessoa Fictícia Operação '+mark+' '+(professional===profA ? 'Alfa' : 'Beta')+' '+starts.replace(':','');
  const version=sql(`with c as (insert into booking.patients(full_name,phone) values('${name}','+5510000000000') returning id),
    s as (select ('${today}'::date + '${starts}'::time) at time zone 'America/Sao_Paulo' as t)
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
    select '${id}',c.id,'${professional}','${services.short}',t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),
      booking.test_protocol(),'seed-teste','v12-teste-1' from c,s returning updated_at;
    ${status==='confirmado' ? `update booking.appointments set status='confirmado' where id='${id}' returning updated_at;` : ''}`).split('\n').at(-1);
  assert.ok(version);
  return {id,name,version:new Date(version).toISOString()};
}
async function details(page,name){await card(page,name).waitFor();await button(card(page,name),'Detalhes e ações').click();}
async function transition(page,op,choice,confirm,expected=200,proof){
  await button(dialog(page),choice).click();
  await shot(page,proof);
  const response=page.waitForResponse((result)=>result.url().endsWith(adminAgenda) &&
    result.request().method()==='POST' && result.request().postDataJSON()?.command?.op===op);
  await button(dialog(page),confirm).click();
  const actual=await response;
  assert.equal(actual.status(),expected, (await actual.json()).mensagem);
  if(expected===200) await dialog(page).waitFor({state:'hidden'});
}
try {
  const context=await browser.newContext(options);
  const page=await context.newPage();
  watch(page);
  await enter(page,'administrador');
  const {today}=await agendaRead(page);
  const partner=await context.newPage();
  await partner.goto(origin+target.reception);
  await heading(partner,'Reception Pro').waitFor();
  function freePast(professional) {
    const result=sql(`select to_char(starts,'HH24:MI') from generate_series(
      '${today}'::date::timestamp, '${today}'::date::timestamp+interval '7 hours', interval '32 minutes') starts
      where not exists (select 1 from booking.appointments a where a.professional_id='${professional}'
        and a.status in ('solicitado','confirmado') and a.occupied && tstzrange(
          starts at time zone 'America/Sao_Paulo',(starts+interval '30 minutes') at time zone 'America/Sao_Paulo','[)'))
      order by starts limit 1;`);
    assert.match(result,/^\d{2}:\d{2}$/);
    return createPast(today,result,'confirmado',professional);
  }
  const first=freePast(profA);
  const second=freePast(profA);
  const absent=freePast(profB);
  await page.goto(origin+target.reception);
  await details(page,absent.name);
  await dialog(page).getByText('Horário previsto ultrapassado · sem chegada',{exact:true}).waitFor();
  await shot(page,'07-indicador-atraso');
  await transition(page,'no-show','Registrar não comparecimento','Confirmar não comparecimento',200,'13-nao-comparecimento');
  await card(page,absent.name).getByText('Não compareceu',{exact:true}).waitFor();

  const stale=(await agendaRead(page,today)).events.find(({id})=>id===first.id);
  const invalid=await agendaPost(page,{kind:'command',key:randomUUID(),command:{op:'finish',id:first.id,version:stale.version}});
  assert.equal(invalid.status(),409);
  await details(page,first.name);
  await transition(page,'arrive','Registrar chegada','Confirmar chegada');
  await partner.bringToFront();
  await partner.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await card(partner,first.name).getByText('Na recepção',{exact:true}).waitFor({timeout:15000});
  await page.bringToFront();
  await details(page,first.name);
  await transition(page,'start','Iniciar atendimento','Confirmar início');
  await details(page,second.name);
  await transition(page,'arrive','Registrar chegada','Confirmar chegada');
  await details(page,second.name);
  await transition(page,'start','Iniciar atendimento','Confirmar início',409);
  await dialog(page).getByText(/já está em atendimento/).waitFor();
  await shot(page,'15-conflito-simultaneo');
  await button(dialog(page),'Fechar painel').click();
  await details(page,first.name);
  await transition(page,'finish','Concluir atendimento','Confirmar conclusão');
  const original = (await agendaRead(page,today)).events.find(({id})=>id===first.id);
  const correctedAt = Math.floor((Date.parse(original.journey.arrival)-60000)/60000)*60000;
  const corrected = new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})
    .format(new Date(correctedAt)).replace(' ','T');
  await details(page,first.name);
  await button(dialog(page),'Corrigir horário').click();
  const save = button(dialog(page),'Salvar correção');
  await dialog(page).getByLabel('Data e horário corrigidos (Brasília)',{exact:true}).fill(corrected);
  await dialog(page).locator('select[name=reason]').selectOption('erro-de-registro');
  assert.deepEqual(await dialog(page).locator('form').evaluate((form)=>Object.fromEntries(new FormData(form))),{
    milestone:'arrival',localTime:corrected,reason:'erro-de-registro',
  });
  const [result] = await Promise.all([
    page.waitForResponse((response)=>response.url().endsWith(adminAgenda) &&
      response.request().method()==='POST' && response.request().postDataJSON()?.command?.op==='journey-correct'),
    save.click(),
  ]);
  assert.equal(result.status(),200);
  await dialog(page).waitFor({state:'hidden'});
  assert.equal(Date.parse((await agendaRead(page,today)).events.find(({id})=>id===first.id).journey.arrival),correctedAt);
  await details(page,first.name);
  await dialog(page).getByText('Correção administrativa de horário',{exact:true}).waitFor();
  await button(dialog(page),'Fechar painel').click();
  await page.getByLabel('Profissional',{exact:true}).selectOption(profA);
  await card(page,first.name).waitFor();
  assert.equal(await card(page,absent.name).count(),0);
  await shot(page,'16-recepcao-filtrada');
  const invalidated=freePast(profA);
  await details(page,invalidated.name);
  await transition(page,'arrive','Registrar chegada','Confirmar chegada');
  await details(page,invalidated.name);
  const prior=(await agendaRead(page,today)).events.find(({id})=>id===invalidated.id);
  await page.route('**'+adminAgenda,async(interception)=>{
    if(interception.request().method()!=='POST' || interception.request().postDataJSON()?.command?.op!=='start')
      return interception.continue();
    const leave=await agendaPost(partner,{kind:'command',key:randomUUID(),
      command:{op:'depart-early',id:prior.id,version:prior.version,reason:'desistencia'}});
    assert.equal(leave.status(),200);
    await interception.continue();
  });
  await transition(page,'start','Iniciar atendimento','Confirmar início',409);
  await dialog(page).getByText(/atualizado por outro usuário/).waitFor();
  await shot(page,'14-transicao-recusada');
  await page.unroute('**'+adminAgenda);
  await page.goto(origin+'/admin');
  await heading(page,'Operação de hoje').waitFor();
  const metrics = await page.request.post(origin+'/api/admin/operacoes',{
    headers:{Origin:origin},data:{kind:'read',module:'reception',filters:{from:today}},
  });
  assert.equal(metrics.status(),200);
  const { completed, absent: absences } = (await metrics.json()).metrics;
  const persisted = page.getByRole('region',{name:'Indicadores operacionais persistidos'});
  for (const [label,value] of [['Concluídos',completed],['Não compareceram',absences]]) {
    const metric = persisted.locator('.adm-metric').filter({hasText:label});
    assert.equal(await metric.locator('dd').textContent(),String(value));
  }
  await shot(page,'39-dashboard');
  await heading(page,'Central de atenção').scrollIntoViewIfNeeded();
  await shot(page,'40-central-atencao');
  const auditRef=first.id.replaceAll('-','').slice(0,12);
  await page.goto(origin+'/admin/auditoria?tipo=recepcao&operacao=journey-correct&referencia='+auditRef);
  await page.getByRole('row').filter({hasText:'Correção administrativa de horário'}).getByText(auditRef,{exact:true}).waitFor();
  await page.goto(origin+'/admin/documentos-clinicos');
  await heading(page,'Acesso negado').waitFor();
  await shot(page,'49-documentos-negado');

  for(const [role,proof] of [['dentista','42-perfil-dentista'],['financeiro','43-financeiro-negado']]){
    const scoped=await browser.newPage(options);
    await enter(scoped,role);
    await scoped.goto(origin+target.reception);
    await heading(scoped,role==='dentista' ? 'Reception Pro' : 'Acesso negado').waitFor();
    if(role==='dentista'){
      await card(scoped,first.name).waitFor();
      assert.equal(await card(scoped,absent.name).count(),0);
      await details(scoped,second.name);
      assert.equal(await button(dialog(scoped),'Iniciar atendimento').count(),1);
      assert.equal(await button(dialog(scoped),'Registrar saída sem atendimento').count(),0);
      assert.equal(await button(dialog(scoped),'Corrigir horário').count(),0);
      await scoped.keyboard.press('Escape');
      await dialog(scoped).waitFor({state:'hidden'});
      await scoped.goto(origin+target.waiting);
      await heading(scoped,'Acesso negado').waitFor();
      await scoped.goto(origin+target.reception);
      await heading(scoped,'Reception Pro').waitFor();
    }
    await shot(scoped,proof);
    await scoped.close();
  }
  for(const [section,proof] of [['reception','44-recepcao-mobile'],['requests','45-solicitacoes-mobile'],['waiting','46-lista-mobile']]){
    for(const width of [360,390,430,768,1280,1440,1920]){
      await page.setViewportSize({width,height:950});
      await page.goto(origin+target[section]);
      await heading(page,labels[section]).waitFor();
      await page.locator('.adm-ops-filters').waitFor();
      const widest=await page.evaluate(()=>document.documentElement.scrollWidth);
      assert.ok(widest<=width,`${section} · ${widest}px em viewport de ${width}px`);
      if([390,1440].includes(width)) await axe(page,'.adm-ops',section+' '+width+' px');
      if(width===390) await shot(page,proof);
    }
  }
  const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await mobileContext.addCookies(await context.cookies());
  const mobile=await mobileContext.newPage();
  watch(mobile);
  const input=await mobileContext.newCDPSession(mobile);
  for (const [section, label] of [['reception','Recepção'],['requests','Solicitações'],['waiting','Lista de espera']]) {
    await mobile.goto(origin+target[section],{waitUntil:'domcontentloaded'});
    await heading(mobile,labels[section]).waitFor();
    await input.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await button(mobile,'Abrir menu').tap();
    const link=dialog(mobile).getByRole('link',{name:label,exact:true});
    await link.tap();
    await dialog(mobile).waitFor({state:'hidden'});
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=390));
  }
  assert.equal((await mobile.request.get(origin+'/favicon.ico')).status(),200);
  await mobileContext.close();
  assert.deepEqual(observed,[]);
  console.log('OK falta, atraso, recusa de transição, capacidade do profissional, outra aba, perfis, teclado e sete larguras por módulo.');
} catch(error){
  console.error(redact(error?.stack ?? error));process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
