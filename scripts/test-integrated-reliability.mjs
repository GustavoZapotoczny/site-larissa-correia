import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { origin, production, auth, browser, accounts, observed, fixture, redact, showMfa, enroll, verify, watch, snapshot } from './admin-browser-fixtures.mjs';
import { profA, removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, agendaPost, available, chooseDay, exactButton as button, futureDay, safeAdminMask, services, timeline } from './agenda-browser-actions.mjs';

const options = { viewport: { width: 1440, height: 1030 }, reducedMotion: 'reduce', locale: 'pt-BR' };
const route = '/agendamento?tratamento=clareamento-dental';
const publicApi = '/api/agendamento';
const tag = randomUUID().slice(0, 6).replace(/\d/g, (digit) => String.fromCharCode(107 + Number(digit)));
const dialog = (page) => page.getByRole('dialog');
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const next = (page) => button(page, 'Continuar');
const event = (page, id) => timeline(page).locator('[data-id="' + id + '"]');
const ref = (id) => id.replaceAll('-', '').slice(0, 12);
const command = (result) => result.url().endsWith(adminAgenda) &&
  result.request().method() === 'POST' && result.request().postDataJSON()?.kind === 'command';

async function capture(page, filename, extra = []) {
  if (!filename) return;
  await page.evaluate(() => document.fonts.ready);
  await snapshot(page, filename, [...safeAdminMask(page), page.locator('.footer-legal'), ...extra]);
  console.log('Captura ' + filename + ' · ' + new URL(page.url()).origin + new URL(page.url()).pathname);
}

async function publicSlots(page, day) {
  const result = await page.request.get(origin + publicApi + '/disponibilidade?data=' + day, {
    headers: { 'X-Booking-Service': 'clareamento-dental' },
  });
  assert.equal(result.status(), 200);
  assert.match(result.headers()['cache-control'], /no-store/);
  return result.json();
}

async function publicCalendar(page) {
  await next(page).click();
  await heading(page, 'Escolha a data').waitFor();
  const calendar = page.getByRole('table', { name: /^Calendário:/ });
  await calendar.waitFor();
  return calendar;
}

async function nextMonth(page, calendar) {
  const label = await calendar.getAttribute('aria-label');
  await button(page, 'Próximo mês').click();
  await page.waitForFunction((prior) => {
    const now = document.querySelector('.agenda-days')?.getAttribute('aria-label');
    return now && now !== prior;
  }, label);
}

async function publicTimePage(page, day, today) {
  await page.goto(origin + route);
  const calendar = await publicCalendar(page);
  const hops=(Number(day.slice(0,4))-Number(today.slice(0,4)))*12+Number(day.slice(5,7))-Number(today.slice(5,7));
  for(let month=0;month<hops;month++) await nextMonth(page,calendar);
  await calendar.locator('button[data-date="' + day + '"]').click();
  await next(page).click();
  await heading(page, 'Escolha o horário').waitFor();
  await page.locator('.agenda-slot-grid button').first().waitFor();
}

async function publicRequest(page, via, name, screenshots) {
  if (via === 'home') {
    await page.goto(origin + '/');
    const call = page.locator('header').getByRole('link', { name: 'Agendar avaliação', exact: true }).first();
    await call.waitFor();
    if (screenshots) await capture(page, '01-home-cta');
    await call.click();
  } else await page.goto(origin + '/contato#avaliacao');
  await page.waitForURL('**/contato#avaliacao');
  assert.equal(new URL(page.url()).origin, origin);
  await page.getByLabel('Motivo do atendimento').selectOption({ label: 'Clareamento' });
  const call = page.getByRole('link', { name: 'Escolher data e horário' });
  await call.waitFor();
  if (screenshots) await capture(page, '02-contato-integrado');
  await call.click();
  await heading(page, 'Qual é o motivo da avaliação?').waitFor();
  assert.equal(new URL(page.url()).origin, origin);
  assert.equal(await page.locator('#agenda-motivo').inputValue(), 'clareamento-dental');
  await page.getByText('Ambiente de testes', { exact: true }).waitFor();
  if (screenshots) await capture(page, '03-servico');
  const calendar = await publicCalendar(page);
  const dates = calendar.locator('button[data-date][aria-disabled="false"]');
  if (!(await dates.count())) await nextMonth(page, calendar);
  const day = await dates.first().getAttribute('data-date');
  assert.ok(day);
  if (screenshots) await capture(page, '04-calendario');
  await dates.first().click();
  await next(page).click();
  await heading(page, 'Escolha o horário').waitFor();
  await page.locator('.agenda-slot-grid button:not([disabled])').first().click();
  if (screenshots) await capture(page, '05-horarios');
  await next(page).click();
  await button(page, 'Preencher dados fictícios').click();
  await page.getByLabel('Nome completo').fill(name);
  await page.getByRole('checkbox').check();
  if (screenshots) await capture(page, '06-pre-cadastro', [page.locator('#agenda-telefone, #agenda-email')]);
  await next(page).click();
  await heading(page, 'Revise sua solicitação').waitFor();
  if (screenshots) await capture(page, '07-revisao', [page.locator('.agenda-review-contact dd')]);
  await next(page).click();
  const saved = page.waitForResponse((response) => response.url().endsWith(publicApi + '/solicitacoes') && response.status() === 200);
  await button(page, 'Enviar solicitação').click();
  const receipt = await (await saved).json();
  assert.equal(receipt.estado, 'solicitado');
  assert.match(receipt.protocolo, /^TST-[A-F0-9]{32}$/);
  await heading(page, 'Solicitação registrada').waitFor();
  if (screenshots) await capture(page, '08-protocolo', [page.locator('.agenda-protocol div:first-child dd')]);
  return { day, protocol: receipt.protocolo };
}

async function authenticate(page, role) {
  await page.goto(origin + '/admin/login');
  await showMfa(page, await fixture(role), true);
  assert.equal((await page.request.get(origin + adminAgenda)).status(), 403);
  await verify(page, (await enroll(page)).secret);
}

async function openAgenda(page, day) {
  await page.goto(origin + '/admin/agenda');
  await heading(page,'Agenda Pro').waitFor();
  await chooseDay(page, day);
}

async function submit(page, label, status = 200) {
  const responded = page.waitForResponse(command);
  await button(dialog(page), label).click();
  const result = await responded;
  assert.equal(result.status(), status);
  if (status === 200) await dialog(page).waitFor({ state: 'hidden' });
  return result.json();
}

async function audit(page, appointment, screenshotName) {
  await page.locator('#admin-sidebar').getByRole('link', { name: 'Auditoria', exact: true }).click();
  await heading(page, 'Auditoria').waitFor();
  await page.getByLabel('Operação').selectOption('confirm');
  await page.getByLabel('Referência do evento').fill(ref(appointment));
  await button(page, 'Filtrar').click();
  const table = page.getByRole('table', { name: 'Operações da agenda' });
  const row = table.getByRole('row').filter({ hasText: ref(appointment) });
  await row.waitFor();
  assert.equal(await row.getByRole('cell', { name: 'Confirmação', exact: true }).count(), 1);
  assert.equal(await row.getByRole('cell', { name: 'permitido', exact: true }).count(), 1);
  const cells = await row.getByRole('cell').allTextContents();
  assert.equal(cells.length, 5);
  assert.ok(cells[0] && cells[2]);
  assert.equal(cells[4],ref(appointment));
  await capture(page, screenshotName, [table.locator('td:nth-child(3), td:last-child'), page.locator('input[name=referencia]')]);
}

async function confirmPublic(page, inspector, request, screenshots) {
  await openAgenda(page, request.day);
  const data = await agendaRead(page, request.day);
  const record = data.events.find(({ protocol }) => protocol === request.protocol);
  assert.ok(record);
  assert.equal(record.status, 'solicitado');
  assert.equal(record.professionalId, profA);
  assert.equal(record.serviceId, services.whitening);
  assert.equal((Date.parse(record.endsAt)-Date.parse(record.startsAt))/60000,45);
  await page.getByLabel('Buscar na agenda').fill(request.protocol);
  await button(page, 'Buscar').click();
  assert.equal(await timeline(page).locator('.adm-cal-event').count(), 1);
  if (screenshots) await capture(page, '09-solicitacao-na-agenda', [page.getByLabel('Buscar na agenda')]);
  await event(page,record.id).locator('.adm-event-open').click();
  await dialog(page).getByText('Solicitação do site', { exact:true }).waitFor();
  assert.equal(await dialog(page).getByText(request.protocol,{exact:true}).count(),1);
  if (screenshots) await capture(page, '10-origem-publica', [page.getByLabel('Buscar na agenda')]);
  await button(dialog(page), 'Confirmar solicitação').click();
  if (screenshots) await capture(page, '11-confirmacao', [page.getByLabel('Buscar na agenda')]);
  const result = await submit(page, 'Confirmar solicitação');
  assert.equal(result.id,record.id);
  await event(page,record.id).and(page.locator('[data-status="confirmado"]')).waitFor();
  if (screenshots) await capture(page, '12-confirmada', [page.getByLabel('Buscar na agenda')]);
  await page.reload();
  await chooseDay(page,request.day);
  const dataAfter = await agendaRead(page,request.day);
  assert.equal(dataAfter.events.filter(({ protocol }) => protocol === request.protocol).length,1);
  const after = dataAfter.events.find(({ id }) => id===record.id);
  assert.equal(after.status,'confirmado');
  assert.equal(after.protocol,request.protocol);
  assert.equal(after.serviceId,record.serviceId);
  assert.equal(after.title,record.title);
  await audit(inspector,record.id,screenshots ? '19-auditoria' : undefined);
}

async function fillAdmin(page, day, time, name) {
  await button(page, 'Nova consulta').click();
  const form = dialog(page);
  await form.getByLabel('Nome do contato fictício').fill(name);
  await form.getByLabel('Telefone fictício com DDD').fill('10000000000');
  await form.getByLabel('Profissional').selectOption(profA);
  await form.getByLabel(/^Serviço/).selectOption(services.whitening);
  await form.getByLabel('Data',{exact:true}).fill(day);
  await form.getByLabel('Horário inicial').fill(time);
}

async function updateStatus(page, action, confirmLabel) {
  await button(dialog(page),action).click();
  return submit(page,confirmLabel);
}
const shown = (slots, time) => slots.some(({ inicio }) => inicio === time);
const publicMask = (page) => [page.locator('input[name=phone], input[name=referencia]')];

try {
  const owner = await browser.newContext(options);
  const reception = await browser.newContext(options);
  const publicContext = await browser.newContext(options);
  const publicPage = await publicContext.newPage();
  const writer = await owner.newPage();
  const receiver = await reception.newPage();
  for (const page of [writer,receiver]) watch(page);
  const first = await publicRequest(publicPage,'home','Pessoa Fictícia Primeira '+tag,true);
  const cold = await browser.newPage({ javaScriptEnabled:false });
  await cold.goto(origin+'/admin/login');
  assert.equal(await cold.locator('form.adm-auth-form').getAttribute('method'),'post');
  assert.equal(await button(cold,'Entrar').isDisabled(),true);
  await cold.close();
  console.log('OK credenciais ficam fora da URL mesmo antes da hidratação do login.');

  await authenticate(writer,'administrador');
  await confirmPublic(writer,writer,first,true);
  console.log('OK percurso completo pela Home, AAL2, confirmação e auditoria na interface.');

  const second = await publicRequest(publicPage,'home','Pessoa Fictícia Segunda '+tag,false);
  await authenticate(receiver,'recepcao');
  await confirmPublic(receiver,writer,second,false);
  assert.notEqual(first.protocol,second.protocol);
  await receiver.goto(origin + '/admin/auditoria');
  await heading(receiver,'Acesso negado').waitFor();
  console.log('OK segunda identidade pela Home, confirmação pela Recepção e auditoria restrita.');

  const direct = await publicRequest(publicPage,'contato','Pessoa Fictícia Contato '+tag,false);
  await confirmPublic(writer,writer,direct,false);
  assert.equal(new Set([first.protocol,second.protocol,direct.protocol]).size,3);
  console.log('OK caminho adicional iniciado diretamente pelo Contato.');

  const today = (await agendaRead(writer)).today;
  // Separate the original and moved 45-minute slots by both 15-minute buffers.
  const proposed = ['14:15','15:30','16:00'];
  const day = await futureDay(writer,async (candidate) => {
    const openings = await available(writer,candidate,services.whitening);
    return proposed.every((time) => openings.includes(time));
  });
  await openAgenda(writer,day);
  const sibling = await owner.newPage();
  watch(sibling);
  await openAgenda(sibling,day);
  await openAgenda(receiver,day);
  const before = await publicSlots(publicPage,day);
  assert.ok(proposed.every((time)=>shown(before,time)));
  const good = 'Pessoa Fictícia Administração '+tag;

  await fillAdmin(writer,day,proposed[0],good);
  const firstSeen = performance.now();
  const created = await submit(writer,'Criar consulta');
  const viewIn = async (page) => {
    assert.equal(await page.evaluate(() => document.visibilityState), 'visible');
    await event(page,created.id).waitFor({ timeout:15000 });
    return Math.round(performance.now()-firstSeen);
  };
  const [firstView, otherView] = await Promise.all([viewIn(sibling), viewIn(receiver)]);
  assert.ok(firstView <= 15000 && otherView <= 15000);
  console.log('OK sem recarga. Outra aba em '+firstView+' ms, contexto Recepção em '+otherView+' ms.');
  await capture(sibling,'18-sincronia-abas');

  const readPattern = '**'+adminAgenda+'?*';
  const stall = Promise.withResolvers();
  const release = Promise.withResolvers();
  let firstRead = true;
  const delayRead = async (interception) => {
    if (!firstRead) return interception.continue();
    firstRead = false;
    stall.resolve();
    await release.promise;
    await interception.abort().catch(() => {});
  };
  await sibling.route(readPattern,delayRead);
  try {
    await sibling.bringToFront();
    await Promise.race([stall.promise,wait(9500).then(()=>assert.fail('Nenhuma leitura para testar a volta do foco.'))]);
    await writer.bringToFront();
    await wait(650);
    const focused = sibling.waitForResponse((response) => response.url().includes(adminAgenda+'?') && response.status()===200, {timeout:3500});
    await sibling.bringToFront();
    await sibling.evaluate(() => window.dispatchEvent(new Event('focus')));
    await focused;
    console.log('OK evento de retorno de foco emulado substitui leitura pendente, sem aguardar o próximo ciclo.');
  } finally {
    release.resolve();
    await sibling.unroute(readPattern,delayRead);
  }
  await event(writer,created.id).waitFor();
  await capture(writer,'13-consulta-administrativa');
  assert.ok(!shown(await publicSlots(publicPage,day),proposed[0]));
  await publicTimePage(publicPage,day,today);
  assert.equal(await button(publicPage,proposed[0]).count(),0);
  await capture(publicPage,'14-disponibilidade-apos-criacao');

  await event(writer,created.id).locator('.adm-event-open').click();
  await button(dialog(writer),'Remarcar').click();
  await dialog(writer).getByLabel('Horário inicial').fill(proposed[1]);
  await submit(writer,'Confirmar remarcação');
  assert.ok(shown(await publicSlots(publicPage,day),proposed[0]));
  assert.ok(!shown(await publicSlots(publicPage,day),proposed[1]));
  await writer.bringToFront();
  await event(writer,created.id).locator('.adm-event-open').click();
  await updateStatus(writer,'Cancelar consulta','Confirmar cancelamento');
  const slotsNow = await publicSlots(publicPage,day);
  for (const time of proposed) assert.equal(shown(slotsNow,time),shown(before,time));

  await button(writer,'Bloquear horário').click();
  const block = dialog(writer);
  await block.getByLabel('Profissional').selectOption(profA);
  await block.getByLabel('Data',{exact:true}).fill(day);
  await block.getByLabel('Horário inicial').fill('14:00');
  await block.getByLabel('Horário final').fill('15:15');
  const blocked = await submit(writer,'Confirmar bloqueio');
  await event(writer,blocked.id).waitFor();
  await capture(writer,'15-bloqueio');
  await publicTimePage(publicPage,day,today);
  assert.equal(await button(publicPage,proposed[0]).count(),0);
  await capture(publicPage,'16-disponibilidade-apos-bloqueio');
  await event(writer,blocked.id).locator('.adm-event-open').click();
  await updateStatus(writer,'Liberar bloqueio','Liberar bloqueio');
  await event(writer,blocked.id).waitFor({state:'hidden'});
  const released = await publicSlots(publicPage,day);
  for (const time of proposed) assert.equal(shown(released,time),shown(before,time));
  await capture(writer,'17-liberacao');
  console.log('OK criação, remarcação, cancelamento, bloqueio e liberação refletidos no site.');

  const lostName = 'Pessoa Fictícia Recuperação '+tag;
  await fillAdmin(writer,day,proposed[0],lostName);
  let committed;
  let writes = 0;
  const lostResponse = async (interception) => {
    if (interception.request().method()!=='POST' || interception.request().postDataJSON()?.kind!=='command') return interception.continue();
    writes++;
    const backend = await interception.fetch();
    assert.equal(backend.status(),200);
    committed = await backend.json();
    await interception.fulfill({ status:503,json:{ mensagem:'Falha simulada após a gravação.' } });
  };
  await writer.route('**'+adminAgenda,lostResponse);
  await submit(writer,'Criar consulta',503);
  await dialog(writer).getByRole('alert').waitFor();
  await writer.unroute('**'+adminAgenda,lostResponse);
  await button(dialog(writer),'Voltar').click();
  await button(writer,'Verificar operação anterior').waitFor();
  await fillAdmin(writer,day,proposed[1],'Pessoa Fictícia Tentativa Distinta '+tag);
  await button(dialog(writer),'Criar consulta').click();
  await dialog(writer).getByText('Verifique a operação anterior antes de iniciar outra.').waitFor();
  const pending = await writer.evaluate(() => Object.entries(sessionStorage).filter(([key])=>key.startsWith('icon_agenda_attempt:')).map(([,value])=>JSON.parse(value)));
  assert.equal(pending.length,1);
  assert.deepEqual(Object.keys(pending[0]).sort(),['key','operation','startedAt']);
  await writer.reload();
  await chooseDay(writer,day);
  await button(writer,'Verificar operação anterior').click();
  await writer.getByText(/Operação recuperada/).waitFor();
  await event(writer,committed.id).waitFor();
  assert.equal(writes,1);
  const recovered = await agendaRead(writer,day);
  assert.equal(recovered.events.filter(({title})=>title===lostName).length,1);
  assert.ok(!recovered.events.some(({title})=>title.includes('Tentativa Distinta '+tag)));
  await capture(writer,'22-recuperacao',publicMask(writer));
  console.log('OK resposta perdida após gravação, painel fechado e reaberto, recarga e recuperação sem segunda escrita.');

  await writer.goto(origin+'/admin/documentos-clinicos');
  await heading(writer,'Acesso negado').waitFor();
  await capture(writer,'23-documentos-negado');
  const mobile = await browser.newContext({viewport:{width:390,height:920},reducedMotion:'reduce',isMobile:true,hasTouch:true});
  await mobile.addCookies(await owner.cookies());
  const handheld = await mobile.newPage();
  await openAgenda(handheld,day);
  assert.equal(await handheld.evaluate(()=>document.documentElement.scrollWidth),390);
  await capture(handheld,'24-agenda-mobile');
  await mobile.close();

  assert.equal((await publicPage.goto(production+'/admin/login')).status(),404);
  await publicPage.goto(production+route);
  await publicPage.getByText('O envio online está indisponível.',{exact:true}).waitFor();
  assert.equal((await publicPage.request.post(production+publicApi+'/solicitacoes',{data:{}})).status(),503);
  await capture(publicPage,'25-producao-bloqueada');
  assert.equal((await agendaPost(writer,{kind:'recover',key:randomUUID(),operation:'create',startedAt:new Date().toISOString()},
    {Origin:'http://localhost:9999'})).status(),403);
  assert.deepEqual(observed,[]);
  console.log('OK escopo, origem, Documentos Clínicos, celular emulado e produção bloqueada.');
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth,account);
}
