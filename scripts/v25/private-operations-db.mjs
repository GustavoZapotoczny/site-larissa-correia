import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const container = 'icon-v25131-postgres';
const database = 'icon_private_test_' + randomUUID().slice(0, 8);
const quoted = value => `'${String(value).replaceAll("'", "''")}'`;
const json = value => quoted(JSON.stringify(value)) + '::jsonb';
const docker = (...args) => execFileSync('docker', ['exec', container, ...args], { stdio: 'pipe' });
function sql(input, expected, target = database) {
  const result = spawnSync('docker', ['exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres',
    '-d', target, '-v', 'ON_ERROR_STOP=1'], {
    input: '\\set VERBOSITY verbose\n' + input, encoding: 'utf8', timeout: 30000,
  });
  if (expected) {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`ERROR:\\s+${expected}\\b`));
  } else {
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  }
  return result.stdout.trim();
}

const operator = randomUUID();
const operatorSession = randomUUID();
const other = randomUUID();
const otherSession = randomUUID();
const clinic = randomUUID();
const professional = randomUUID();
const service = randomUUID();
const issuer = 'https://' + 'a'.repeat(20) + '.supabase.co/auth/v1';
const homologationIssuer = 'https://iqthqceiwjhxgdhbbroi.supabase.co/auth/v1';
const now = () => Math.floor(Date.now() / 1000);
const token = (claims = {}) => `set request.jwt.claims=${quoted(JSON.stringify({
  sub: operator, session_id: operatorSession, role: 'authenticated', iss: issuer, aal: 'aal2',
  amr: [{ method: 'totp', timestamp: now() }], ...claims,
}))}; set role authenticated; `;
const asOperator = (statement, claims, expected) => sql(token(claims) + statement, expected);
const context = (claims = {}) => asOperator('select booking_api.admin_context()', claims);
const read = (fn, args) => JSON.parse(asOperator(`select booking_api.${fn}(${args})`));
const write = (data, key = randomUUID(), expected) => asOperator(
  `select booking_api.admin_agenda_command(${quoted(key)},${json(data)})`, {}, expected);

function verifyRestore() {
  const restored = database + '_restored';
  const dump = docker('pg_dump', '-U', 'postgres', '-Fc', database);
  docker('createdb', '-U', 'postgres', '-T', 'template0', restored);
  try {
    execFileSync('docker', ['exec', '-i', container, 'pg_restore', '-U', 'postgres', '-d', restored,
      '--single-transaction', '--exit-on-error'], { input: dump, stdio: 'pipe', timeout: 30000 });
    sql('update booking.private_operations set enabled=false', undefined, restored);
    assert.equal(sql(token() + 'select booking_api.admin_context()', undefined, restored), '');
    for (const table of ['patients', 'appointments', 'reception_journeys', 'audit_logs']) {
      const count = `select count(*) from booking.${table}`;
      assert.equal(sql(count, undefined, restored), sql(count));
    }
    assert.equal(sql("select relrowsecurity from pg_class where oid='booking.private_operations'::regclass", undefined, restored), 't');
    sql('set role authenticated; select booking_api.catalog()', '42501', restored);
    sql('update booking.clinic_settings set booking_enabled=true', '23514', restored);
  } finally {
    docker('dropdb', '-U', 'postgres', '--if-exists', restored);
  }
}

function run() {
  const bootstrap = readFileSync('scripts/test-booking-db-isolated.mjs', 'utf8').split('const bootstrap = `')[1].split('`;')[0];
  const migrations = readdirSync('supabase/migrations').filter(name => /^\d{14}_.+\.sql$/.test(name)).sort();
  assert.equal(migrations.length, 30);
  sql(bootstrap + '\nalter table auth.users add column is_anonymous boolean not null default false;\n'
    + migrations.map(name => readFileSync('supabase/migrations/' + name, 'utf8')
      + `\ninsert into supabase_migrations.schema_migrations values (${quoted(name.slice(0, 14))});\n`).join(''));
  const installation = readFileSync('supabase/preparation/20261218000100_icon_private_operations.sql', 'utf8');
  sql(`insert into auth.users(id) values (${quoted(other)})`);
  sql(installation, 'P0001');
  assert.equal(sql("select to_regclass('booking.private_operations') is null"), 't');
  sql(`delete from auth.users where id=${quoted(other)}`);
  sql(installation);
  assert.equal(sql('select count(*) from booking.private_operations'), '0');
  assert.equal(sql('select count(*) from supabase_migrations.schema_migrations'), '30');

  const permissions = ['admin.access', 'agenda.read', 'agenda.create', 'agenda.reschedule', 'reception.read',
    'reception.arrive', 'reception.start', 'reception.finish', 'reception.leave', 'patients.read', 'patients.write', 'patients.link'];
  sql(`insert into auth.users(id,email,email_confirmed_at) values
    (${quoted(operator)},'operadora@example.invalid',now()),(${quoted(other)},'segundo@example.invalid',now());
    insert into auth.sessions(id,user_id) values (${quoted(operatorSession)},${quoted(operator)}),(${quoted(otherSession)},${quoted(other)});
    insert into booking.clinic_settings(id,display_name,minimum_notice_minutes,maximum_days,slot_step_minutes,privacy_notice_version,idempotency_hours)
      values (${quoted(clinic)},'Clínica fictícia',0,60,15,'ensaio',24);
    insert into booking.professionals(id,display_name,active) values (${quoted(professional)},'Profissional fictícia',true);
    insert into booking.admin_users(user_id,role,professional_id,active,permissions)
      values (${quoted(operator)},'recepcao',${quoted(professional)},true,array[${permissions.map(quoted).join(',')}]),
      (${quoted(other)},'recepcao',${quoted(professional)},true,array['admin.access','agenda.read']);
    insert into booking.services(id,slug,display_name,duration_minutes,active,online)
      values (${quoted(service)},'consulta','Consulta fictícia',30,true,false);
    insert into booking.professional_services values (${quoted(professional)},${quoted(service)});
    insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
      select ${quoted(professional)},d,time '09:00',time '13:00',daterange(current_date-1,null,'[)'),true
      from generate_series(0,6) d;`);
  const configure = value => sql(`insert into booking.private_operations(clinic_id,operator_id,professional_id,issuer)
    values (${quoted(clinic)},${quoted(operator)},${quoted(professional)},${quoted(value)})`, value === issuer ? undefined : '23514');
  configure(homologationIssuer);
  configure(issuer);
  assert.equal(context(), '');
  sql('update booking.private_operations set enabled=true');
  assert.equal(JSON.parse(context({ aal: 'aal1', amr: [] })).estado, 'mfa');
  asOperator("select booking_api.admin_operational_read('reception')", { aal: 'aal1' }, '42501');
  const profile = JSON.parse(context());
  assert.equal(profile.perfil, 'recepcao');
  assert.equal(profile.profissionalId, null);
  assert.deepEqual(profile.permissoes, permissions.slice(1));
  for (const claims of [
    { sub: other, session_id: otherSession }, { session_id: otherSession },
    { iss: homologationIssuer }, { aal: 'aal2', amr: [] }, { amr: {} },
    { amr: [{ method: 'totp', timestamp: now() - 3601 }] },
    { amr: [{ method: 'password', timestamp: now() }] },
  ]) assert.equal(context(claims), '');

  for (const flag of ['test_environment', 'booking_enabled']) {
    sql(`update booking.clinic_settings set ${flag}=true`, '23514');
  }
  const extraStaff = sql("insert into booking.professionals(display_name) values ('Recurso fictício extra') returning id");
  assert.equal(context(), '');
  sql(`delete from booking.professionals where id=${quoted(extraStaff)}`);
  const exposed = sql(`select count(*) from pg_proc where pronamespace='booking_api'::regnamespace
    and has_function_privilege('authenticated',oid,'EXECUTE')`);
  assert.equal(exposed, '11');
  for (const role of ['anon','authenticated','service_role']) {
    sql(`set role ${role}; select * from booking.patients`, '42501');
    sql(`set role ${role}; select booking_api.catalog()`, '42501');
    sql(`set role ${role}; select booking_api.portal_gate()`, '42501');
    sql(`set role ${role}; select * from booking.private_operations`, '42501');
  }
  for (const statement of [
    "select booking_api.admin_finance_query('{}')", "select booking_api.admin_documents_list('{}')",
    "select booking_api.admin_operational_read('requests')", "select booking_api.admin_operational_read('waiting')",
    'select booking_api.admin_clinical_list(null)',
  ]) asOperator(statement, {}, '42501');

  const registration = { name: 'Paciente Sintético', birthDate: '1990-01-10', phone: '+5510000000131',
    email: 'paciente@example.invalid', contactPreference: 'none', active: true };
  const key = randomUUID();
  const save = () => read('admin_patient_save', `${quoted(key)},${json(registration)}`);
  const patient = save();
  assert.equal(patient.state, 'saved');
  assert.deepEqual(save(), patient);
  assert.equal(read('admin_patient_profile', quoted(patient.id)).name, registration.name);

  const tomorrow = sql("select (now() at time zone 'America/Sao_Paulo')::date + 1");
  const times = read('admin_agenda_availability', [service, professional, tomorrow].map(quoted).join(','));
  assert.ok(times.length >= 3);
  const booking = { op: 'create', professionalId: professional, serviceId: service, date: tomorrow, time: times[0] };
  sql("update booking.admin_users set permissions=array_remove(permissions,'patients.write')");
  write({ ...booking, name: registration.name, phone: registration.phone }, undefined, '42501');
  const appointment = JSON.parse(write({ ...booking, patientId: patient.id }));
  assert.equal(appointment.status, 'confirmado');
  const version = sql(`select updated_at from booking.appointments where id=${quoted(appointment.id)}`);
  const moveKey = randomUUID();
  const move = { op: 'move', id: appointment.id, professionalId: professional, date: tomorrow, time: times[2], version };
  const moved = JSON.parse(write(move, moveKey));
  assert.equal(moved.id, appointment.id);
  assert.deepEqual(JSON.parse(write(move, moveKey)), moved);
  write(move, undefined, 'BK010');
  assert.equal(read('admin_agenda_recover', [moveKey, 'move', new Date().toISOString()].map(quoted).join(',')).state, 'committed');

  // A chegada é restrita ao dia da consulta. Fixture do dia evita depender do horário do ensaio.
  const today = sql("select (now() at time zone 'America/Sao_Paulo')::date");
  const receptionId = sql(`insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
    select ${quoted(patient.id)},${quoted(professional)},${quoted(service)},a,a+interval '30 minutes',
      tstzrange(a,a+interval '30 minutes','[)'),booking.test_protocol(),'seed-teste','ensaio'
    from (select (${quoted(today)}::date+time '08:00') at time zone 'America/Sao_Paulo' as a) t returning id`);
  sql(`update booking.appointments set status='confirmado' where id=${quoted(receptionId)}`);
  const reception = () => read('admin_operational_read', `'reception',${json({from: today})}`)
    .rows.find(row => row.id === receptionId);
  for (const [op, status] of [['arrive','recepcao'], ['start','atendimento'], ['finish','concluido'], ['depart','concluido']]) {
    assert.equal(JSON.parse(write({op, id: receptionId, version: reception().version})).status, status);
  }
  assert.ok(reception().journey.departure);
  assert.deepEqual(read('admin_operational_history', `'reception',${quoted(receptionId)}`).map(row => row.operation),
    ['depart','finish','start','arrive']);
  assert.equal(asOperator('select booking_api.admin_register_access()'), 't');
  assert.equal(sql(`select count(*) from booking.audit_logs where actor_id=${quoted(operator)}`), '8');
  sql(`delete from auth.sessions where id=${quoted(operatorSession)}`);
  assert.equal(context(), '');
  verifyRestore();
  console.log('OK PostgreSQL descartável: cadastro, consulta, remarcação, recuperação, recepção, auditoria, bloqueios e restore do recorte privado.');
}

docker('createdb', '-U', 'postgres', '-T', 'template0', database);
try {
  run();
} finally {
  docker('dropdb', '-U', 'postgres', '--if-exists', database);
}
