import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { origin, auth, browser, accounts, fixture, redact, showMfa, enroll, verify, snapshot } from './admin-browser-fixtures.mjs';
import { profA, profB, removeAccount } from './admin-local-fixtures.mjs';
import { adminAgenda, agendaRead, available, chooseDay, createPayload, dayAfter,
  dragHandle, exactButton as button, futureDay, gesture, positions, runCommand, safeAdminMask, services, timeline } from './agenda-browser-actions.mjs';

const name = 'Pessoa Fictícia Gestos ' + randomUUID().slice(0, 6);
const dialog = (page) => page.getByRole('dialog');
const next = (page) => button(dialog(page), 'Confirmar remarcação');
const mutable = (page, id) => timeline(page).locator('[data-id="' + id + '"]');
const localTime = (day, time) => new Date(day + 'T' + time + ':00-03:00').toISOString().slice(0, 19);

async function confirm(page, status = 200) {
  const invalid = await dialog(page).locator('form :invalid').evaluateAll((nodes) =>
    nodes.map((node) => node.labels?.[0]?.querySelector('span')?.textContent ?? node.tagName));
  assert.deepEqual(invalid, [], 'Campos inválidos na proposta de arraste');
  const response = page.waitForResponse((result) => result.url().endsWith(adminAgenda) &&
    result.request().method() === 'POST' && result.request().postDataJSON()?.kind === 'command', { timeout: 12000 });
  await next(page).click();
  try { assert.equal((await response).status(), status); }
  catch (error) {
    console.log('Diagnóstico do painel: '+ await dialog(page).getByRole('alert').allTextContents());
    console.log('Horário na proposta: '+ await dialog(page).getByLabel('Horário inicial').inputValue().catch(()=>'indisponível'));
    throw error;
  }
  if (status === 200) await dialog(page).waitFor({ state: 'hidden' });
}

async function point(page, title, date, professional, time) {
  await gesture(page, ...await positions(page, title, date, professional, time));
}

async function freeze(page, record, date, professional, time, error) {
  await point(page, name, date, professional, time);
  await confirm(page, 409);
  await dialog(page).getByText(error).waitFor();
  assert.deepEqual((await agendaRead(page, date)).events.find(({ id }) => id === record.id), record);
  await page.keyboard.press('Escape');
  await dialog(page).waitFor({ state: 'hidden' });
}

async function captureGesture(page, source, destination, fileDirectory) {
  if (!fileDirectory) return gesture(page, source, destination);
  await mkdir(fileDirectory, { recursive: true });
  let frame = 0;
  const snapshot = () => page.screenshot({ path: fileDirectory + '/frame-' + String(frame++).padStart(3, '0') + '.png',
    animations: 'disabled', mask: [page.locator('[data-account-email], .adm-internal-id')], maskColor: '#e8ddcc' });
  await page.mouse.move(source.x, source.y);
  await snapshot();
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(source.x + (destination.x - source.x) * step / 8, source.y + (destination.y - source.y) * step / 8);
    await snapshot();
  }
  await timeline(page).locator('.adm-drag-target').waitFor();
  for (let repeat = 0; repeat < 4; repeat++) await snapshot();
  await page.mouse.up();
  await dialog(page).waitFor();
  for (let repeat = 0; repeat < 9; repeat++) await snapshot();
}

try {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1120 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  const page = await context.newPage();
  const account = await fixture('administrador');
  await showMfa(page, account);
  await verify(page, (await enroll(page)).secret);
  await page.goto(origin + '/admin/agenda');
  await timeline(page).waitFor();
  const first = await futureDay(page, async (day) => {
    if (![1,2,3,4].includes(new Date(day + 'T00:00Z').getUTCDay())) return false;
    const second = dayAfter(day, 1);
    const bLong = await available(page, day, services.long, profB);
    return (await available(page, day, services.long)).includes('09:00') &&
      (await available(page, second, services.long, profB)).includes('09:30') &&
      (await available(page, day, services.long)).includes('14:00') &&
      ['14:00','15:30'].every((time) => bLong.includes(time));
  });
  const second = dayAfter(first, 1);
  const record = await runCommand(page, createPayload(first, '09:00', services.long, name));
  await chooseDay(page, first);
  await button(page, 'Semana').click();
  await mutable(page, record.id).waitFor();
  for (let index = 0; index < 10; index++) {
    const [day, professional, time] = index % 2 === 0 ? [second, profB, '09:30'] : [first, profA, '09:00'];
    if (index === 1) {
      await button(page, 'Ativar tema escuro').click();
      await page.getByLabel('Buscar na agenda').fill(name);
      await button(page, 'Buscar').click();
      await page.getByLabel('Intervalo da grade').selectOption('15');
    }
    if (index === 2) {
      await button(page, 'Ativar tema claro').click();
      await button(page, 'Limpar').click();
      await page.getByLabel('Intervalo da grade').selectOption('30');
    }
    const preview = index === 0 && process.env.AGENDA_CAPTURE_UPDATE === '1'
      ? () => snapshot(page,'20-arraste',safeAdminMask(page)) : undefined;
    await gesture(page, ...await positions(page, name, day, professional, time), preview);
    await confirm(page);
    const current = (await agendaRead(page, day)).events.find(({ id }) => id === record.id);
    assert.ok(current.startsAt.startsWith(localTime(day, time)));
    assert.equal(current.professionalId, professional);
    assert.equal((Date.parse(current.endsAt) - Date.parse(current.startsAt)) / 60000, 90);
    if (index < 9) await chooseDay(page, day).then(() => button(page, 'Semana').click());
    await mutable(page, record.id).waitFor();
    console.log('OK arraste de 90 minutos entre dias, horários e profissionais, ' + (index + 1) + '/10.');
  }
  if (process.env.AGENDA_CAPTURE_UPDATE === '1') await snapshot(page,'21-apos-dez-remarcacoes',safeAdminMask(page));
  await chooseDay(page, first);
  await page.getByLabel('Intervalo da grade').selectOption('60');
  await point(page, name, first, profB, '14:00');
  assert.equal(await dialog(page).getByLabel('Horário inicial').inputValue(),'14:00');
  assert.equal(await dialog(page).getByLabel('Profissional').inputValue(),profB);
  await dialog(page).getByText('Horário disponível para confirmação.').waitFor();
  await confirm(page);
  await timeline(page).locator('[data-professional="' + profB + '"] [data-id="' + record.id + '"]').waitFor();
  await page.getByLabel('Intervalo da grade').selectOption('30');
  const row = (await agendaRead(page, first)).events.find(({ id }) => id === record.id);
  await freeze(page, row, first, profA, '12:00', /fora da jornada|pausa/);
  await freeze(page, row, first, profA, '08:00', /fora da jornada|pausa/);
  await runCommand(page, { op: 'block', professionalId: profA, date: first, time: '14:00', end: '15:30', reason: 'folga' });
  await freeze(page, row, first, profA, '14:00', /horário está bloqueado/);
  console.log('OK grade de 60 minutos, deslocamento vertical, pausa, fora da jornada e bloqueio em destinos reais.');

  const beforeLost = (await agendaRead(page, first)).events.find(({ id }) => id === record.id);
  const lateTime = '15:30';
  await point(page, name, first, profB, lateTime);
  await page.route('**/api/admin/agenda', async (route) => {
    if (route.request().method() !== 'POST' || route.request().postDataJSON()?.kind !== 'command') return route.continue();
    await route.abort();
  });
  await next(page).click();
  await dialog(page).getByRole('alert').waitFor();
  assert.deepEqual((await agendaRead(page, first)).events.find(({ id }) => id === record.id), beforeLost);
  await page.unroute('**/api/admin/agenda');
  let firstKey;
  await page.route('**/api/admin/agenda', async (route) => {
    if (route.request().method() !== 'POST' || route.request().postDataJSON()?.kind !== 'command') return route.continue();
    firstKey = route.request().postDataJSON().key;
    const committed = await route.fetch();
    assert.equal(committed.status(), 200);
    await route.abort();
  });
  await next(page).click();
  await dialog(page).getByRole('alert').waitFor();
  const committed = (await agendaRead(page, first)).events.find(({ id }) => id === record.id);
  assert.ok(committed.startsAt.startsWith(localTime(first, lateTime)));
  assert.notEqual(committed.version, beforeLost.version);
  await page.unroute('**/api/admin/agenda');
  const retry = page.waitForRequest((request) => request.url().endsWith(adminAgenda) &&
    request.method() === 'POST' && request.postDataJSON()?.kind === 'command');
  await confirm(page);
  assert.equal((await retry).postDataJSON().key, firstKey);
  assert.deepEqual((await agendaRead(page, first)).events.find(({ id }) => id === record.id), committed);
  console.log('OK perda de rede sem gravação, perda da resposta após a gravação e tentativa idempotente.');

  await point(page, name, first, profB, '14:00');
  await page.keyboard.press('Escape');
  assert.deepEqual((await agendaRead(page, first)).events.find(({ id }) => id === record.id), committed);
  await dragHandle(page, name).focus();
  await page.keyboard.press('Enter');
  await dialog(page).waitFor();
  await page.keyboard.press('Escape');
  console.log('OK Escape e abertura pelo teclado preservam o original.');

  const touch = await browser.newContext({ viewport: { width: 430, height: 1000 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await touch.addCookies(await context.cookies());
  const mobile = await touch.newPage();
  await mobile.goto(origin + '/admin/agenda');
  await chooseDay(mobile, first);
  await mobile.getByLabel('Profissional', { exact: true }).selectOption(profB);
  await dragHandle(mobile, name).waitFor();
  const [start, end] = await positions(mobile, name, first, profB, '14:30');
  const session = await touch.newCDPSession(mobile);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let step = 1; step <= 8; step++) {
    await session.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints: [{
      x: (end.x - start.x) * step / 8 + start.x, y: (end.y - start.y) * step / 8 + start.y,
    }] });
  }
  await session.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints: [] });
  await dialog(mobile).getByRole('heading', { name: 'Remarcar consulta' }).waitFor();
  await mobile.keyboard.press('Escape');
  assert.deepEqual((await agendaRead(mobile, first)).events.find(({ id }) => id === record.id), committed);
  await touch.close();
  console.log('OK arraste por toque no Chromium emulado, com cancelamento e origem preservada.');

  const sampleTimes = ['09:15','10:00','10:15','14:15','14:45'];
  const thursday = await futureDay(page, async (date) => {
    if (![3,4,5].includes(new Date(date + 'T00:00Z').getUTCDay())) return false;
    const options = await available(page, date, services.whitening);
    return sampleTimes.filter((time) => options.includes(time)).length >= 2;
  });
  const whiteSlots = await available(page, thursday, services.whitening);
  const pair = sampleTimes.filter((time) => whiteSlots.includes(time));
  assert.ok(pair.length >= 2, 'O teste precisa de duas opções para o serviço de 45 minutos');
  const shortName = 'Pessoa Fictícia Quarenta e Cinco ' + randomUUID().slice(0, 6);
  const short = await runCommand(page, createPayload(thursday, pair[0], services.whitening, shortName));
  await page.setViewportSize({ width: 1120, height: 1050 });
  await chooseDay(page, thursday);
  await button(page, 'Semana').click();
  await mutable(page, short.id).waitFor();
  await page.getByLabel('Intervalo da grade').selectOption('15');
  const grid = timeline(page);
  await grid.evaluate((item) => { item.scrollLeft = 190; });
  assert.ok(await grid.evaluate((item) => item.scrollLeft > 0));
  const gesturePoints = await positions(page, shortName, thursday, profA, pair[1]);
  await captureGesture(page, ...gesturePoints, process.env.AGENDA_VIDEO_FRAMES);
  await confirm(page);
  const latest = (await agendaRead(page, thursday)).events.find(({ id }) => id === short.id);
  assert.ok(latest.startsAt.startsWith(localTime(thursday, pair[1])));
  assert.equal((Date.parse(latest.endsAt) - Date.parse(latest.startsAt)) / 60000, 45);
  console.log('OK rolagem horizontal e arraste persistido de consulta de 45 minutos.');

} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
