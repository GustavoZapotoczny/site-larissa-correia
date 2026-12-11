import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const isolatedContainer = process.env.ICON_QA_DB_CONTAINER;
if (isolatedContainer) assert.match(isolatedContainer, /^supabase_db_icon-v\d+-homologacao$/);
export const container = isolatedContainer ?? 'supabase_db_icon-smile-clinic-v12';
export function assertDisposableBrowserTarget(legacyVersion) {
  assert.ok([legacyVersion,2511,2512,2541,2542,2551,2552,2553,2581,2582].some((version) => container === 'supabase_db_icon-v'+version+'-homologacao'),
    'Use a instância descartável da suíte ou uma das clínicas fictícias V25.');
  const version = container.match(/-v(25[1458][123])-homologacao$/)?.[1];
  if (version) {
    const installed=sql(`select count(*) || ':' || max(version) from supabase_migrations.schema_migrations`);
    const expected=version.startsWith('251') ? ['26:20261210000500','28:20261211000200'] :
      version.startsWith('254') ? ['27:20261211000100'] :
      version.startsWith('258') ? ['29:20261211000300'] : ['27:20261211000100','28:20261211000200'];
    assert.ok(expected.includes(installed),'Catálogo da clínica descartável inesperado.');
  }
}
export const profA = '10000000-0000-4000-8000-000000000001';
export const profB = '10000000-0000-4000-8000-000000000002';
const foundations = ['admin.access', 'admin.settings'];
const agendaOperations = ['agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'agenda.unblock'];
const receptionReads = ['reception.read'];
const receptionWrites = ['reception.arrive','reception.start','reception.finish','reception.leave','reception.absence'];
const waiting = ['requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match'];
export const patientGrants = ['patients.read','patients.write','patients.link','patients.history'];
export const operationalGrants = [...receptionReads,...receptionWrites,...waiting];
const finance = ['finance.read','finance.receivables','finance.create','finance.receive','finance.pay',
  'finance.adjust','finance.reverse','finance.cancel','finance.manage'];
const controller = ['controller.read','controller.classify','controller.reconcile','controller.close','controller.export'];
const inventory = ['inventory.read','inventory.manage','inventory.purchase','inventory.receive',
  'inventory.consume','inventory.adjust','inventory.payable'];
const labOperations = ['lab.read','lab.manage','lab.operate','lab.receive','lab.inspect','lab.finance','lab.schedule'];
export const privateEditionGrants = {
  owner: ['admin.access', 'admin.audit', 'agenda.read', ...agendaOperations,
    ...receptionReads, ...receptionWrites, 'reception.correct', 'requests.read', ...patientGrants,
    'procedures.write', 'budgets.read', 'budgets.write', 'budgets.decide', 'budgets.cancel', ...finance],
  dentist: ['admin.access', 'agenda.read', ...receptionReads, 'reception.start', 'reception.finish',
    'patients.read', 'clinical.read', 'clinical.create', 'clinical.draft.edit', 'clinical.finalize',
    'clinical.addendum', 'plans.read', 'plans.write', 'budgets.read', 'budgets.write'],
};
const scope = {
  'private-owner': ['proprietario', null, privateEditionGrants.owner],
  'private-dentist': ['profissional', profA, privateEditionGrants.dentist],
  administrador: ['proprietario', null, [...foundations, ...labOperations, ...inventory, ...finance, ...controller, 'controller.reopen', 'agenda.read', ...agendaOperations, ...operationalGrants, ...patientGrants, 'reception.correct', 'admin.audit', 'admin.finance', 'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence']],
  recepcao: ['recepcao', null, [...foundations, 'lab.read', 'lab.operate', 'lab.receive', 'lab.schedule', 'inventory.read', 'inventory.receive', 'finance.receivables', 'finance.receive', 'agenda.read', ...agendaOperations, ...operationalGrants, ...patientGrants.filter((grant)=>grant!=='patients.history'), 'admin.plan.operations']],
  dentista: ['profissional', profA, [...foundations, 'lab.read', 'lab.request', 'lab.inspect', 'lab.install', 'inventory.read', 'inventory.consume', 'agenda.read', ...receptionReads, 'patients.read', 'reception.start','reception.finish','admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support']],
  financeiro: ['operador', null, [...foundations, 'lab.read', 'lab.finance', 'inventory.read', 'inventory.purchase', 'inventory.payable', ...finance, ...controller, 'admin.finance', 'admin.plan.intelligence']],
};

export function sql(statement) {
  return execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-XqAt', '-v', 'ON_ERROR_STOP=1'], {
    input: statement, encoding: 'utf8', timeout: 10000, stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
}

export function localSupabase() {
  const status = process.env.SUPABASE_STATUS_ENV;
  if (!status) throw new Error('Informe SUPABASE_STATUS_ENV com o arquivo privado de status do Supabase local.');
  process.loadEnvFile(status);
  const { API_URL, DB_URL, SECRET_KEY, PUBLISHABLE_KEY } = process.env;
  const api = new URL(API_URL);
  const database = new URL(DB_URL);
  assert.equal(database.hostname, '127.0.0.1');
  if (isolatedContainer) {
    assert.match(process.env.ICON_QA_API_PORT ?? '', isolatedContainer==='supabase_db_icon-v23-homologacao'?/^55021$/:/^54\d{3}$/);
    assert.equal(api.origin, 'http://127.0.0.1:' + process.env.ICON_QA_API_PORT);
    const bindings = execFileSync('docker', ['port', container, '5432/tcp'], { encoding: 'utf8', timeout: 10000 });
    assert.ok(bindings.trim().split('\n').some((line) => line.endsWith(':' + database.port)));
  } else assert.equal(api.origin, 'http://127.0.0.1:54321');
  assert.equal(sql('select current_database() || \' \' || test_environment from booking.clinic_settings;'), 'postgres true');
  assert.ok(SECRET_KEY?.startsWith('sb_secret_') && PUBLISHABLE_KEY?.startsWith('sb_publishable_'), 'Chaves locais indisponíveis.');
  const config = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  return { url: API_URL, publishable: PUBLISHABLE_KEY, privileged: createClient(API_URL, SECRET_KEY, config) };
}

export async function makeAccount(supabase, profile) {
  assert.ok(Object.hasOwn(scope, profile) || ['inativo', 'sem-perfil'].includes(profile), 'Perfil de teste inválido.');
  if (profile.startsWith('private-')) assert.equal(container, 'supabase_db_icon-v2592-homologacao');
  const email = 'foundation-' + randomBytes(7).toString('hex') + '@example.invalid';
  const password = randomBytes(30).toString('base64url') + '7aT!';
  const { data, error } = await supabase.privileged.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error('O Auth local recusou o provisionamento fictício.');
  const id = data.user.id;
  assert.match(id, /^[a-f0-9-]{36}$/);
  try {
    if (profile !== 'sem-perfil') {
      const [role, resource, permissions] = scope[profile === 'inativo' ? 'administrador' : profile];
      sql(`insert into booking.admin_users (user_id, role, active, professional_id, permissions)
        values ('${id}', '${role}', ${profile !== 'inativo'}, ${resource ? "'" + resource + "'" : 'null'},
          array[${permissions.map((permission) => "'" + permission + "'").join(',')}]);`);
    }
  } catch (error) {
    await supabase.privileged.auth.admin.deleteUser(id);
    throw error;
  }
  return { id, email, password, profile };
}

export async function removeAccount(supabase, account) {
  assert.match(account.id, /^[a-f0-9-]{36}$/);
  sql(`delete from booking.admin_users where user_id='${account.id}';`);
  const { error } = await supabase.privileged.auth.admin.deleteUser(account.id);
  if (error) throw new Error('A conta fictícia requer remoção local.');
}

export function assertFixturesOnly(userId) {
  assert.match(userId, /^[a-f0-9-]{36}$/);
  assert.equal(sql(`select email like 'foundation-%@example.invalid' from auth.users where id='${userId}';`), 't');
}
