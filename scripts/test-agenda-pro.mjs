import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { origin, production, auth, browser, accounts, observed, watch, snapshot, fixture, redact, showMfa, enroll, verify, axe } from './admin-browser-fixtures.mjs';
import { profA, profB, removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, agendaPost, available, chooseDay, createPayload, dragHandle, exactButton, futureDay, gesture, positions, runCommand, safeAdminMask, services, timeline } from './agenda-browser-actions.mjs';

const screenshots = process.env.AGENDA_CAPTURE === '1';
const tag = randomUUID().slice(0, 5);
const name90 = 'Pessoa Fictícia Longa ' + tag;
const name45 = 'Pessoa Fictícia Clareamento ' + tag;
const nameDrag = 'Pessoa Fictícia Arraste ' + tag;
const dialog = (page) => page.getByRole('dialog');
const button = exactButton;
const eventButton = (page, name) => timeline(page).getByRole('button', { name: new RegExp('^' + name + ',') }).first();
const handle = dragHandle;
const heading = (page, name) => page.getByRole('heading', { name, exact: true });

async function capture(page, file, extra = []) {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await snapshot(page, file, [...safeAdminMask(page), ...extra]);
}

async function authenticate(page, profile) {
  const account = await fixture(profile);
  await showMfa(page, account);
  await verify(page, (await enroll(page)).secret);
}

async function submit(page, label, status) {
  const invalid = await dialog(page).locator('form :invalid').evaluateAll((items) =>
    items.map((field) => field.labels?.[0]?.querySelector('span')?.textContent ?? field.tagName));
  assert.deepEqual(invalid, [], label + ' tem campos inválidos');
  const sent = page.waitForResponse((response) => response.url().endsWith(adminAgenda) &&
    response.request().method() === 'POST' && response.request().postDataJSON()?.kind === 'command', { timeout: 12000 });
  await button(dialog(page), label).click();
  assert.equal((await sent).status(), status, label);
  if (status === 200) await dialog(page).waitFor({ state: 'hidden' });
}

async function createInPanel(page, date, time, service, name, success, file) {
  await page.getByRole('button', { name: /Nova consulta$/, exact: false }).first().click();
  const panel = dialog(page);
  await panel.getByLabel('Nome do contato fictício').fill(name);
  await panel.getByLabel('Telefone fictício com DDD').fill('10000000000');
  await panel.getByLabel('Profissional').selectOption(profA);
  await panel.getByLabel(/^Serviço/).selectOption(service);
  await panel.getByLabel('Data', { exact: true }).fill(date);
  await panel.getByLabel('Horário inicial').fill(time);
  if (file) await capture(page, file, [panel.locator('input[name="phone"]')]);
  await submit(page, 'Criar consulta', success ? 200 : 409);
}

async function afterDialog(page, name) {
  await eventButton(page, name).waitFor();
  return eventButton(page, name);
}

async function operate(page, name, action, confirmation, file) {
  await (await afterDialog(page, name)).click();
  await button(dialog(page), action).click();
  await submit(page, confirmation, 200);
  await capture(page, file);
}


const btr = (date, time) => new Date(date + 'T' + time + ':00-03:00').toISOString().slice(0, 19);
const bookingPath = '/agendamento?tratamento=clareamento-dental';
const bookButton = (page) => button(page, 'Continuar');
const publicSlots = async (page, date) => {
  const response = await page.request.get(origin + '/api/agendamento/disponibilidade?data=' + date, {
    headers: { 'X-Booking-Service': 'clareamento-dental' },
  });
  assert.equal(response.status(), 200);
  return response.json();
};

async function openPublicDate(page, day, today) {
  await bookButton(page).click();
  await heading(page, 'Escolha a data').waitFor();
  const calendar = page.getByRole('table', { name: /^Calendário:/ });
  await calendar.waitFor();
  const hops=(Number(day.slice(0,4))-Number(today.slice(0,4)))*12+Number(day.slice(5,7))-Number(today.slice(5,7));
  for(let month=0;month<hops;month++) await button(page,'Próximo mês').click();
  const candidate = calendar.locator('button[data-date="' + day + '"]');
  await candidate.click();
  await bookButton(page).click();
  await heading(page, 'Escolha o horário').waitFor();
}

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1080 }, timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' });
  const page = await desktop.newPage();
  watch(page);
  await authenticate(page, 'administrador');
  await page.goto(origin + '/admin/agenda');
  await timeline(page).waitFor();
  const day = await futureDay(page, async (date) => {
    const a = await available(page, date, services.long);
    const aWhite = await available(page, date, services.whitening);
    const b = await available(page, date, services.shared, profB);
    return ['14:00','15:30'].every((time) => a.includes(time)) && aWhite.includes('10:00') &&
      a.includes('09:00') && b.includes('09:00');
  });
  await chooseDay(page, day);
  const publicBeforeCreation = await publicSlots(page, day);
  await createInPanel(page, day, '14:00', services.long, name90, true, '08-nova-consulta');
  const publicAfterCreation = await publicSlots(page, day);
  assert.ok(publicBeforeCreation.some(({ inicio }) => inicio === '14:15'));
  assert.ok(publicAfterCreation.every(({ inicio }) => inicio !== '14:15'));
  const evt90 = await afterDialog(page, name90);
  const row = await timeline(page).locator('.adm-cal-cell').first().boundingBox();
  const longBox = await evt90.locator('..').boundingBox();
  assert.ok(row && longBox && Math.abs(longBox.height / row.height - 3) < .12);
  await evt90.scrollIntoViewIfNeeded();
  await capture(page, '09-consulta-90-min');
  await createInPanel(page, day, '10:00', services.whitening, name45, true);
  const evt45 = await afterDialog(page, name45);
  const shortBox = await evt45.locator('..').boundingBox();
  assert.ok(shortBox && Math.abs(shortBox.height / row.height - 1.5) < .12);
  await capture(page, '10-consulta-45-min');
  await createInPanel(page, day, '14:30', services.short, 'Pessoa Fictícia Conflito ' + tag, false);
  await dialog(page).getByRole('alert').waitFor();
  await capture(page, '11-recusa-sobreposicao', [dialog(page).locator('input[name="phone"]')]);
  await page.keyboard.press('Escape');
  await evt90.click();
  await capture(page, '12-painel-atendimento');
  await button(dialog(page), 'Remarcar').click();
  await dialog(page).getByLabel('Horário inicial').fill('15:30');
  await capture(page, '13-remarcacao-painel');
  await submit(page, 'Confirmar remarcação', 200);
  const longRecord = (await agendaRead(page, day)).events.find(({ title }) => title === name90);
  assert.ok(longRecord.startsAt.startsWith(btr(day, '15:30')));
  assert.ok((await publicSlots(page, day)).some(({ inicio }) => inicio === '14:15'));
  console.log('OK criação na interface, proporções 90:45, sobreposição recusada e remarcação pelo painel.');

  const initial = await runCommand(page, createPayload(day, '09:00', services.shared, nameDrag));
  await page.getByRole('button', { name: 'Hoje', exact: true }).click();
  await chooseDay(page, day);
  await afterDialog(page, nameDrag);
  await capture(page, '03-diaria');
  await capture(page, '05-multiprofissional');
  await button(page, 'Semana').click();
  await page.getByLabel('Profissional', { exact: true }).selectOption(profA);
  await eventButton(page, nameDrag).waitFor();
  await capture(page, '01-semanal-claro');
  await button(page, 'Ativar tema escuro').click();
  await capture(page, '02-semanal-escuro');
  await button(page, 'Ativar tema claro').click();
  await page.getByLabel('Intervalo da grade').selectOption('15');
  await capture(page, '06-grade-15-min');
  await page.getByLabel('Intervalo da grade').selectOption('60');
  await capture(page, '07-grade-60-min');
  await button(page, 'Mês').click();
  await page.getByRole('region', { name: 'Calendário mensal da agenda' }).waitFor();
  await capture(page, '04-mensal');
  await chooseDay(page, day);
  await page.getByLabel('Profissional', { exact: true }).selectOption('');
  await eventButton(page, nameDrag).waitFor();
  await page.getByLabel('Intervalo da grade').selectOption('30');

  for (let index = 0; index < 10; index++) {
    const professional = index % 2 === 0 ? profB : profA;
    const [from, target] = await positions(page, nameDrag, day, professional, '09:00');
    await gesture(page, from, target, index === 0 ? () => capture(page, '14-previa-arraste') : undefined);
    if (index === 0) {
      await capture(page, '15-confirmacao-remarcacao');
      const before = (await agendaRead(page, day)).events.find(({ id }) => id === initial.id);
      await button(dialog(page), 'Cancelar remarcação').click();
      assert.deepEqual((await agendaRead(page, day)).events.find(({ id }) => id === initial.id), before);
      await capture(page, '18-arraste-cancelado-origem-preservada');
      await gesture(page, ...await positions(page, nameDrag, day, professional, '09:00'));
      await dialog(page).getByText('Horário disponível para confirmação.').waitFor();
    }
    await submit(page, 'Confirmar remarcação', 200);
    const event = (await agendaRead(page, day)).events.find(({ id }) => id === initial.id);
    assert.equal(event.professionalId, professional);
    await timeline(page).locator('[data-professional="' + professional + '"] [data-id="' + initial.id + '"]').waitFor();
    console.log('OK gesto de arraste persistido ' + (index + 1) + '/10 com referência estável.');
  }
  await page.reload();
  await chooseDay(page, day);
  await afterDialog(page, nameDrag);
  await capture(page, '16-remarcacao-persistida');

  const [from, target] = await positions(page, nameDrag, day, profB, '09:00');
  await gesture(page, from, target);
  await dialog(page).getByText('Horário disponível para confirmação.').waitFor();
  const other = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await authenticate(other, 'recepcao');
  await other.goto(origin + '/admin/agenda');
  await timeline(other).waitFor();
  const independent = await runCommand(other, createPayload(day, '09:00', services.shared, 'Pessoa Fictícia Corrida ' + tag, profB));
  await submit(page, 'Confirmar remarcação', 409);
  await dialog(page).getByRole('alert').waitFor();
  assert.equal((await agendaRead(page, day)).events.find(({ id }) => id === initial.id).professionalId, profA);
  await capture(page, '17-conflito-remarcacao');
  await page.keyboard.press('Escape');
  await timeline(page).locator('[data-id="' + independent.id + '"]').waitFor({ timeout: 12000 });
  const [occupiedFrom, occupiedTarget] = await positions(page, nameDrag, day, profB, '09:00');
  await gesture(page, occupiedFrom, occupiedTarget, async () => {
    assert.equal(await timeline(page).locator('.adm-drag-target').getAttribute('data-clear'), 'false');
  });
  await submit(page, 'Confirmar remarcação', 409);
  await dialog(page).getByRole('alert').waitFor();
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({ state: 'hidden' });
  assert.equal((await agendaRead(page, day)).events.find(({ id }) => id === initial.id).professionalId, profA);
  console.log('OK prévia de destino ocupado e recusa da remarcação por arraste.');
  console.log('OK recarga, atualização entre sessões, cancelamento do arraste, disputa posterior ao painel e preservação da origem.');

  const blackOut = '14:00';
  const beforeBlock = await publicSlots(other, day);
  await button(page, 'Bloquear horário').click();
  await dialog(page).getByLabel('Profissional').selectOption(profA);
  await dialog(page).getByLabel('Data', { exact: true }).fill(day);
  await dialog(page).getByLabel('Horário inicial').fill(blackOut);
  await dialog(page).getByLabel('Horário final').fill('15:00');
  await capture(page, '19-criacao-bloqueio');
  await submit(page, 'Confirmar bloqueio', 200);
  const block = timeline(page).getByRole('button', { name: /^Bloqueio/ }).first();
  await block.waitFor();
  await capture(page, '20-bloqueio-na-agenda');
  const afterBlock = await publicSlots(other, day);
  assert.ok(afterBlock.length < beforeBlock.length);
  await block.click();
  await button(dialog(page), 'Liberar bloqueio').click();
  await submit(page, 'Liberar bloqueio', 200);
  assert.deepEqual(await publicSlots(other, day), beforeBlock);
  await capture(page, '21-liberacao-bloqueio');
  await operate(page, name90, 'Cancelar consulta', 'Confirmar cancelamento', '22-cancelamento');
  assert.equal((await agendaRead(page, day)).events.find(({ id }) => id === longRecord.id).status, 'cancelado');
  assert.ok((await publicSlots(page, day)).some(({ inicio }) => inicio === '16:00'));
  console.log('OK bloqueio e liberação alteram disponibilidade pública. Cancelamento mantém histórico.');

  const publicPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  assert.equal((await publicPage.goto(origin + bookingPath)).status(), 200);
  await capture(publicPage, '38-agendamento-publico', [publicPage.locator('.footer-legal')]);
  const siteToday = (await agendaRead(page)).today;
  await openPublicDate(publicPage, day, siteToday);
  const publicSlot = (await publicSlots(publicPage, day)).find(({ inicio }) => inicio === '14:15') ?? (await publicSlots(publicPage, day)).at(-1);
  assert.ok(publicSlot);
  await button(publicPage, publicSlot.inicio).click();
  await bookButton(publicPage).click();
  await button(publicPage, 'Preencher dados fictícios').click();
  await publicPage.getByRole('checkbox').check();
  await bookButton(publicPage).click();
  await bookButton(publicPage).click();
  const receipt = publicPage.waitForResponse((response) => response.url().endsWith('/api/agendamento/solicitacoes') && response.status() === 200);
  await button(publicPage, 'Enviar solicitação').click();
  const { protocolo } = await (await receipt).json();
  await publicPage.locator('.agenda-receipt').waitFor();
  await capture(publicPage, '23-solicitacao-publica', [publicPage.locator('.agenda-protocol dd:first-child, .agenda-protocol div:first-child dd, .footer-legal')]);
  const request = (await agendaRead(page, day)).events.find(({ protocol }) => protocol === protocolo);
  assert.equal(request.status, 'solicitado');
  await other.reload();
  await chooseDay(other, day);
  const live = timeline(other).locator('[data-id="' + request.id + '"] .adm-event-open');
  await live.click();
  await capture(other, '24-solicitacao-na-agenda');
  await button(dialog(other), 'Confirmar solicitação').click();
  await submit(other, 'Confirmar solicitação', 200);
  assert.equal((await agendaRead(page, day)).events.find(({ id }) => id === request.id).status, 'confirmado');
  await capture(other, '25-confirmacao-administrativa');
  assert.ok((await publicSlots(publicPage, day)).every(({ id }) => id !== publicSlot.id));
  await publicPage.goto(origin + bookingPath);
  await openPublicDate(publicPage, day, siteToday);
  await capture(publicPage, '26-disponibilidade-atualizada', [publicPage.locator('.footer-legal')]);
  console.log('OK fluxo público, vínculo pelo protocolo, confirmação administrativa e vaga retirada da oferta.');

  await page.goto(origin + '/admin/auditoria');
  await page.getByRole('heading', { name: /auditoria/i }).first().waitFor();
  await page.locator('tbody tr').first().waitFor();
  await capture(page, '27-auditoria', [page.locator('tbody tr td:nth-child(3), tbody tr td:last-child')]);
  await page.goto(origin + '/admin/documentos-clinicos');
  await heading(page, 'Acesso negado').waitFor();
  await capture(page, '36-documentos-negado');
  for (const [profile, file] of [['recepcao','28-recepcao'], ['dentista','29-dentista'], ['financeiro','30-financeiro-negado']]) {
    const scoped = await browser.newPage({ viewport: { width: 1440, height: 980 } });
    watch(scoped);
    await authenticate(scoped, profile);
    await scoped.goto(origin + '/admin/agenda');
    const hasAccess = profile !== 'financeiro';
    await heading(scoped, hasAccess ? 'Agenda Pro' : 'Acesso negado').waitFor();
    if (hasAccess) await timeline(scoped).waitFor();
    if (profile !== 'recepcao') assert.equal((await agendaPost(scoped, {kind:'command', key:randomUUID(),
      command:createPayload(day,'09:00',services.short,nameDrag)})).status(),403);
    if (profile === 'dentista') {
      assert.ok((await agendaRead(scoped, day)).events.every((item) => item.professionalId === profA || item.kind === 'block'));
      assert.equal(await scoped.getByRole('button', { name: /^Arrastar ou remarcar/ }).count(), 0);
      assert.equal((await scoped.request.get(origin + adminAgenda + '?profissional=' + profB)).status(), 403);
    }
    await capture(scoped, file);
    await scoped.close();
  }

  for (const width of [360,390,430,768,1280,1440,1920]) {
    const context = await browser.newContext({ viewport: { width, height: 940 }, reducedMotion: 'reduce', hasTouch: width <= 430 });
    await context.addCookies(await desktop.cookies());
    const mobile = await context.newPage();
    watch(mobile);
    await mobile.goto(origin + '/admin/agenda');
    await timeline(mobile).waitFor();
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), width);
    if (width <= 430) {
      await chooseDay(mobile, day);
      await capture(mobile, {360:'31-mobile-360',390:'32-mobile-390',430:'33-mobile-430'}[width]);
    }
    if (width === 390) {
      const nova = mobile.getByRole('button', { name: /^Nova consulta$/ }).first();
      await nova.focus();
      await mobile.keyboard.press('Enter');
      await heading(mobile, 'Nova consulta').waitFor();
      await capture(mobile, '34-formulario-mobile');
      await mobile.keyboard.press('Escape');
      await afterDialog(mobile, nameDrag);
      await eventButton(mobile, nameDrag).click();
      await capture(mobile, '35-painel-mobile');
      await mobile.keyboard.press('Escape');
      await handle(mobile, nameDrag).focus();
      await mobile.keyboard.press('Enter');
      await heading(mobile, 'Remarcar consulta').waitFor();
      await mobile.keyboard.press('Escape');
      await axe(mobile, '.adm-root', 'Agenda Pro a 390 px');
    }
    if (width === 1440) await axe(mobile, '.adm-root', 'Agenda Pro a 1440 px');
    await context.close();
    console.log('OK largura ' + width + ', sem exceder a viewport.');
  }

  await publicPage.goto(origin + '/');
  await capture(publicPage, '37-home', [publicPage.locator('.footer-legal'), publicPage.getByText(/Dra\. Larissa/i)]);
  assert.equal((await publicPage.goto(production + '/admin/agenda')).status(), 404);
  await capture(publicPage, '39-admin-producao-indisponivel');
  assert.equal((await publicPage.goto(production + bookingPath)).status(), 200);
  assert.equal((await publicPage.request.post(production + '/api/agendamento/solicitacoes', { data: {} })).status(), 503);
  await capture(publicPage, '40-agendamento-producao-indisponivel', [publicPage.locator('.footer-legal')]);
  assert.deepEqual(observed, []);
  console.log('OK autorização, acessibilidade, site público preservado e bloqueios de produção.');
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
