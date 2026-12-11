import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright';

const uuid = (index) => '25200000-0000-4000-8000-' + String(index).padStart(12, '0');
const fixture = readFileSync(new URL('./clinic-security-fixture.sql', import.meta.url), 'utf8');
const headers = { 'Content-Type': 'application/json' };
const [folderA, folderB, ...extra] = process.argv.slice(2);
const availabilityOnly = extra.length === 1 && extra[0] === '--availability-only';
assert.ok(folderA && folderB && (!extra.length || availabilityOnly), 'Informe os diretórios privados de A e B.');

function local(folder, label, number, api, origin, amount, exclusive) {
  const instance = JSON.parse(readFileSync(join(folder, 'clinic.json'), 'utf8'));
  const status = parseEnv(readFileSync(join(folder, 'status.env'), 'utf8'));
  assert.equal(instance.container, `supabase_db_icon-v${number}-homologacao`);
  assert.equal(instance.origin, origin);
  assert.equal(status.API_URL, 'http://127.0.0.1:' + api);
  const owner = JSON.parse(readFileSync(join(folder, 'conta.json'), 'utf8'));
  assert.match(owner.id, /^[a-f0-9-]{36}$/);
  return { ...instance, status, owner, marker: `CLINICA-${label}-252`, amount, exclusive };
}

const round = process.env.ICON_CLINIC_ROUND ?? 'v252';
const profiles = {
  v252: [[2511,54821,'http://127.0.0.1:3611'],[2512,54921,'http://localhost:3612']],
  v254: [[2541,54831,'http://127.0.0.1:3631'],[2542,54931,'http://localhost:3632']],
  v255: [[2551,54631,'http://127.0.0.1:3641'],[2552,54731,'http://localhost:3642']],
  v258: [[2581,54411,'http://127.0.0.1:3661'],[2582,54421,'http://localhost:3662']],
};
assert.ok(Object.hasOwn(profiles,round));
assert.ok(!availabilityOnly || round === 'v258');
const current = round !== 'v252';
const a = local(folderA, 'A', ...profiles[round][0], '182345', uuid(10));
const b = local(folderB, 'B', ...profiles[round][1], '297654', uuid(11));
if (current) for (const clinic of [a,b]) {
  const installed=sql(clinic,`select count(*) || ':' || max(version) || ':' ||
    count(*) filter(where version='20261210000500') from supabase_migrations.schema_migrations`);
  const expected=round==='v258'?['29:20261211000300:1']:
    round==='v255'?['27:20261211000100:1','28:20261211000200:1']:['27:20261211000100:1'];
  assert.ok(expected.includes(installed),'Catálogo da clínica descartável inesperado.');
}
for (const key of ['API_URL', 'DB_URL', 'PUBLISHABLE_KEY', 'SECRET_KEY', 'JWT_SECRET']) {
  assert.ok(a.status[key] && b.status[key] && a.status[key] !== b.status[key], `Configuração independente: ${key}`);
}
assert.notEqual(a.clinic, b.clinic);
assert.ok(a.owner.password !== b.owner.password && a.BOOKING_HMAC_SECRET !== b.BOOKING_HMAC_SECRET);
assert.ok(new URL(a.status.DB_URL).password !== new URL(b.status.DB_URL).password);

function sql(c, input, params = {}) {
  const args = ['--host=unix:///var/run/docker.sock', 'exec', '-i', c.container, 'psql', '-U', 'postgres', '-XqAt', '-v', 'ON_ERROR_STOP=1'];
  for (const [key, value] of Object.entries(params)) args.push('-v', `${key}=${value}`);
  const result = spawnSync('docker', args, { input, encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function client(c, key) {
  return createClient(c.status.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

async function makeAccount(c) {
  const email = `v252-${randomUUID()}@example.invalid`;
  const password = randomBytes(28).toString('base64url') + 'J7!';
  const { data, error } = await client(c, c.status.SECRET_KEY).auth.admin.createUser({ email, password, email_confirm: true });
  assert.ok(!error && data.user, 'Conta fictícia recusada.');
  return { email, password, id: data.user.id };
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function otp(secret) {
  const bits = [...secret.replace(/=+$/, '')].map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((value) => parseInt(value, 2)));
  const period = Buffer.alloc(8);
  period.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(period).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}

async function authenticate(c, account) {
  const auth = client(c, c.status.PUBLISHABLE_KEY).auth;
  const signed = await auth.signInWithPassword({ email: account.email, password: account.password });
  assert.ok(!signed.error && signed.data.session, 'Login na clínica de origem.');
  if (!account.factor) {
    const registered = await auth.mfa.enroll({ factorType: 'totp', friendlyName: 'V25.2 local' });
    assert.ok(!registered.error && registered.data?.totp?.secret, 'Registro de MFA local.');
    account.factor = registered.data.id;
    account.totp = registered.data.totp.secret;
  }
  const remaining = 30000 - Date.now() % 30000;
  if (remaining < 3500) await wait(remaining + 100);
  let verified = await auth.mfa.challengeAndVerify({ factorId: account.factor, code: otp(account.totp) });
  if (verified.error) {
    await wait(30300 - Date.now() % 30000);
    verified = await auth.mfa.challengeAndVerify({ factorId: account.factor, code: otp(account.totp) });
  }
  assert.ok(!verified.error && verified.data?.access_token, 'Verificação de MFA local.');
  return { aal1: signed.data.session, aal2: verified.data };
}

const ownerGrants = ['clinical.read','clinical.create','documents.clinical','documents.attendance','plans.read','budgets.read',
  'crm.read','crm.values','crm.assign','bi.read','bi.financial','bi.operations','bi.commercial','bi.inventory','bi.lab',
  'bi.export','intelligence.read','intelligence.manage','portal.identity','portal.requests','portal.publish'];

async function prepare(c) {
  const file = join(c.folder, 'security-accounts.json');
  const cached = existsSync(file);
  const accounts = cached ? JSON.parse(readFileSync(file, 'utf8')) : {
    owner: c.owner, cashier: await makeAccount(c), receptionist: await makeAccount(c), dentist: await makeAccount(c),
    noGrants: await makeAccount(c), portal: await makeAccount(c),
  };
  if (!accounts.clinician) accounts.clinician = await makeAccount(c);
  if (!cached) writeFileSync(file, JSON.stringify(accounts), { mode: 0o600 });
  if (sql(c, `select count(*) from booking.patients where id='${uuid(1)}';`) === '0') {
    sql(c, `update booking.admin_users set permissions=(select array_agg(distinct g)
      from unnest(permissions || array[${ownerGrants.map((grant) => `'${grant}'`)}]) g where g <> 'admin.plan.intelligence')
      where user_id=:'owner';
      insert into booking.admin_users(user_id,role,active,professional_id,permissions) values
        (:'cashier','operador',true,null,array['admin.access','admin.finance','admin.plan.intelligence','finance.read']),
        (:'receptionist','recepcao',true,null,array['admin.access','agenda.read','reception.read','patients.read']),
        (:'dentist','profissional',true,'10000000-0000-4000-8000-000000000002',array['admin.access','patients.read','clinical.read'])
      on conflict (user_id) do nothing;`,
    { owner: accounts.owner.id, cashier: accounts.cashier.id, receptionist: accounts.receptionist.id, dentist: accounts.dentist.id });
    sql(c, fixture, { actor: accounts.owner.id, portal: accounts.portal.id, marker: c.marker, amount: c.amount, exclusive: c.exclusive });
  }
  sql(c, "update booking.admin_users set permissions=permissions||array['agenda.read'] where user_id=:'dentist' and not ('agenda.read'=any(permissions));",
    { dentist: accounts.dentist.id });
  sql(c, "update booking.admin_users set permissions=permissions||array['admin.finance'] where user_id=:'cashier' and not ('admin.finance'=any(permissions));",
    { cashier: accounts.cashier.id });
  sql(c, `insert into booking.admin_users(user_id,role,active,professional_id,permissions)
    values (:'clinician','profissional',true,'10000000-0000-4000-8000-000000000001',
      array['admin.access','agenda.read','patients.read','clinical.read','documents.clinical']) on conflict (user_id) do nothing;`,
  { clinician: accounts.clinician.id });
  writeFileSync(file, JSON.stringify(accounts), { mode: 0o600 });
  const profiles = ['owner', 'cashier', 'receptionist', 'dentist', 'clinician', 'portal'];
  const sessions = Object.fromEntries(await Promise.all(profiles.map(async (profile) => [profile, await authenticate(c, accounts[profile])])));
  writeFileSync(file, JSON.stringify(accounts), { mode: 0o600 });
  return { ...c, accounts, sessions };
}

const clinics = await Promise.all([prepare(a), prepare(b)]);
const signingId = (clinic) => JSON.parse(Buffer.from(clinic.sessions.owner.aal2.access_token.split('.')[0], 'base64url')).kid;
assert.ok(signingId(clinics[0]) && signingId(clinics[1]) && signingId(clinics[0]) !== signingId(clinics[1]), 'Chaves ES256 independentes.');
const date = sql(clinics[0], "select (now() at time zone 'America/Sao_Paulo')::date");
const visitDate = sql(clinics[0], `select (starts_at at time zone 'America/Sao_Paulo')::date from booking.appointments where id='${uuid(2)}';`);
const protections = ['private', 'no-store'];
const read = (op, filters = {}) => ({ action: 'read', query: { op, ...filters } });

function cookiesFor(session, prefix) {
  return `icon_${prefix}_access=${session.access_token}; icon_${prefix}_refresh=${session.refresh_token}`;
}
function http(c, path, data, session, prefix = 'admin', origin = c.origin) {
  return fetch(c.origin + path, {
    method: data === undefined ? 'GET' : 'POST', redirect: 'manual', signal: AbortSignal.timeout(40000),
    headers: { ...headers, Origin: origin, ...(session ? { Cookie: cookiesFor(session, prefix) } : {}) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
}
function rpc(c, name, payload, token, key = c.status.PUBLISHABLE_KEY) {
  return fetch(`${c.status.API_URL}/rest/v1/rpc/${name}`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(12000),
    headers: { ...headers, apikey: key, 'Content-Profile': 'booking_api', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  });
}
function status(response, expected, label) {
  assert.ok([expected].flat().includes(response.status), `${label} · HTTP ${response.status}`);
  return response;
}
function privateResponse(response, label) {
  assert.ok(protections.every((flag) => response.headers.get('cache-control')?.includes(flag)), `Cache privado: ${label}`);
}
async function marked(response, own, other, label, value = own.marker) {
  status(response, 200, label);
  const result = await response.text();
  assert.ok(result.includes(value) && !result.includes(other.marker), `Somente a origem autorizada: ${label}`);
}

async function moduleReads(checks, own, other) {
  const results = await Promise.allSettled(checks.map(async ([response, label, value]) => marked(await response, own, other, label, value)));
  const failures = results.flatMap((result) => result.status === 'rejected' ? [result.reason.message] : []);
  assert.equal(failures.length, 0, failures.join('\n'));
}

if (round === 'v258' && availabilityOnly) {
  const path = '/api/admin/intelligence';
  const query = { action: 'ask', question: 'Quais os horários livres dos próximos 7 dias?' };
  for (const [index, own] of clinics.entries()) {
    const other = clinics[1 - index];
    const ask = async (clinic) => {
      const response = status(await http(clinic, path, query, clinic.sessions.owner.aal2), 200, 'Disponibilidade do Copilot');
      privateResponse(response, 'Disponibilidade do Copilot');
      return (await response.json()).facts.availability.filter(({day})=>day>date);
    };
    status(await http(own, path, query, other.sessions.owner.aal2), 401, 'Disponibilidade vedada à sessão da outra clínica');
    assert.ok((await ask(own)).length > 0);
    const previous = await ask(other);
    assert.ok(previous.length > 0);
    sql(own, "update booking.services set online=false where slug='avaliacao-geral';");
    try {
      assert.deepEqual(await ask(own), []);
      assert.deepEqual(await ask(other), previous);
    } finally {
      sql(own, "update booking.services set online=true where slug='avaliacao-geral';");
    }
    console.log(`Disponibilidade ${own.label} → ${other.label}: configuração e sessão permanecem isoladas.`);
  }
  process.exit(0);
}

for (const [index, own] of clinics.entries()) {
  const other = clinics[1 - index];
  const { owner, cashier, receptionist, dentist, clinician, portal } = own.sessions;
  const as = (name, data, token = owner.aal2.access_token) => rpc(own, name, data, token);
  const local = (path, data, session = owner.aal2) => http(own, '/api/admin/' + path, data, session);
  const installment = sql(own, `select id from booking.finance_installments where title_id='${uuid(7)}';`);
  assert.match(installment, /^[a-f0-9-]{36}$/);
  const login = '/api/admin/session/login';
  status(await http(own, login, { email: other.accounts.owner.email, password: other.accounts.owner.password }), 401, 'Credencial estrangeira');
  status(await http(own, login, { email: own.accounts.noGrants.email, password: own.accounts.noGrants.password }), 401, 'Sem concessões');
  status(await local('context', undefined, owner.aal1), 403, 'AAL1 vedado');
  status(await local('context', undefined, other.sessions.owner.aal2), 401, 'Cookie estrangeiro');
  status(await rpc(own, 'admin_context', {}, other.sessions.owner.aal2.access_token), 401, 'JWT estrangeiro');
  status(await rpc(own, 'clinic_instance', {}, undefined, other.status.SECRET_KEY), 401, 'Chave privilegiada estrangeira');
  status(await rpc(own, 'clinic_instance', {}, undefined), [401, 403, 404], 'Identidade vedada à chave pública');
  const clinicalGate = status(await as('admin_clinical_access', { p_patient: uuid(1) }, cashier.aal2.access_token), 200, 'Consulta de elegibilidade no Financeiro');
  assert.equal(await clinicalGate.json(), false);
  status(await as('admin_clinical_read', { p_patient: uuid(1) }, cashier.aal2.access_token), 403, 'Prontuário vedado ao Financeiro');
  const dentistLookup = status(await as('admin_patient_profile', { p_id: uuid(1) }, dentist.aal2.access_token), [400, 403], 'Paciente fora do escopo profissional');
  assert.ok(['BK009', '42501'].includes((await dentistLookup.json()).code));
  status(await local('financeiro', read('detail', { id: installment }), receptionist.aal2), 403, 'Financeiro vedado à Recepção');
  status(await local('intelligence', { action: 'options' }, cashier.aal2), 403, 'Concessão legada do Copilot vedada');
  await marked(await local('financeiro', read('detail', { id: installment }), cashier.aal2), own, other, 'Financeiro autorizado');

  await marked(await as('admin_agenda_read', { p_from: visitDate, p_through: visitDate }), own, other, 'Agenda');
  await marked(await as('admin_operational_read', { p_module: 'reception', p_filters: { from: visitDate } }, receptionist.aal2.access_token), own, other, 'Recepção');
  await marked(await as('admin_patient_profile', { p_id: uuid(1) }), own, other, 'Paciente com UUID igual');
  const foreignLookup = status(await as('admin_patient_profile', { p_id: other.exclusive }), 400, 'Identificador exclusivo estrangeiro');
  assert.equal((await foreignLookup.json()).code, 'BK009');
  await marked(await as('admin_clinical_read', { p_patient: uuid(1) }, clinician.aal2.access_token), own, other, 'Prontuário');
  await marked(await as('admin_document_read', { p_id: uuid(6), p_pdf: true }, clinician.aal2.access_token), own, other, 'Documento com UUID igual');
  await moduleReads([
    [as('admin_treatment_query', { p_data: { op: 'budgets', patient: own.marker } }), 'Orçamento'],
    [local('financeiro', read('detail', { id: installment })), 'Financeiro'],
    [local('controladoria', read('titles')), 'Controladoria'],
    [local('estoque', read('materials', { id: uuid(9) })), 'Estoque'],
    [local('laboratorio', read('order', { id: uuid(14) })), 'Laboratório'],
    [local('crm', read('list')), 'CRM'],
    [local('indicadores', { action: 'read', filters: { section: 'financial', period: 'month', anchor: date, regime: 'accrual' } }), 'BI', own.amount],
  ], own, other);
  const intelligence = await local('intelligence', { action: 'ask', question: 'Qual foi a receita deste mês?' });
  privateResponse(intelligence, 'Copilot');
  await marked(intelligence, own, other, 'Copilot', own.amount);
  const history = await local('intelligence', { action: 'history' });
  await marked(history, own, other, 'Histórico do Copilot', own.amount);
  const csv = await local('indicadores', { action: 'export', format: 'csv', filters: { section: 'commercial', period: 'month', anchor: date } });
  privateResponse(csv, 'CSV');
  await marked(csv, own, other, 'CSV com fórmula neutralizada', `"'=${own.marker}"`);
  const pdf = await local(`documentos/${uuid(6)}/pdf`, undefined, clinician.aal2);
  privateResponse(pdf, 'PDF');
  assert.equal((await status(pdf, 200, 'PDF interno').text()).slice(0, 5), '%PDF-');

  const portalPath = '/portal/api/data';
  const portalRead = read('home');
  const portalHome = await http(own, portalPath, portalRead, portal.aal2, 'patient');
  privateResponse(portalHome, 'Portal');
  await marked(portalHome, own, other, 'Portal do paciente');
  status(await http(own, portalPath, portalRead, other.sessions.portal.aal2, 'patient'), 401, 'Sessão estrangeira do Portal');
  status(await http(own, portalPath, portalRead, owner.aal2, 'patient'), [401, 403], 'Sessão administrativa separada');
  const portalPdf = await http(own, portalPath, { action: 'file', id: uuid(19) }, portal.aal2, 'patient');
  privateResponse(portalPdf, 'PDF no Portal');
  assert.equal((await status(portalPdf, 200, 'PDF no Portal').text()).slice(0, 5), '%PDF-');
  const write = { action: 'write', key: randomUUID(), command: { op: 'message', message: own.marker + ' Mensagem fictícia' } };
  const count = (clinic, marker) => sql(clinic, 'select count(*) from booking.portal_requests where message=:\'message\';', { message: marker + ' Mensagem fictícia' });
  const before = count(own, own.marker);
  status(await http(own, portalPath, write, portal.aal2, 'patient', other.origin), 403, 'Origem incorreta na escrita');
  status(await http(other, portalPath, write, portal.aal2, 'patient'), 401, 'Escrita com sessão cruzada');
  assert.equal(count(own, own.marker), before);
  assert.equal(count(other, own.marker), '0');
  if (before === '0') status(await http(own, portalPath, write, portal.aal2, 'patient'), 200, 'Escrita legítima local');
  assert.equal(count(own, own.marker), '1');
  assert.equal(count(other, own.marker), '0');
  console.log(`HTTP ${index + 1}: papéis, origens, sessões, UUID coincidente, módulos, CSV, PDF e escrita local aprovados.`);
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const navigation = async (c, profile) => {
    const session = c.sessions[profile].aal2;
    const values = [session.access_token, session.refresh_token];
    await context.addCookies(['access', 'refresh'].map((name, i) => ({ name: 'icon_admin_' + name, value: values[i], url: c.origin,
      httpOnly: true, sameSite: 'Lax' })));
    await page.goto(c.origin + '/admin');
    await page.getByRole('heading', { name: 'Visão executiva', exact: true }).waitFor();
    const copilot = page.locator('#admin-sidebar').getByRole('link', { name: 'ICON Intelligence', exact: true });
    assert.equal(await copilot.count(), profile === 'owner' ? 1 : 0);
    if (profile === 'owner') {
      await copilot.click();
      await page.getByRole('heading', { name: 'ICON Intelligence', exact: true }).waitFor();
    } else {
      await page.goto(c.origin + '/admin/intelligence');
      await page.getByRole('heading', { name: 'Acesso negado', exact: true }).waitFor();
    }
  };
  await navigation(clinics[0], 'owner');
  await page.goto(clinics[1].origin + '/admin');
  await page.waitForURL(clinics[1].origin + '/admin/login');
  await navigation(clinics[1], 'owner');
  await navigation(clinics[0], 'cashier');
  await context.close();

  const simulator = await browser.newPage();
  const outbound = [];
  await simulator.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== clinics[0].origin || route.request().method() !== 'GET') {
      outbound.push([url.protocol, route.request().method()]);
      return route.abort();
    }
    return route.continue();
  });
  await simulator.goto(clinics[0].origin + '/simulador');
  const jpeg = await simulator.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 400;
    canvas.getContext('2d').fillRect(50, 50, 200, 200);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await simulator.getByLabel('Fotografia para simular').setInputFiles({ name: 'imagem-ficticia.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg, 'base64') });
  await simulator.getByRole('status').filter({ hasText: /não foi|não encontramos|não reconhecemos|selecione|tente/i }).first().waitFor();
  assert.deepEqual(outbound, [], 'A fotografia deve ficar no navegador.');
  console.log('Chromium: cookies por hostname, Copilot por concessão e fotografia processada localmente.');
} finally {
  await browser.close();
}

for (const c of clinics) {
  const info = (component) => execFileSync('docker', ['--host=unix:///var/run/docker.sock', 'port', `supabase_${component}_${c.project}`], { encoding: 'utf8' });
  for (const component of ['db', 'kong']) assert.ok(info(component).trim().split('\n').every((line) => line.includes('127.0.0.1:')));
  const privateLog = readFileSync(join(c.folder, 'app.log'), 'utf8');
  assert.ok(clinics.every(({ marker, accounts }) => !privateLog.includes(marker)
    && Object.values(accounts).every((account) => !privateLog.includes(account.email) && !privateLog.includes(account.password))), 'Logs sem dados de fixture ou credenciais.');
}
