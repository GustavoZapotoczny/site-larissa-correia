import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { origin } from './admin-browser-fixtures.mjs';
import { profA } from './admin-local-fixtures.mjs';

export const services = { short: '20000000-0000-4000-8000-000000000001', whitening: '20000000-0000-4000-8000-000000000002', long: '20000000-0000-4000-8000-000000000090', shared: '20000000-0000-4000-8000-000000000003' };
export const adminAgenda = '/api/admin/agenda';
export const exactButton = (page, name) => page.getByRole('button', { name, exact: true });
export const timeline = (page) => page.getByRole('region', { name: 'Grade de horários da agenda' });
export const dayAfter = (day, days) => new Date(Date.parse(day + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
export const safeAdminMask = (page) => [page.locator('[data-account-email], .adm-internal-id')];

export async function agendaRead(page, day) {
  const response = await page.request.get(origin + adminAgenda + (day ? '?from=' + day + '&through=' + day : ''), { maxRetries: 1 });
  assert.equal(response.status(), 200, 'Leitura da agenda falhou');
  assert.match(response.headers()['cache-control'], /no-store/);
  const data = await response.json();
  assert.equal(data.source, 'persistido');
  return data;
}

export function agendaPost(page, data, extra = {}) {
  return page.request.post(origin + adminAgenda, { headers: { Origin: origin, ...extra }, data });
}

export async function available(page, date, serviceId, professionalId = profA) {
  const response = await agendaPost(page, { kind: 'availability', date, serviceId, professionalId });
  assert.equal(response.status(), 200, 'Consulta de vagas falhou');
  return response.json();
}

export function createPayload(date, time, serviceId, name, professionalId = profA) {
  return { op: 'create', date, time, serviceId, name, professionalId, phone: '+5510000000000' };
}

export async function runCommand(page, command, expected = 200, key = randomUUID()) {
  const response = await agendaPost(page, { kind: 'command', key, command });
  assert.equal(response.status(), expected, 'Operação da agenda retornou inesperadamente: ' + command.op);
  return response.json();
}

export async function chooseDay(page, day) {
  await exactButton(page, 'Mês').click();
  const month = page.getByRole('region', { name: 'Calendário mensal da agenda' });
  await month.waitFor();
  const pt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(day + 'T12:00Z'));
  const middle = pt.replace(/,? /g, ' ').split(' ').slice(-5).join(' ');
  const target = month.getByRole('button', { name: new RegExp('^' + middle + '(?:,|$)') });
  const period = page.locator('.adm-period');
  const selected = new Date(day + 'T12:00Z');
  const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const offsets = [-3, -2, -1, 0, 1, 2, 3];
  const labels = offsets.map((offset) => monthLabel.format(new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() + offset, 1))));
  for (let navigation = 0; navigation < 3 && !(await target.count()); navigation++) {
    const prior = await period.textContent();
    const monthOffset = offsets[labels.indexOf(prior)];
    assert.ok(monthOffset, 'Não foi possível identificar o mês necessário para exibir ' + day);
    await exactButton(page, monthOffset > 0 ? 'Período anterior' : 'Próximo período').click();
    await page.waitForFunction((value) => document.querySelector('.adm-period')?.textContent !== value, prior);
    await month.waitFor();
  }
  await target.click();
  await timeline(page).waitFor();
}

export async function futureDay(page, needed) {
  const { today } = await agendaRead(page);
  for (let index = 2; index <= 58; index++) {
    const date = dayAfter(today, index);
    if ([0, 6].includes(new Date(date + 'T00:00Z').getUTCDay())) continue;
    if (await needed(date)) return date;
  }
  throw new Error('Sem vaga na janela de testes.');
}

export const dragHandle = (page, name) => page.getByRole('button', { name: 'Arrastar ou remarcar ' + name, exact: true }).first();
function rectCenter(rect) {
  assert.ok(rect);
  return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) };
}

export async function positions(page, name, day, professional, time) {
  const from = dragHandle(page, name);
  await from.scrollIntoViewIfNeeded();
  const hours = await timeline(page).locator('.adm-cal-hours span').allInnerTexts();
  assert.ok(hours.includes(time), 'O intervalo não pode representar ' + time);
  const target = timeline(page).locator('[data-date="' + day + '"][data-professional="' + professional + '"] .adm-cal-cell').nth(hours.indexOf(time));
  await target.scrollIntoViewIfNeeded();
  return [rectCenter(await from.boundingBox()), rectCenter(await target.boundingBox())];
}

export async function gesture(page, from, target, preview) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 9 });
  await timeline(page).locator('.adm-drag-target').waitFor();
  if (preview) await preview();
  await page.mouse.up();
  await page.getByRole('heading', { name: 'Remarcar consulta', exact: true }).waitFor();
}
