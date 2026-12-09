import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { accounts, auth, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, exactButton as button, safeAdminMask } from './agenda-browser-actions.mjs';

const target={reception:'/admin/recepcao',requests:'/admin/solicitacoes',waiting:'/admin/lista-de-espera'};
const book='/api/agendamento';
const ops='/api/admin/operacoes';
const labels={reception:'Reception Pro',requests:'Central de Solicitações',waiting:'Smart Waiting List'};
const options={viewport:{width:1540,height:1050},locale:'pt-BR',reducedMotion:'reduce'};
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const dialog=(page)=>page.getByRole('dialog');
const panel=(page,name)=>page.locator('.adm-ops-record').filter({has:heading(page,name)});
const unique=randomUUID().slice(0,8).replace(/\d/g,(digit)=>String.fromCharCode(107+Number(digit)));
const referee=(id)=>id.replaceAll('-','').slice(0,12);
const operation=(response,op)=>response.url().endsWith(adminAgenda) && response.request().method()==='POST' &&
  response.request().postDataJSON()?.command?.op===op;

async function capture(page,name,mask=[]){
  if(!name)return;
  await page.evaluate(()=>document.fonts.ready);
  await snapshot(page,name,[...safeAdminMask(page),page.locator('.footer-legal,input[name=referencia],input[type=tel],input[type=email],.agenda-review-contact dd,.agenda-protocol div:first-child dd'),...mask]);
  console.log('Captura '+name+' · '+new URL(page.url()).pathname);
}
async function authenticate(page,role){
  await page.goto(origin+'/admin/login');
  await showMfa(page,await fixture(role),true);
  await verify(page,(await enroll(page)).secret);
}
async function open(page,module){
  await page.goto(origin+target[module]);
  await heading(page,labels[module]).waitFor();
}
async function operationRead(page,module,filters={}){
  const response=await page.request.post(origin+ops,{data:{kind:'read',module,filters},headers:{Origin:origin}});
  assert.equal(response.status(),200, (await response.json()).mensagem);
  assert.match(response.headers()['cache-control'],/no-store/);
  return response.json();
}
async function watchOperation(page,op,press,expected=200){
  const response=page.waitForResponse((result)=>operation(result,op));
  await button(dialog(page),press).click();
  const actual=await response;
  assert.equal(actual.status(),expected,(await actual.json()).mensagem);
  return actual.json();
}
async function startChecking(page,name){
  await panel(page,name).waitFor();
  await button(panel(page,name),'Detalhes e ações').click();
  await heading(dialog(page),name).waitFor();
}
async function journeyAction(page,op,choice,confirmation,shot,failure=200){
  await button(dialog(page),choice).click();
  await capture(page,shot);
  const result=await watchOperation(page,op,confirmation,failure);
  if(failure===200) await dialog(page).waitFor({state:'hidden'});
  return result;
}
async function publicRequest(page,name,includeScreens){
  await page.goto(origin+'/');
  await capture(page,includeScreens && '50-site-publico-preservado');
  await page.locator('header').getByRole('link',{name:'Agendar avaliação',exact:true}).first().click();
  await page.waitForURL((url)=>url.pathname==='/contato');
  await page.getByLabel('Motivo do atendimento',{exact:true}).selectOption({label:'Outro'});
  await page.getByRole('link',{name:'Escolher data e horário',exact:true})
    .and(page.locator('a[href$="tratamento=outros-cuidados"]')).click();
  await page.waitForURL((url)=>url.searchParams.get('tratamento')==='outros-cuidados');
  assert.equal(await page.getByLabel('Motivo da avaliação',{exact:true}).inputValue(),'outros-cuidados');
  await button(page,'Continuar').click();
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',dateStyle:'short'}).format(new Date());
  await page.locator('button[data-date="'+today+'"][aria-disabled="false"]').click({timeout:8000});
  await button(page,'Continuar').click();
  await page.locator('.agenda-slot-grid button:not([disabled])').first().click();
  await button(page,'Continuar').click();
  await button(page,'Preencher dados fictícios').click();
  await page.getByLabel('Nome completo').fill(name);
  await page.getByRole('checkbox').check();
  await button(page,'Continuar').click();
  await button(page,'Continuar').click();
  const saved=page.waitForResponse((result)=>result.url().endsWith(book+'/solicitacoes') && result.status()===200);
  await button(page,'Enviar solicitação').click();
  const {protocolo}=await (await saved).json();
  assert.match(protocolo,/^TST-[A-F0-9]{32}$/);
  await heading(page,'Solicitação registrada').waitFor();
  await capture(page,includeScreens && 'apoio-protocolo');
  return { protocol:protocolo,today };
}
async function findRequest(page,id){
  const protocol=page.getByLabel('Protocolo',{exact:true});
  await protocol.fill(id);
  await button(page,'Buscar').click();
  await page.locator('code').getByText(id,{exact:true}).waitFor();
}
async function audit(page,kind,op,id,shot){
  await page.goto(origin+'/admin/auditoria');
  await page.getByLabel('Tipo de evento').selectOption(kind);
  await page.locator('select[name=operacao]').selectOption(op);
  await page.getByLabel('Referência do evento').fill(referee(id));
  await button(page,'Filtrar').click();
  const row=page.getByRole('row').filter({ hasText:referee(id) });
  await row.waitFor();
  await row.getByRole('cell',{name:'permitido',exact:true}).waitFor();
  await capture(page,shot,[page.locator('tbody td:nth-child(3),tbody td:nth-child(5)')]);
}

try {
  const owner=await browser.newContext(options);
  const recep=await browser.newContext(options);
  const publicContext=await browser.newContext(options);
  const writer=await owner.newPage();
  const receiver=await recep.newPage();
  const publicPage=await publicContext.newPage();
  watch(writer);watch(receiver);
  if(process.argv.includes('--smoke')){
    await authenticate(writer,'administrador');
    for(const section of ['reception','requests','waiting']){
      await open(writer,section);await operationRead(writer,section);
    }
    console.log('OK três módulos autenticados com registros persistidos.');
  } else {
    await authenticate(writer,'administrador');
    await authenticate(receiver,'recepcao');
    const cold=await browser.newPage({javaScriptEnabled:false});
    await cold.goto(origin+'/admin/login');
    assert.equal(await cold.locator('.adm-auth-form').getAttribute('method'),'post');
    assert.ok(await button(cold,'Entrar').isDisabled());
    await cold.close();
    assert.equal((await publicPage.request.post(origin+ops,{headers:{Origin:origin},data:{}})).status(),401);
    await open(writer,'reception');
    await writer.getByRole('heading',{name:'Aguardando chegada',exact:false}).first().waitFor();
    await capture(writer,'01-recepcao-claro');
    await button(writer,'Ativar tema escuro').click();
    await capture(writer,'02-recepcao-escuro');
    await button(writer,'Ativar tema claro').click();
    await open(receiver,'reception');
    await capture(receiver,'41-perfil-recepcao');
    console.log('OK login AAL2, proteção antes da hidratação, acesso anônimo negado e temas.');

    for(const [index,admin] of [[0,writer],[1,receiver]]){
      const proof=index===0;
      const name='Pessoa Fictícia Jornada '+(proof ? 'Primeira ' : 'Segunda ')+unique;
      const visitor=index===0 ? publicPage : await publicContext.newPage();
      const {protocol,today}=await publicRequest(visitor,name,proof);
      await open(admin,'requests');
      await capture(admin,proof && '17-central-solicitacoes');
      await findRequest(admin,protocol);
      await capture(admin,proof && '18-busca-protocolo',[admin.getByLabel('Protocolo',{exact:true})]);
      const row=panel(admin,name);
      await row.getByText('Solicitado',{exact:true}).waitFor();
      await capture(admin,proof && '19-solicitacao-pendente',[admin.getByLabel('Protocolo',{exact:true})]);
      await button(row,'Abrir solicitação').click();
      await button(dialog(admin),'Confirmar').click();
      await capture(admin,proof && '20-confirmacao-solicitacao',[admin.getByLabel('Protocolo',{exact:true})]);
      const confirmed=await watchOperation(admin,'confirm','Confirmar solicitação');
      await dialog(admin).waitFor({state:'hidden'});
      const persisted=(await agendaRead(admin,today)).events.find(({id})=>id===confirmed.id);
      assert.equal(persisted.protocol,protocol);
      assert.equal(persisted.status,'confirmado');
      await admin.goto(origin+'/admin/agenda?data='+today);
      await admin.locator('[data-id="'+confirmed.id+'"]').waitFor();
      await capture(admin,proof && '21-solicitacao-na-agenda');
      await open(admin,'reception');
      await panel(admin,name).waitFor();
      await capture(admin,proof && '03-aguardando-chegada');
      if(proof) await open(receiver,'reception');
      await startChecking(admin,name);
      const roundStart=performance.now();
      await journeyAction(admin,'arrive','Registrar chegada','Confirmar chegada',proof && '04-registrar-chegada');
      await panel(admin,name).getByText('Na recepção',{exact:true}).waitFor();
      if(proof) {
        await panel(receiver,name).getByText('Na recepção',{exact:true}).waitFor({timeout:15000});
        assert.ok(performance.now()-roundStart<15000);
        console.log('Recepção atualizada na sessão independente em '+Math.round(performance.now()-roundStart)+' ms.');
      }
      await capture(admin,proof && '05-na-recepcao');
      await panel(admin,name).getByText(/Aguardando há \d+ min/).waitFor();
      await capture(admin,proof && '06-tempo-de-espera');
      await startChecking(admin,name);
      await journeyAction(admin,'start','Iniciar atendimento','Confirmar início',proof && '08-iniciar-atendimento');
      await panel(admin,name).getByText('Em atendimento',{exact:true}).waitFor();
      await capture(admin,proof && '09-em-atendimento');
      await startChecking(admin,name);
      await journeyAction(admin,'finish','Concluir atendimento','Confirmar conclusão',proof && '10-concluir-atendimento');
      await startChecking(admin,name);
      await journeyAction(admin,'depart','Registrar saída','Confirmar saída',proof && '11-registrar-saida');
      await admin.reload();
      await startChecking(admin,name);
      await dialog(admin).getByRole('heading',{name:'Histórico operacional'}).waitFor();
      await dialog(admin).getByText('Registro de saída',{exact:true}).waitFor();
      await capture(admin,proof && '12-jornada-completa');
      if(proof) await audit(writer,'recepcao','depart',confirmed.id,'37-auditoria-jornada');
      console.log('OK jornada completa e persistida com perfil '+(proof ? 'Administrador' : 'Recepção')+'.');
    }
  }
  assert.deepEqual(observed,[]);
} catch(error){
  console.error(redact(error?.stack ?? error));process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
