import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { container } from './booking-db-test-target.mjs';

const database = 'icon_booking_test_' + randomBytes(6).toString('hex');
const bootstrap = `
create schema auth;
create table auth.users(id uuid primary key, aud text, role text, email text, email_confirmed_at timestamptz, banned_until timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid not null references auth.users(id), not_after timestamptz, created_at timestamptz not null default clock_timestamp());
create function auth.jwt() returns jsonb language sql stable set search_path = '' as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb
$$;
create function auth.uid() returns uuid language sql stable set search_path = '' as $$
  select (auth.jwt()->>'sub')::uuid
$$;
create schema supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key);
`;

function run(program, args, options = {}) {
  const result = spawnSync(program, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, program + ' terminou com código ' + result.status);
}

function sql(input) {
  run('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-d', database, '-Xq', '-v', 'ON_ERROR_STOP=1'], {
    input, stdio: ['pipe', 'inherit', 'inherit'],
  });
}

const suites = new Map([
  ['--agenda', ['test-admin-agenda-db.mjs', '20261204172202']],
  ['--reception', ['test-admin-reception-db.mjs', '20261207142422']],
  ['--patients', ['test-admin-patients-db.mjs', '20261208150000']],
  ['--clinical', ['test-admin-clinical-db.mjs', '20261208170000']],
  ['--documents', ['test-admin-clinical-db.mjs', '20261208180000']],
  ['--treatment', ['test-admin-clinical-db.mjs', '20261208190000']],
  ['--finance', ['test-admin-clinical-db.mjs', '20261209000100']],
  ['--controller', ['test-admin-controller-db.mjs', '20261209000200']],
  ['--inventory', ['test-admin-inventory-db.mjs', '20261209000300']],
  ['--lab', ['test-admin-lab-db.mjs', '20261209000400']],
  ['--crm', ['test-admin-crm-db.mjs', '20261209000500']],
  ['--bi', ['test-admin-bi-db.mjs', '20261210000100']],
  ['--portal', ['test-patient-portal-db.mjs', '20261210000200']],
  ['--intelligence', ['test-intelligence-db.mjs', '20261210000300']],
]);
const flags = process.argv.slice(2);
const selected = flags.filter((flag) => suites.has(flag));
assert.ok(flags.every((flag) => flag === '--with-history' || suites.has(flag)), 'Opção de teste SQL desconhecida.');
assert.equal(new Set(flags).size, flags.length, 'Use cada opção de teste SQL uma vez.');
assert.ok(selected.length <= 1, 'Selecione uma suíte SQL por execução.');
const suite = selected[0];
const [script, firstMigration] = suites.get(suite) ?? ['test-booking-db.mjs'];
const withHistory = flags.includes('--with-history');
const finance = suite === '--finance';
const treatment = finance || suite === '--treatment';
const documents = treatment || suite === '--documents';
const clinical = documents || suite === '--clinical';

run('docker', ['exec', container, 'createdb', '-U', 'postgres', '-T', 'template0', database]);
try {
  const migrations = readdirSync('supabase/migrations').filter((name) => /^\d{14}_.+\.sql$/.test(name)).sort();
  const existingHistory = withHistory && firstMigration;
  if (firstMigration) assert.ok(migrations.some((name) => name.startsWith(firstMigration + '_')), 'Migration inicial da suíte ausente.');
  const baseline = existingHistory ? migrations.filter((name) => name.slice(0, 14) < firstMigration) : migrations;
  const statements = (names) => names.map((name) => readFileSync('supabase/migrations/' + name, 'utf8') +
    "\ninsert into supabase_migrations.schema_migrations values ('" + name.slice(0, 14) + "');\n").join('');
  sql(bootstrap + statements(baseline) + readFileSync('supabase/seed.sql', 'utf8'));
  if (withHistory) {
    sql(`set timezone='America/Sao_Paulo';
      do $$
      declare status text;
      begin
      with next_slot as (
        select * from booking.available_slots(booking.online_service('avaliacao-geral'), booking.test_clinic(),
          current_date+1,current_date+35,now())
        where starts_at::time='09:30' order by starts_at limit 1
      ) select booking_api.request_appointment('avaliacao-geral',day,starts_at,'Pessoa Sintética','+5510000000000','',
        'v12-teste-1',repeat('a',64),repeat('b',64))->>'estado' into status from next_slot;
      if status is distinct from 'solicitado' then
        raise exception 'A consulta sintética preexistente não foi registrada.';
      end if;
      end;
      $$;`);
  }
  if (existingHistory) {
    if (clinical) sql(`insert into auth.users(id) values('50000000-0000-4000-8000-000000000001');
      insert into booking.admin_users(user_id,role,active,permissions)
        values('50000000-0000-4000-8000-000000000001','proprietario',true,array['admin.access','agenda.read']);
      create table public.clinical_before as
      select 'patient' as kind,id,to_jsonb(p) as data from booking.patients p
      union all select 'appointment',id,to_jsonb(a) from booking.appointments a
      union all select 'grant',user_id,to_jsonb(u) from booking.admin_users u;`);
    sql(statements(migrations.slice(baseline.length)));
    console.log('Migrations administrativas aplicadas sobre solicitações históricas, com preenchimento dos IDs lógicos.');
  }
  console.log('Base isolada ' + (withHistory ? 'com ocupação sintética preexistente.' : 'com seed original.'));
  run(process.execPath, ['scripts/' + script], { env: {
    ...process.env, BOOKING_DB_TEST_DATABASE: database, ICON_TEST_DOCUMENTS: documents ? 'true' : 'false',
    ICON_TEST_TREATMENT: treatment ? 'true' : 'false', ICON_TEST_FINANCE: finance ? 'true' : 'false',
  } });
} finally {
  run('docker', ['exec', container, 'dropdb', '-U', 'postgres', '--if-exists', database]);
}
