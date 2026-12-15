import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, redact, rpc, showMfa, state, stateCookie, verify } from '../admin-browser-fixtures.mjs';
import { assertDisposableBrowserTarget, privateEditionGrants, profA, sql } from '../admin-local-fixtures.mjs';
import { agendaRead, available, chooseDay, dayAfter, exactButton, futureDay, gesture, positions, runCommand, services } from '../agenda-browser-actions.mjs';

assertDisposableBrowserTarget(2511);
assert.equal(process.env.ICON_QA_DB_CONTAINER, 'supabase_db_icon-v2511-homologacao');
assert.equal(sql('select test_environment from booking.clinic_settings'), 't');
const suffix = randomBytes(5).toString('hex');
const name = 'Paciente Fictício ' + suffix.replace(/\d/g, (n) => String.fromCharCode(107 + Number(n)));
const reason = 'Homologação fictícia de lançamento';
const report = (message) => console.log('OK ' + message);
const headers = { Origin: origin };

async function signIn(role) {
  const user = await fixture('sem-perfil');
  const owner = role === 'owner';
  sql(`insert into booking.admin_users(user_id,role,professional_id,active,permissions)
    values('${user.id}','${owner ? 'proprietario' : 'profissional'}',${owner ? 'null' : "'" + profA + "'"},true,
      array[${privateEditionGrants[role].map((grant) => "'" + grant + "'").join(',')}]);`);
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  await page.goto(origin + '/admin/login');
  await showMfa(page, user, true);
  await state(page, 403);
  await verify(page, (await enroll(page)).secret);
  const { token, decoded } = stateCookie(await page.context().cookies());
  assert.equal(decoded.aal, 'aal2');
  const access = await (await state(page, 200)).json();
  assert.equal(access.perfil, owner ? 'administrador' : 'dentista');
  const databaseAccess = await rpc('admin_context', token.value);
  assert.equal(databaseAccess.status, 200);
  assert.equal((await databaseAccess.json()).profissionalId, owner ? null : profA);
  assert.ok(access.permissoes.every((grant) => privateEditionGrants[role].includes(grant)));
  return {
    user, page, call: async (name, data, expected = '200') => {
      const response = await rpc(name, token.value, data);
      const payload = await response.json();
      const identity = response.ok ? String(response.status) : payload.code;
      assert.equal(identity, expected, name);
      return payload;
    },
  };
}

try {
  const owner = await signIn('owner');
  const dentist = await signIn('dentist');
  const { page } = owner;
  const cashRequest = { action: 'read', query: { op: 'cash' } };
  const financeUrl = origin + '/api/admin/financeiro';
  assert.equal((await dentist.page.request.post(financeUrl, { headers, data: cashRequest })).status(), 403);
  assert.equal((await page.request.post(financeUrl, { headers: { Origin: 'http://127.0.0.1:1' }, data: cashRequest })).status(), 403);
  report('dois perfis fictícios, MFA individual e bloqueio AAL1');
  const registration = {
    name, socialName: '', birthDate: '1988-02-01', cpf: '',
    phone: '+5510000000155', email: suffix + '@example.invalid', address: '', postalCode: '',
    guardianName: '', guardianPhone: '', contactPreference: 'email', administrativeNotes: '', active: true, allowDuplicate: true,
  };
  const registrationKey = randomUUID();
  const save = (staff) => staff.call('admin_patient_save', { p_key: registrationKey, p_data: registration }, staff === owner ? '200' : '42501');
  const created = await save(owner);
  assert.equal(created.state, 'saved');
  assert.deepEqual(await save(owner), created);
  await save(dentist);
  const patient = created.id;
  assert.equal((await owner.call('admin_patient_profile', { p_id: patient })).name, name);
  await dentist.call('admin_patient_profile', { p_id: patient }, 'BK009');
  await dentist.call('admin_clinical_read', { p_patient: patient }, 'BK009');
  report('cadastro persistente, idempotência e isolamento antes de vínculo');

  await page.goto(origin + '/admin/agenda');
  const day = await futureDay(page, async (date) => {
    const slots = await available(page, date, services.short);
    return slots.includes('09:00') && slots.includes('10:00');
  });
  const create = (time) => ({ op: 'create', date: day, time, serviceId: services.short, professionalId: profA, patientId: patient });
  const appointment = await runCommand(page, create('09:00'));
  assert.equal(appointment.status, 'confirmado');
  await chooseDay(page, day);
  await exactButton(page, 'Semana').click();
  await gesture(page, ...await positions(page, name, day, profA, '10:00'));
  const move = page.waitForResponse((response) => response.url().endsWith('/api/admin/agenda') &&
    response.request().method() === 'POST' && response.request().postDataJSON()?.command?.op === 'move');
  await exactButton(page.getByRole('dialog'), 'Confirmar remarcação').click();
  assert.equal((await move).status(), 200);
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.reload();
  const moved = (await agendaRead(page, day)).events.find((event) => event.id === appointment.id);
  assert.ok(moved?.startsAt.startsWith(day + 'T13:00'));
  assert.equal(moved.professionalId, profA);
  await runCommand(page, create('10:00'), 409);
  assert.equal(sql(`select count(*) from booking.appointments where lineage_id='${appointment.id}' and status<>'remarcado';`), '1');
  report('criação, arraste real, persistência após recarga e bloqueio de sobreposição');

  // O agendamento foi exercitado em dia futuro. A fixture traz a mesma linhagem para o dia da execução.
  const today = sql("select (now() at time zone 'America/Sao_Paulo')::date;");
  const tomorrow = dayAfter(today, 1);
  const visit = randomUUID();
  sql(`with original as (
    update booking.appointments set status='remarcado' where lineage_id='${appointment.id}' and status='confirmado'
      and patient_id='${patient}' and professional_id='${profA}' returning *
  )
  insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,rescheduled_from)
  select '${visit}',patient_id,professional_id,service_id,t,t+(ends_at-starts_at),
    tstzrange(t-(starts_at-lower(occupied)),t+(upper(occupied)-starts_at),'[)'),
    booking.test_protocol(),'remarcacao-teste',privacy_notice_version,id
  from original cross join lateral (
    select s as t from generate_series(
      '${today} 00:00:00 America/Sao_Paulo'::timestamptz,'${today} 23:00:00 America/Sao_Paulo'::timestamptz,interval '30 minutes') s
    where not exists (select 1 from booking.appointments a where a.professional_id=original.professional_id
      and a.status in ('solicitado','confirmado','concluido','nao-compareceu')
      and a.occupied && tstzrange(s,s+interval '30 minutes','[)')) order by s limit 1
  ) candidate;
  update booking.appointments set status='confirmado' where id='${visit}';`);
  const command = (staff, op) => runCommand(staff.page, {
    op, id: appointment.id,
    version: sql(`select to_jsonb(updated_at)#>>'{}' from booking.appointments where id='${visit}';`),
  });
  await command(owner, 'arrive');
  await command(dentist, 'start');
  report('recepção e início do atendimento na mesma linhagem');

  const clinical = (p_data) => dentist.call('admin_clinical_write', { p_patient: patient, p_key: randomUUID(), p_data });
  const readClinical = (staff, expected) => staff.call('admin_clinical_read', { p_patient: patient }, expected);
  await readClinical(owner, '42501');
  const questions = ['health','allergies','medications','cardiovascular','diabetes','hypertension','coagulation',
    'surgeries','dental','habits','pregnancy','notes'];
  await clinical({ op: 'anamnesis', version: 0, content: Object.fromEntries(questions.map((key) => [key, { answer: 'nao-informado', detail: '' }])) });
  const record = await clinical({ op: 'create', appointment: visit, content: {
    complaint: reason, history: '', assessment: '', diagnoses: '', procedures: '', evolution: '', observations: '',
  } });
  const tooth = await clinical({ op: 'tooth', record, tooth: 16, surfaces: ['O'], stage: 'planned', condition: 'restoration', notes: '' });
  const commercial = (staff, p_data, expected) => staff.call('admin_treatment_write', { p_key: randomUUID(), p_data }, expected);
  const planRead = (p_data) => dentist.call('admin_treatment_query', { p_data });
  const procedure = await commercial(owner, { op: 'procedure', code: 'V2510-' + suffix.toUpperCase(),
    name: 'Procedimento fictício', category: 'Homologação', description: reason, price: 50000, minutes: 30, active: true });
  const plan = await commercial(dentist, { op: 'plan-create', record, title: 'Plano fictício integrado' });
  await commercial(dentist, { op: 'plan-item', id: plan, version: 1, procedure, event: tooth, confirmImport: true, stage: 1,
    quantity: 1, priority: 'routine', notes: '' });
  const [item] = (await planRead({ op: 'plan', id: plan })).items;
  assert.equal(item.tooth, 16);
  assert.deepEqual(item.surfaces, ['O']);
  const budget = await commercial(dentist, { op: 'budget-create', id: plan, terms: {
    items: [{ item: item.id, quantity: 1, unit: null, discount: 0 }], discount: 0, entry: 0, installments: 1,
    validUntil: tomorrow, paymentNotes: reason,
  } });
  await commercial(dentist, { op: 'present', id: budget, version: 1 });
  const accept = { op: 'accept', id: budget, version: 2, items: [item.id], reason };
  await commercial(dentist, accept, '42501');
  await commercial(owner, accept);
  assert.equal((await dentist.page.goto(origin + '/admin/prontuarios/' + patient)).status(), 200);
  await dentist.page.reload();
  await dentist.page.locator('.adm-identity').getByText(name, { exact: true }).waitFor();
  await exactButton(dentist.page, 'Odontograma').click();
  await dentist.page.getByRole('heading', { name: 'Odontograma', exact: true }).waitFor();
  const chart = await readClinical(dentist);
  assert.ok(chart.anamneses.some((entry) => entry.version === 1));
  assert.ok(chart.teeth.some((entry) => entry.id === tooth && entry.tooth === 16));
  assert.ok(chart.records.some((entry) => entry.id === record && entry.appointment_id === visit));
  report('prontuário, anamnese, FDI, plano, proposta e aprovação segregada');

  await clinical({ op: 'finalize', record, version: 1 });
  await command(dentist, 'finish');
  await command(owner, 'depart');
  assert.ok((await readClinical(dentist)).records.some((entry) => entry.id === record && entry.state === 'final'));
  assert.equal(sql(`select count(*) from booking.reception_journeys where appointment_id='${visit}' and finished_at is not null and left_at is not null`), '1');
  report('finalização clínica e saída como eventos separados');

  const financeRead = (staff, data, expected) => staff.call('admin_finance_query', { p_data: data }, expected);
  const financeWrite = (p_data, p_key = randomUUID()) => owner.call('admin_finance_write', { p_key, p_data });
  await financeRead(dentist, { op: 'cash' }, '42501');
  const title = await financeWrite({ op: 'convert', id: budget, version: 3, due: tomorrow, entryDue: today,
    competency: today, responsible: 'Operador fictício' });
  const options = await financeRead(owner, { op: 'options' });
  const option = (code) => options.find((item) => item.code === code).id;
  const account = await financeWrite({ op: 'catalog', kind: 'account', name: 'Conta fictícia ' + suffix });
  const cash = () => financeRead(owner, { op: 'cash', from: today, to: tomorrow, account });
  const before = await cash();
  const result = (title) => sql(`select id from booking.finance_installments where title_id='${title}' limit 1`);
  const receivable = result(title);
  const pay = (method, amount, extra = {}) => financeWrite({ op: 'receive', id: receivable, date: today, account, method, amount, ...extra });
  const getReceivable = async () => (await financeRead(owner, { op: 'detail', id: receivable })).installments[0];
  await pay(option('pix'), 20000);
  assert.equal((await getReceivable()).balance, 30000);
  const card = await pay(option('credit-card'), 30000, { parts: 1, fee: 1000, due: tomorrow });
  assert.equal((await getReceivable()).balance, 0);
  assert.equal((await cash()).pending_cards - before.pending_cards, 29000);
  await financeWrite({ op: 'settle', id: card, date: today });
  const supplier = await financeWrite({ op: 'catalog', kind: 'supplier', name: 'Fornecedor fictício ' + suffix });
  const category = await financeWrite({ op: 'catalog', kind: 'category', name: 'Categoria fictícia ' + suffix });
  const payable = await financeWrite({ op: 'payable', amount: 8000, discount: 0, surcharge: 0, parts: 1, due: today,
    competency: today, description: 'Despesa fictícia', supplier, category });
  const expense = await financeWrite({ op: 'pay', id: result(payable), account, method: option('pix'), date: today, amount: 8000 });
  const snapshot = await cash();
  assert.equal(snapshot.receipts - before.receipts, 49000);
  assert.equal(snapshot.payments - before.payments, 8000);
  await financeWrite({ op: 'reverse', id: card, date: today, reason });
  await financeWrite({ op: 'reverse', id: expense, date: today, reason });
  assert.equal((await getReceivable()).balance, 30000);
  const after = await cash();
  assert.equal(after.receipts - before.receipts, 20000);
  assert.equal(after.payments, before.payments);
  assert.ok(Number(sql(`select count(*) from booking.audit_logs where actor_id='${owner.user.id}' and action='finance.change'`)) >= 8);
  assert.ok(Number(sql(`select count(*) from booking.audit_logs where actor_id='${dentist.user.id}' and action='clinical.change'`)) >= 4);
  report('recebimento parcial, cartão e taxa, liquidação, contas a pagar, Caixa, estornos e autoria');

  for (const [url, width] of [['/', 390], ['/agendamento', 768], ['/admin/agenda', 390]]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal((await page.goto(origin + url)).status(), 200);
    await page.locator('main').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow da página em ' + url);
  }
  report('Home, agendamento e Agenda Pro em Chromium emulado');
} catch (error) {
  console.error(redact(error.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
}
