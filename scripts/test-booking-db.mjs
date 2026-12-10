import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { container } from './booking-db-test-target.mjs';

const database = process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database ?? '', /^icon_booking_test_[a-f0-9]{12}$/, 'Execute pela suíte npm run test:booking:db.');
const psql = ['-d', database, '-XqAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'];
const input = (sql) => '\\set VERBOSITY sqlstate\n' + sql;
const literal = (value) => "'" + value.replaceAll("'", "''") + "'";
const digest = (value = randomUUID()) => createHash('sha256').update(value).digest('hex');
const logged = new Set();

function execute(sql) {
  const result = spawnSync('docker', ['exec', '-i', container, 'psql', ...psql], {
    input: input(sql), encoding: 'utf8', timeout: 10000,
  });
  if (result.error) throw result.error;
  return { code: result.status, data: result.stdout.trim(), error: result.stderr.trim() };
}

function query(sql) {
  const result = execute(sql);
  assert.equal(result.code, 0, result.error);
  return result.data;
}

function reject(sql, state) {
  const result = execute(sql);
  assert.notEqual(result.code, 0);
  assert.match(result.error, new RegExp('ERROR:\\s+' + state));
}

function check(label, test) {
  assert.ok(!logged.has(label));
  test();
  logged.add(label);
  console.log('OK ' + label);
}

function startConnection(sql, name) {
  const child = spawn('docker', ['exec', '-i', '-e', 'PGAPPNAME=' + name, container, 'psql', ...psql]);
  let data = '';
  let error = '';
  child.stdout.on('data', (chunk) => { data += chunk; });
  child.stderr.on('data', (chunk) => { error += chunk; });
  const result = new Promise((resolve, fail) => {
    child.on('error', fail);
    child.on('close', (code) => resolve({ code, data: data.trim(), error: error.trim() }));
  });
  if (sql) child.stdin.end(input(sql));
  return { child, result, output: () => data };
}

async function until(predicate) {
  const end = Date.now() + 10000;
  while (!predicate()) {
    if (Date.now() > end) throw new Error('Não foi possível observar todas as conexões na barreira PostgreSQL.');
    await wait(50);
  }
}

async function race(queries) {
  const hold = startConnection(null, 'icon-v12-barrier');
  hold.child.stdin.write(input("begin; select pg_advisory_xact_lock(1212,1); select 'barrier-ready';\n"));
  await until(() => hold.output().includes('barrier-ready'));
  const name = 'icon-v12-' + randomUUID().slice(0, 12);
  const calls = queries.map((sql) => startConnection(sql, name).result);
  try {
    await until(() => Number(query(`select count(*) from pg_stat_activity
      where application_name = ${literal(name)} and wait_event_type = 'Lock' and wait_event = 'advisory';`)) === calls.length);
  } finally {
    hold.child.stdin.end('commit;\n');
    await hold.result;
  }
  return Promise.all(calls);
}

function availableSlot(slug, localHour, { adjacent = false, capacity = 1 } = {}) {
  const slot = query(`with service as (select booking.online_service(${literal(slug)}) as config), slots as (
      select s.* from service cross join lateral booking.available_slots(config, booking.test_clinic(),
        (now() at time zone 'America/Sao_Paulo')::date + 1, (now() at time zone 'America/Sao_Paulo')::date + 35, now()) s
    ) select jsonb_build_object('day', s.day, 'start', to_char(s.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
    from slots s where to_char(s.starts_at at time zone 'America/Sao_Paulo', 'HH24:MI') = ${literal(localHour)}
      and (not ${adjacent} or exists (select 1 from slots n where n.professional_id = s.professional_id
        and n.starts_at = s.ends_at and lower(n.occupied) = upper(s.occupied)))
    group by s.day, s.starts_at having count(distinct s.professional_id) >= ${capacity}
    order by s.starts_at limit 1;`);
  assert.ok(slot, 'A agenda fictícia não tem uma vaga na janela de teste.');
  return JSON.parse(slot);
}

function offset(slot, minutes) {
  const instant = new Date(Date.parse(slot.start) + minutes * 60000);
  return { day: slot.day, start: instant.toISOString().replace('.000', '') };
}

function request(slot, { slug = 'avaliacao-geral', key = digest(), body = digest('corpo-ficticio'), notice = 'v12-teste-1' } = {}) {
  return `booking_api.request_appointment(${literal(slug)}, ${literal(slot.day)}::date, ${literal(slot.start)}::timestamptz,
    'Contato de Teste', '+5510000000000', '', ${literal(notice)}, ${literal(key)}, ${literal(body)})`;
}

function asService(expression) {
  return query('set role service_role; select ' + expression + ';');
}

function counts() {
  return query(`select count(*) || ':' || (select count(*) from booking.patients)
    || ':' || (select count(*) from booking.appointment_events)
    || ':' || (select count(*) from booking.idempotency_keys) from booking.appointments;`)
    .split(':').map(Number);
}

function verifyDelta(before, delta) {
  assert.deepEqual(counts(), before.map((value) => value + delta));
}

function checkRace(results, success, failure = 'BK003') {
  assert.equal(results.filter(({ code }) => code === 0).length, success);
  for (const result of results.filter(({ code }) => code !== 0)) assert.match(result.error, new RegExp(failure));
}

const user = randomUUID();
const prof = '10000000-0000-4000-8000-000000000001';
const anotherProf = '10000000-0000-4000-8000-000000000002';
const identity = (aal = 'aal2') => `select set_config('request.jwt.claims', '${JSON.stringify({ sub: user, aal })}', true);`;
const adminFixture = `
  insert into auth.users (id, aud, role, email) values ('${user}', 'authenticated', 'authenticated', 'identidade@example.invalid');
  insert into booking.admin_users (user_id, role, active, permissions)
  values ('${user}', 'proprietario', true, array['agenda.status', 'agenda.blocks', 'agenda.reschedule', 'patients.anonymize']);
`;

assert.equal(query("select current_database() || ' ' || test_environment from booking.clinic_settings;"), database + ' true');

check('migrations, tabela privada, RLS, índices e restrição GiST', () => {
  assert.equal(query(`select count(*) from supabase_migrations.schema_migrations where version like '20261202%';`), '3');
  const protectedTables = [
    'admin_agenda_commands','admin_closed_attempts','admin_users','appointment_events','appointments','audit_logs',
    'clinic_settings','clinical_anamneses','clinical_commands','clinical_document_versions','clinical_documents',
    'clinical_record_versions','clinical_records','clinical_tooth_events','idempotency_keys','patient_registration_commands',
    'patients','professional_services','professionals','rate_limits','reception_journeys','schedule_blocks','services',
    'treatment_budget_versions','treatment_budgets','treatment_plan_items','treatment_plans','treatment_procedures',
    'waiting_list','working_hours',
  ];
  for (const table of protectedTables) {
    assert.equal(query(`select rowsecurity from pg_tables where schemaname='booking' and tablename=${literal(table)};`), 't', table);
  }
  assert.equal(query("select tablename from pg_tables where schemaname='booking' and not rowsecurity;"), '');
  assert.equal(query("select tablename from pg_policies where schemaname='booking';"), '');
  assert.equal(query(`select t.tablename || ':' || role || ':' || privilege from pg_tables t
    cross join unnest(array['anon','authenticated','service_role','public']) role
    cross join unnest(array['SELECT','UPDATE','INSERT','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) privilege
    where t.schemaname='booking' and has_table_privilege(role,format('%I.%I',t.schemaname,t.tablename),privilege);`), '');
  assert.equal(query("select count(*) from pg_tables where schemaname='booking_api';"), '0');
  assert.match(query("select pg_get_constraintdef(oid) from pg_constraint where conrelid='booking.appointments'::regclass and contype='x';"), /EXCLUDE USING gist.*occupied WITH &&/);
  assert.equal(query("select count(*) from pg_indexes where schemaname='booking' and indexname in ('working_hours_lookup','schedule_blocks_occupied','appointments_by_date','idempotency_keys_expiration');"), '4');
});

check('grants de anon e authenticated e políticas RLS efetivas', () => {
  for (const role of ['anon', 'authenticated']) {
    for (const sql of [
      'select * from booking.patients;', 'select * from booking.appointments;',
      'update booking.appointments set status=\'confirmado\';', 'select * from booking.audit_logs;',
      'select * from booking.appointment_events;', 'update booking.admin_users set active=true;',
      'update booking.clinic_settings set booking_enabled=true;', 'select booking_api.catalog();',
      "select booking_api.availability('avaliacao-geral',current_date,current_date,false);",
      "select booking_api.consume_rate_limit('requests',repeat('a',64));",
      "select booking.require_admin('agenda.status');",
    ]) reject('set role ' + role + '; ' + sql, '42501');
    assert.equal(query(`begin; grant usage on schema booking to ${role};
      grant select on booking.patients, booking.appointments, booking.audit_logs to ${role}; set role ${role};
      select (select count(*) from booking.patients)+(select count(*) from booking.appointments)+(select count(*) from booking.audit_logs);
      rollback;`), '0');
  }
  reject('set role service_role; select * from booking.patients;', '42501');
  reject("set role service_role; select booking.require_admin('agenda.status');", '42501');
  assert.equal(JSON.parse(asService('booking_api.catalog()')).motivos.length, 3);
});

check('fuso de São Paulo, antecedência, horizonte, pausa, feriado, bloqueio, duração e preparo', () => {
  const slots = JSON.parse(query(`set role service_role; set timezone='Asia/Tokyo';
    select booking_api.availability('clareamento-dental',
      (date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 14),
      (date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 14),false);`));
  assert.equal(slots[0].inicio, '10:45');
  assert.equal(slots[0].id.slice(11, 16), '13:45');
  assert.equal(slots[0].duracaoMinutos, 45);
  assert.equal(slots[0].padraoIntervaloMinutos, 30);
  assert.ok(slots.every(({ inicio }) => inicio < '12:00' || inicio >= '14:15'));
  assert.ok(slots.every(({ inicio }) => inicio !== '16:15'));
  assert.equal(asService(`booking_api.availability('avaliacao-geral',
    date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 15,
    date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 15,false)`), '[]');
  const blocked = JSON.parse(asService(`booking_api.availability('avaliacao-geral',
    date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 16,
    date_trunc('week', now() at time zone 'America/Sao_Paulo')::date + 16,false)`));
  assert.ok(blocked.every(({ inicio }) => inicio < '14:00' || inicio >= '16:00'));
  reject("set role service_role; select booking_api.availability('atendimento-inativo',current_date,current_date,false);", 'BK002');
  reject("set role service_role; select booking_api.availability('avaliacao-geral',current_date,current_date+300,false);", 'BK005');
  reject("set role service_role; select booking_api.availability('avaliacao-geral',current_date+70,current_date+70,false);", 'BK005');
  reject(`set role service_role; select ${request({
    day: query("select (now() at time zone 'America/Sao_Paulo')::date;"),
    start: query("select to_char(date_trunc('minute',now()) at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"');"),
  })};`, 'BK003');
});

check('dados mínimos, FKs e rollback depois do contato, pedido e evento', () => {
  const slot = availableSlot('avaliacao-geral', '09:00');
  const before = counts();
  reject(`begin; insert into booking.professional_services (professional_id, service_id)
    values ('${randomUUID()}','${randomUUID()}'); rollback;`, '23503');
  reject("insert into booking.patients (full_name, phone) values ('Nome de Teste','123');", '23514');
  reject(`set role service_role; select ${request(slot, { notice: 'aviso-incorreto' })};`, 'BK007');
  reject(`begin;
    create function booking.inject_failure() returns trigger language plpgsql as $$
      begin raise exception using errcode='BK099'; end $$;
    create trigger inject_failure after insert on booking.idempotency_keys
      for each row execute function booking.inject_failure();
    set role service_role; select ${request(slot)}; commit;`, 'BK099');
  verifyDelta(before, 0);
});

let before = counts();
const disputed = availableSlot('avaliacao-geral', '09:00', { adjacent: true });
console.log('Par contíguo no recurso fictício A, 30 min, sem preparo/finalização: ' + disputed.start + ' e ' + offset(disputed, 30).start);
const start = performance.now();
const contenders = await race(Array.from({ length: 20 }, () => 'set role service_role; select ' + request(disputed) + ';'));
checkRace(contenders, 1);
verifyDelta(before, 1);
const winningProtocol = JSON.parse(contenders.find(({ code }) => code === 0).data).protocolo;
console.log(`OK 20 conexões PostgreSQL simultâneas na barreira → 1 gravação, 19 conflitos, 0 órfãos (${Math.round(performance.now() - start)} ms com barreira)`);

check('sobreposição parcial, horários contíguos e telefone compartilhado', () => {
  reject('set role service_role; select ' + request(disputed) + ';', 'BK003');
  reject('set role service_role; select ' + request(offset(disputed, 15)) + ';', 'BK003');
  assert.match(JSON.parse(asService(request(offset(disputed, 30)))).protocolo, /^TST-[A-F0-9]{32}$/);
  assert.ok(Number(query("select count(*) from booking.patients where phone='+5510000000000';")) >= 3);
});

before = counts();
const idempotentSlot = availableSlot('avaliacao-geral', '14:00');
const key = digest();
const idempotentSQL = 'set role service_role; select ' + request(idempotentSlot, { key }) + ';';
const retries = await race(Array.from({ length: 20 }, () => idempotentSQL));
checkRace(retries, 20);
assert.equal(new Set(retries.map(({ data }) => data)).size, 1);
assert.equal(query(idempotentSQL), retries[0].data);
reject('set role service_role; select ' + request(idempotentSlot, { key, body: digest('mudou') }) + ';', 'BK004');
verifyDelta(before, 1);
console.log('OK 20 reenvios concorrentes + repetição sequencial após resposta descartada → um protocolo e uma gravação; corpo alterado rejeitado');

check('intervalo de preparo e finalização ocupa capacidade', () => {
  const long = availableSlot('clareamento-dental', '09:15');
  const receipt = JSON.parse(asService(request(long, { slug: 'clareamento-dental' })));
  assert.equal(query(`select extract(epoch from upper(occupied)-lower(occupied))::int
    from booking.appointments where protocol=${literal(receipt.protocolo)};`), '4500');
  assert.equal(query(`select extract(epoch from starts_at-lower(occupied))::int || ':' ||
    extract(epoch from upper(occupied)-ends_at)::int from booking.appointments where protocol=${literal(receipt.protocolo)};`), '900:900');
  reject('set role service_role; select ' + request(offset(long, 45)) + ';', 'BK003');
});

const shared = availableSlot('outros-cuidados', '15:30', { capacity: 2 });
before = counts();
const capacity = await race(Array.from({ length: 3 }, () => 'set role service_role; select ' + request(shared, { slug: 'outros-cuidados' }) + ';'));
checkRace(capacity, 2);
verifyDelta(before, 2);
assert.equal(query(`select count(distinct professional_id) from booking.appointments where starts_at=${literal(shared.start)};`), '2');
console.log('OK 3 conexões disputaram horário com dois profissionais compatíveis → 2 recursos distintos e 1 conflito');

check('MFA, escopo do papel, cancelamento, liberação e anonimização', () => {
  const original = `(select id from booking.appointments where protocol=${literal(winningProtocol)})`;
  const patient = `(select patient_id from booking.appointments where id=${original})`;
  reject(`begin; ${adminFixture} ${identity('aal1')} select booking.change_status(${original},'cancelado'); commit;`, '42501');
  reject(`begin; ${adminFixture} ${identity()} update booking.admin_users set active=false;
    select booking.change_status(${original},'cancelado'); commit;`, '42501');
  reject(`begin; ${adminFixture} ${identity()} update booking.admin_users set role='profissional', professional_id='${anotherProf}';
    select booking.change_status(${original},'cancelado'); commit;`, '42501');
  reject(`begin; ${adminFixture} ${identity()} select booking.anonymize_contact(${patient}); commit;`, 'BK008');
  const values = query(`begin; ${adminFixture} ${identity()}
    select booking.change_status(${original},'confirmado'); select booking.change_status(${original},'cancelado');
    select booking.anonymize_contact(${patient});
    select (full_name is null and phone is null and email is null and anonymized_at is not null)
      from booking.patients where id=${patient};
    select count(*) from booking.audit_logs where actor_id='${user}';
    set role service_role; select ${request(disputed)}; rollback;`).split('\n').filter(Boolean);
  assert.equal(values.at(-3), 't');
  assert.equal(values.at(-2), '3');
  assert.match(JSON.parse(values.at(-1)).protocolo, /^TST-/);
  reject(`update booking.appointments set starts_at=starts_at+interval '1 hour' where id=${original};`, 'BK008');
  reject(`update booking.appointments set status='concluido' where id=${original};`, 'BK008');
});

query(adminFixture);
try {
  const blockSlot = availableSlot('avaliacao-geral', '11:00');
  const untilBlock = offset(blockSlot, 30);
  const blockRace = await race([
    'set role service_role; select ' + request(blockSlot) + ';',
    `begin; ${identity()} select booking.add_block('${prof}',${literal(blockSlot.start)},${literal(untilBlock.start)},'folga'); commit;`,
  ]);
  checkRace(blockRace, 1);
  console.log('OK bloqueio administrativo × solicitação concorrentes → somente uma operação aceita');

  const original = `(select id from booking.appointments where protocol=${literal(winningProtocol)})`;
  const move = availableSlot('avaliacao-geral', '16:00');
  const moveRace = await race([
    `begin; ${identity()} select booking.reschedule(${original},'${prof}',${literal(move.day)},${literal(move.start)}); commit;`,
    'set role service_role; select ' + request(move) + ';',
  ]);
  checkRace(moveRace, 1);
  const moved = query(`select status from booking.appointments where id=${original};`);
  assert.equal(moved, moveRace[0].code === 0 ? 'remarcado' : 'solicitado');
  if (moved !== 'remarcado') {
    const alternative = availableSlot('avaliacao-geral', '16:15');
    query(`begin; ${identity()} select booking.reschedule(${original},'${prof}',${literal(alternative.day)},${literal(alternative.start)}); commit;`);
  }
  assert.equal(query(`select count(*) from booking.appointments where rescheduled_from=${original};`), '1');
  assert.equal(query(`select count(*) from booking.appointment_events where appointment_id=${original} and next_status='remarcado';`), '1');
  console.log('OK remarcação concorrente → capacidade transferida atomicamente e histórico preservado');
} finally {
  query(`begin; delete from booking.admin_users where user_id='${user}'; delete from auth.users where id='${user}'; commit;`);
}

check('limite persistente com bucket compartilhado e purga da janela', () => {
  const bucket = digest();
  const outcomes = query(`begin; set role service_role;
    select booking_api.consume_rate_limit('requests', '${bucket}') from generate_series(1,32);
    rollback;`).split('\n');
  assert.equal(outcomes.filter((value) => value === 't').length, 30);
  assert.equal(outcomes.filter((value) => value === 'f').length, 2);
  assert.equal(query(`begin; insert into booking.rate_limits(scope,subject_digest,window_start,attempts)
    values('requests','${bucket}',now()-interval '2 days',1);
    select booking.purge_expired_keys(); select count(*) from booking.rate_limits where subject_digest='${bucket}'; rollback;`).trim(), '0');
});

assert.equal(query(`select count(*) from booking.appointments a where a.status in ('solicitado','confirmado') and exists (
  select 1 from booking.appointments b where a.id<>b.id and a.professional_id=b.professional_id
    and b.status in ('solicitado','confirmado') and a.occupied && b.occupied);`), '0');
console.log('OK integridade final: nenhuma sobreposição entre pedidos ativos');
