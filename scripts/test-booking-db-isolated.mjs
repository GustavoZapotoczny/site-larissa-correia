import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const container = 'supabase_db_icon-smile-clinic-v12';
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

const withHistory = process.argv.includes('--with-history');
const reception = process.argv.includes('--reception');
const finance = process.argv.includes('--finance');
const controller = process.argv.includes('--controller');
const inventory = process.argv.includes('--inventory');
const intelligence = process.argv.includes('--intelligence');
const portal = process.argv.includes('--portal');
const bi = process.argv.includes('--bi');
const crm = process.argv.includes('--crm');
const lab = process.argv.includes('--lab');
const treatment = finance || process.argv.includes('--treatment');
const documents = treatment || process.argv.includes('--documents');
const clinical = documents || process.argv.includes('--clinical');
const patients = process.argv.includes('--patients');
run('docker', ['exec', container, 'createdb', '-U', 'postgres', '-T', 'template0', database]);
try {
  const migrations = readdirSync('supabase/migrations').filter((name) => /^\d{14}_.+\.sql$/.test(name)).sort();
  const existingHistory = withHistory && (intelligence || portal || bi || crm || lab || inventory || controller || clinical || patients || reception || process.argv.includes('--agenda'));
  const agendaStart = intelligence ? '20261210000300' : portal ? '20261210000200' : bi ? '20261210000100' : crm ? '20261209000500' : lab ? '20261209000400' : inventory ? '20261209000300' : controller ? '20261209000200' : finance ? '20261209000100' : treatment ? '20261208190000' : documents ? '20261208180000' : clinical ? '20261208170000' : patients ? '20261208150000' : reception ? '20261207142422' : '20261204172202';
  const baseline = existingHistory ? migrations.filter((name) => name.slice(0, 14) < agendaStart) : migrations;
  const statements = (names) => names.map((name) => readFileSync('supabase/migrations/' + name, 'utf8') +
    "\ninsert into supabase_migrations.schema_migrations values ('" + name.slice(0, 14) + "');\n").join('');
  sql(bootstrap + statements(baseline) + readFileSync('supabase/seed.sql', 'utf8'));
  if (withHistory) {
    sql(`set timezone='America/Sao_Paulo';
      with next_slot as (
        select * from booking.available_slots(booking.online_service('avaliacao-geral'), booking.test_clinic(),
          current_date+1,current_date+35,now())
        where starts_at::time='09:30' order by starts_at limit 1
      ) select booking_api.request_appointment('avaliacao-geral',day,starts_at,'Pessoa Sintética','+5510000000000','',
        'v12-teste-1',repeat('a',64),repeat('b',64))->>'estado' from next_slot;`);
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
  run(process.execPath, [intelligence ? 'scripts/test-intelligence-db.mjs' : portal ? 'scripts/test-patient-portal-db.mjs' : bi ? 'scripts/test-admin-bi-db.mjs' : crm ? 'scripts/test-admin-crm-db.mjs' : lab ? 'scripts/test-admin-lab-db.mjs' : inventory ? 'scripts/test-admin-inventory-db.mjs' : controller ? 'scripts/test-admin-controller-db.mjs' : clinical ? 'scripts/test-admin-clinical-db.mjs' : patients ? 'scripts/test-admin-patients-db.mjs' : reception ? 'scripts/test-admin-reception-db.mjs' : process.argv.includes('--agenda') ? 'scripts/test-admin-agenda-db.mjs' : 'scripts/test-booking-db.mjs'], { env: { ...process.env, BOOKING_DB_TEST_DATABASE: database, ICON_TEST_DOCUMENTS: documents ? 'true' : 'false', ICON_TEST_TREATMENT:treatment ? 'true' : 'false', ICON_TEST_FINANCE:finance ? 'true' : 'false' } });
} finally {
  run('docker', ['exec', container, 'dropdb', '-U', 'postgres', '--if-exists', database]);
}
