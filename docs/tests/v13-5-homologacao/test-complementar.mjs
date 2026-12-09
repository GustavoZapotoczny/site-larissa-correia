import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const root = process.env.ICON_REPO ?? process.cwd();
const script = (name) => import(pathToFileURL(root + '/scripts/' + name + '.mjs').href);
const { accounts, auth, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } = await script('admin-browser-fixtures');
const { profA, removeAccount, sql } = await script('admin-local-fixtures');
const { adminAgenda, agendaRead, exactButton: button, safeAdminMask, services } = await script('agenda-browser-actions');

const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const dialog = (page) => page.getByRole('dialog');
const card = (page, name) => page.locator('.adm-ops-record').filter({ has: heading(page, name) });
const receipt = (label, start) => console.log('OK ' + label + ' · ' + Math.round(performance.now() - start) + ' ms');
const prefs = { viewport: { width: 1500, height: 980 }, locale: 'pt-BR', reducedMotion: 'reduce' };
const safeShot = (page, name) => snapshot(page, name, [...safeAdminMask(page), page.locator('.adm-internal-id,.footer-legal,input[type=tel]')]);
const tag = randomUUID().slice(0, 6).replace(/\d/g, (digit) => String.fromCharCode(107 + Number(digit)));
const person = 'Pessoa Fictícia Homologação ' + tag;

async function submit(page, op, label) {
  const pending = page.waitForResponse((result) => result.url().endsWith(adminAgenda) &&
    result.request().method() === 'POST' && result.request().postDataJSON()?.command?.op === op);
  await button(dialog(page), label).click();
  const response = await pending;
  assert.equal(response.status(), 200);
  const body = await response.json();
  await dialog(page).waitFor({ state: 'hidden' });
  return body;
}

async function change(page, op, label, confirmation) {
  await button(card(page, person), 'Detalhes e ações').click();
  await button(dialog(page), label).click();
  return submit(page, op, confirmation);
}

function fixtureAppointment(today) {
  const id = randomUUID();
  const starts = sql(`select to_char(c, 'HH24:MI') from generate_series(
    '${today}'::date + time '09:00', '${today}'::date + time '16:30', interval '30 minutes') c
    where not exists (select 1 from booking.appointments a where a.professional_id='${profA}'
      and a.status in ('solicitado','confirmado') and a.occupied && tstzrange(c at time zone 'America/Sao_Paulo',
        (c+interval '30 minutes') at time zone 'America/Sao_Paulo','[)'))
      and not exists (select 1 from booking.schedule_blocks b where b.active and b.professional_id='${profA}'
        and b.occupied && tstzrange(c at time zone 'America/Sao_Paulo',
        (c+interval '30 minutes') at time zone 'America/Sao_Paulo','[)'))
    order by c limit 1;`);
  assert.match(starts, /^\d{2}:\d{2}$/);
  sql(`with p as (insert into booking.patients(full_name, phone) values('${person}','+5510000000000') returning id),
    s as (select ('${today}'::date + '${starts}'::time) at time zone 'America/Sao_Paulo' as t)
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
    select '${id}',p.id,'${profA}','${services.short}',t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),
      booking.test_protocol(),'seed-teste','v12-teste-1' from p,s;
    update booking.appointments set status='confirmado' where id='${id}';`);
  return id;
}

function dbJourney(id) {
  const row = sql(`select row_to_json(j) from (select arrived_at, started_at, finished_at, left_at,
    to_char(arrived_at at time zone 'America/Sao_Paulo','HH24:MI') as local_time
    from booking.reception_journeys where appointment_id='${id}') j;`);
  return row ? JSON.parse(row) : null;
}

async function checkMetric(page, id, today, label, state) {
  const expected = sql(`select count(*) from booking.appointments a join booking.patients p on a.patient_id=p.id
    left join booking.reception_journeys j on a.id=j.appointment_id
    where (a.starts_at at time zone 'America/Sao_Paulo')::date='${today}' and a.status<>'remarcado'
      and strpos(lower(coalesce(p.full_name,'')),lower('${person}'))>0 and booking.journey_state(a,j)='${state}';`);
  assert.equal(expected, '1');
  assert.ok(dbJourney(id));
  await page.locator('.adm-metric').filter({ has: page.getByText(label, { exact: true }) })
    .locator('dd').getByText(expected, { exact: true }).waitFor();
}

async function cancelWaiting(page, today) {
  const begin = performance.now();
  const name = 'Pessoa Fictícia Cancelamento ' + tag;
  await page.goto(origin + '/admin/lista-de-espera');
  await heading(page, 'Smart Waiting List').waitFor();
  await button(page, 'Adicionar à lista de espera').click();
  await dialog(page).getByLabel('Nome do contato fictício').fill(name);
  await dialog(page).getByLabel('Telefone fictício com DDD').fill('10000000000');
  await dialog(page).getByLabel('Serviço desejado').selectOption(services.whitening);
  await dialog(page).getByLabel('Data inicial').fill(today);
  await dialog(page).getByLabel('Data final').fill(today);
  const entry = await submit(page, 'wait-create', 'Salvar entrada');
  assert.match(entry.id, /^[a-f0-9-]{36}$/);
  assert.equal(sql(`select status from booking.waiting_list where id='${entry.id}';`), 'aguardando');
  await button(card(page, name), 'Abrir entrada').click();
  await button(dialog(page), 'Cancelar entrada').click();
  await dialog(page).getByLabel('Motivo administrativo').selectOption('desistencia');
  await submit(page, 'wait-cancel', 'Confirmar cancelamento');
  await card(page, name).getByText('Cancelado', { exact: true }).waitFor();
  assert.equal(sql(`select status, close_reason, appointment_id is null from booking.waiting_list where id='${entry.id}';`), 'cancelado|desistencia|t');
  await safeShot(page, '04-lista-cancelada');
  receipt('22 cancelamento pela lista, motivo persistido e sem consulta vinculada', begin);
}

try {
  const ctx = await browser.newContext(prefs);
  const reception = await ctx.newPage();
  watch(reception);
  await reception.goto(origin + '/admin/login');
  await showMfa(reception, await fixture('administrador'), true);
  await verify(reception, (await enroll(reception)).secret);
  const { today } = await agendaRead(reception);
  const id = fixtureAppointment(today);
  assert.equal(dbJourney(id), null);

  const agenda = await ctx.newPage();
  watch(agenda);
  await agenda.goto(origin + '/admin/agenda?data=' + today);
  const event = agenda.locator('.adm-cal-event[data-id="' + id + '"]');
  await event.and(agenda.locator('[data-status="confirmado"]')).waitFor();
  await reception.bringToFront();
  await reception.goto(origin + '/admin/recepcao');
  await reception.getByLabel('Buscar paciente').fill(person);
  await button(reception, 'Buscar').click();
  await card(reception, person).waitFor();

  const arrival = performance.now();
  const before = Date.now();
  await change(reception, 'arrive', 'Registrar chegada', 'Confirmar chegada');
  const actual = dbJourney(id);
  assert.ok(Date.parse(actual.arrived_at) >= before - 1000 && Date.parse(actual.arrived_at) <= Date.now() + 1000);
  await card(reception, person).getByText(new RegExp('Chegada ' + actual.local_time + ' · Aguardando há 0 min')).waitFor();
  await safeShot(reception, '01-horario-chegada');
  receipt('04 horário da interface igual ao horário de Brasília gravado no PostgreSQL', arrival);

  const refreshed = performance.now();
  await agenda.bringToFront();
  await event.and(agenda.locator('[data-status="recepcao"]')).waitFor({ timeout: 18000 });
  await safeShot(agenda, '02-agenda-na-recepcao');
  receipt('29 Agenda aberta atualizou chegada sem recarga manual', refreshed);
  await reception.bringToFront();
  await checkMetric(reception, id, today, 'Na recepção', 'recepcao');

  const list = await ctx.newPage();
  watch(list);
  await cancelWaiting(list, today);
  await list.close();
  await reception.bringToFront();
  await card(reception, person).getByText(/Aguardando há [1-9]\d* min/).waitFor({ timeout: 90000 });
  assert.equal(dbJourney(id).started_at, null);
  await safeShot(reception, '03-espera-avancou');
  receipt('05 espera passou de 0 para pelo menos 1 minuto no relógio real sem intervenção', arrival);

  await change(reception, 'start', 'Iniciar atendimento', 'Confirmar início');
  const finish = performance.now();
  await change(reception, 'finish', 'Concluir atendimento', 'Confirmar conclusão');
  await agenda.bringToFront();
  await event.and(agenda.locator('[data-status="concluido"]')).waitFor({ timeout: 18000 });
  await safeShot(agenda, '05-agenda-concluido');
  receipt('30 segunda aba confirmou conclusão sem recarga manual', finish);

  await reception.bringToFront();
  const metric = performance.now();
  await checkMetric(reception, id, today, 'Concluídos', 'concluido');
  receipt('31 indicadores Na recepção e Concluídos iguais à contagem PostgreSQL no mesmo filtro', metric);
  await change(reception, 'depart', 'Registrar saída', 'Confirmar saída');
  await reception.reload();
  await reception.getByLabel('Buscar paciente').fill(person);
  await button(reception, 'Buscar').click();
  const persist = performance.now();
  await button(card(reception, person), 'Detalhes e ações').click();
  await dialog(reception).getByRole('heading', { name: 'Histórico operacional' }).waitFor();
  await dialog(reception).getByText('Registro de saída', { exact: true }).waitFor();
  const { arrived_at, started_at, finished_at, left_at } = dbJourney(id);
  const times = [arrived_at, started_at, finished_at, left_at].map(Date.parse);
  assert.ok(times.every((time, index) => Number.isFinite(time) && (!index || time >= times[index - 1])));
  assert.equal(sql(`select string_agg(agenda_details->>'operacao',',' order by created_at) from booking.audit_logs
    where subject_id='${id}' and action='reception.journey' and outcome='permitido';`), 'arrive,start,finish,depart');
  await safeShot(reception, '06-jornada-persistida');
  receipt('11 e 32 histórico recarregado, quatro marcos ordenados e quatro eventos de auditoria no PostgreSQL', persist);
  assert.deepEqual(observed, []);
} catch (error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
  for (const account of accounts.reverse()) await removeAccount(auth, account);
}
