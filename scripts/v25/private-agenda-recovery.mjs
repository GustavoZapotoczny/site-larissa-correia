import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { browser, enroll, fixture, origin, redact, rpc, showMfa, state, stateCookie, verify } from '../admin-browser-fixtures.mjs';
import { privateEditionGrants, profA, sql } from '../admin-local-fixtures.mjs';
import { agendaPost, agendaRead, available, chooseDay, exactButton, futureDay, runCommand, services } from '../agenda-browser-actions.mjs';
import { adminEnvironment, adminRelease } from '../../src/lib/admin/release.ts';

assert.equal(process.env.ICON_QA_DB_CONTAINER, 'supabase_db_icon-v2511-homologacao');
assert.equal(sql("select test_environment||':'||booking_enabled from booking.clinic_settings"), 'true:false');
assert.equal(sql("select to_regprocedure('booking.admin_test_clinic()') is not null"), 't');
const suffix = randomBytes(4).toString('hex').replace(/[0-9]/g, (n) => String.fromCharCode(107 + Number(n)));
const patientName = 'Pessoa Fictícia Recuperação ' + suffix;
const recoveredButton = 'Verificar operação anterior';
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'pt-BR', reducedMotion: 'reduce' });

try {
  const user = await fixture('sem-perfil');
  sql(`insert into booking.admin_users(user_id,role,active,permissions)
    values('${user.id}','proprietario',true,array[${privateEditionGrants.owner.map((p)=>"'" + p + "'").join(',')}]);`);
  await page.goto(origin + '/admin/login');
  await showMfa(page, user, true);
  await state(page, 403);
  await verify(page, (await enroll(page)).secret);
  const { token } = stateCookie(await page.context().cookies());
  assert.equal((await page.request.post(origin + '/api/agendamento/solicitacoes', { data: {} })).status(), 503);

  const saved = await rpc('admin_patient_save', token.value, { p_key: crypto.randomUUID(), p_data: {
    name: patientName, socialName: '', birthDate: '1988-02-01', cpf: '', phone: '+5510000000156', email: suffix + '@example.invalid',
    address: '', postalCode: '', guardianName: '', guardianPhone: '', contactPreference: 'email', administrativeNotes: '',
    active: true, allowDuplicate: true,
  } });
  assert.equal(saved.status, 200);
  const patient = (await saved.json()).id;
  assert.match(patient, /^[0-9a-f-]{36}$/);
  await page.goto(origin + '/admin/agenda');
  await page.locator('.adm-footer').getByText(adminRelease+' · ICON Management · '+adminEnvironment(false),{exact:true}).waitFor();
  const day = await futureDay(page, async (date) => {
    const slots = await available(page, date, services.short);
    return slots.includes('09:00') && slots.includes('10:00');
  });
  await chooseDay(page, day);
  await exactButton(page, 'Nova consulta').first().click();
  const panel = page.getByRole('dialog');
  await panel.getByLabel('Profissional').selectOption(profA);
  await panel.getByLabel(/^Serviço/).selectOption(services.short);
  await panel.getByLabel('Data', { exact: true }).fill(day);
  await panel.getByLabel('Horário inicial').fill('09:00');
  await exactButton(panel, 'Selecionar paciente cadastrado').click();
  const picker = panel.getByLabel('Buscar no cadastro');
  await picker.fill(patientName);
  await exactButton(panel, 'Buscar no cadastro').click();
  await panel.getByRole('button', { name: new RegExp(patientName) }).click();

  let writes = 0;
  let status;
  await page.route('**/api/admin/agenda', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST' || request.postDataJSON()?.command?.op !== 'create') return route.continue();
    writes++;
    const response = await route.fetch();
    status = response.status();
    await route.abort('failed');
  });
  await exactButton(panel, 'Criar consulta').click();
  await exactButton(panel, recoveredButton).waitFor();
  assert.equal(status, 200);
  assert.equal(writes, 1);
  await exactButton(panel, 'Criar consulta').click();
  await panel.getByText('Verifique a operação anterior antes de iniciar outra.').waitFor();
  assert.equal(writes, 1);
  await page.reload();
  await exactButton(page, recoveredButton).click();
  await page.getByText(/Operação recuperada/).waitFor();
  const readForPatient = async () => (await agendaRead(page, day)).events.filter(({title})=>title===patientName);
  const [event] = await readForPatient();
  assert.equal((await readForPatient()).length, 1);
  assert.equal(sql(`select count(*) from booking.appointments where patient_id='${patient}';`), '1');

  const moved = await runCommand(page, { op: 'move', id: event.id, version: event.version, date: day, time: '10:00', professionalId: profA, via: 'painel' });
  assert.equal(moved.id, event.id);
  await page.reload();
  const [current] = await readForPatient();
  assert.ok(current.startsAt.startsWith(day + 'T13:00'));
  await runCommand(page, { op: 'cancel', id: current.id, version: current.version });
  await page.reload();
  assert.equal((await readForPatient())[0].status, 'cancelado');
  assert.equal((await agendaPost(page, { kind: 'recover', key: crypto.randomUUID(), operation: 'create', startedAt: new Date().toISOString() },
    { Origin: 'http://127.0.0.1:1' })).status(), 403);
  console.log('OK Chromium/HTTP: AAL2, paciente vinculado, resposta descartada após commit real, bloqueio de reenvio, recuperação após recarga, remarcação e cancelamento persistentes. Agendamento público fechado.');
} catch (error) {
  console.error(redact(error.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
}
