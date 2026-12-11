import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseEnv } from 'node:util';

const rounds = {
  v252: {
    a: { project: 'icon-v2511-homologacao', api: 54821, db: 54822, shadow: 54820, host: '127.0.0.1', port: 3611 },
    b: { project: 'icon-v2512-homologacao', api: 54921, db: 54922, shadow: 54920, host: 'localhost', port: 3612 },
  },
  v254: {
    a: { project: 'icon-v2541-homologacao', api: 54831, db: 54832, shadow: 54830, host: '127.0.0.1', port: 3631 },
    b: { project: 'icon-v2542-homologacao', api: 54931, db: 54932, shadow: 54930, host: 'localhost', port: 3632 },
  },
  v255: {
    a: { project: 'icon-v2551-homologacao', api: 54631, db: 54632, shadow: 54630, host: '127.0.0.1', port: 3641 },
    b: { project: 'icon-v2552-homologacao', api: 54731, db: 54732, shadow: 54730, host: 'localhost', port: 3642 },
    c: { project: 'icon-v2553-homologacao', api: 54531, db: 54532, shadow: 54530, host: '127.0.0.1', port: 3643 },
  },
  v258: {
    a: { project: 'icon-v2581-homologacao', api: 54411, db: 54412, shadow: 54410, host: '127.0.0.1', port: 3661 },
    b: { project: 'icon-v2582-homologacao', api: 54421, db: 54422, shadow: 54420, host: 'localhost', port: 3662 },
    c: { project: 'icon-v2583-homologacao', api: 54431, db: 54432, shadow: 54430, host: '127.0.0.1', port: 3663 },
  },
  v259: {
    a: { project: 'icon-v2591-homologacao', api: 54451, db: 54452, shadow: 54450, host: '127.0.0.1', port: 3671 },
    private: { project: 'icon-v2592-homologacao', api: 54461, db: 54462, shadow: 54460, host: '127.0.0.1', port: 3674 },
    c: { project: 'icon-v2593-homologacao', api: 54471, db: 54472, shadow: 54470, host: '127.0.0.1', port: 3675 },
  },
};
const options = rounds[process.env.ICON_CLINIC_ROUND ?? 'v252'];
assert.ok(options,'Rodada descartável não reconhecida.');
const [label, resumeFlag, resumeFolder, ...extra] = process.argv.slice(2);
assert.ok(Object.hasOwn(options, label ?? '') && !extra.length
  && (!resumeFlag || (resumeFlag === '--resume' && typeof resumeFolder === 'string')), 'Escolha uma clínica fictícia da rodada.');
assert.ok(process.env.APP_ENV !== 'production' && process.env.NODE_ENV !== 'production');
const profile = options[label];
const privateEdition = label === 'private';
if (resumeFolder) assert.ok(resumeFolder.startsWith(join(tmpdir(), `icon-clinic-${label}-`)) && resolve(resumeFolder) === resumeFolder);
const folder = resumeFolder ?? mkdtempSync(join(tmpdir(), `icon-clinic-${label}-`));
const configDir = join(folder, 'supabase');
const network = `${profile.project}-loopback`;
const container = `supabase_db_${profile.project}`;
const statusPath = join(folder, 'status.env');
const origin = `http://${profile.host}:${profile.port}`;
const clinicName = `Clínica Fictícia ${label.toUpperCase()}`;
const dockerOptions = ['--host=unix:///var/run/docker.sock'];
const cli = resolve('node_modules/supabase/dist/supabase.js');
const runtime = { ...process.env, DOCKER_HOST: 'unix:///var/run/docker.sock', DOCKER_CONTEXT: '', SUPABASE_HOME: join(folder, 'cli') };

function run(command, args, step, input) {
  const result = spawnSync(command, args, { env: runtime, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    input, timeout: 240_000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    writeFileSync(join(folder, `${step}.log`), (result.stdout ?? '') + (result.stderr ?? ''), { mode: 0o600 });
    throw new Error(`Falha em ${step}. Verifique o diagnóstico privado em ${folder}.`);
  }
  return result.stdout.trim();
}

process.umask(0o077);
const cliArgs = ['--workdir', folder, '--network-id', network];
const configPath = join(configDir, 'config.jsonc');
if (!resumeFolder) {
  mkdirSync(configDir);
  const config = JSON.parse(readFileSync('supabase/config.jsonc', 'utf8'));
  config.project_id = profile.project;
  config.api.port = profile.api;
  config.db.port = profile.db;
  config.db.shadow_port = profile.shadow;
  config.auth.site_url = origin;
  config.auth.jwt_issuer = `http://127.0.0.1:${profile.api}/auth/v1`;
  config.auth.jwt_secret = randomBytes(48).toString('hex');
  config.auth.publishable_key = 'sb_publishable_' + randomBytes(24).toString('base64url');
  config.auth.secret_key = 'sb_secret_' + randomBytes(24).toString('base64url');
  config.auth.signing_keys_path = './signing-keys.json';
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const signingKey = { ...privateKey.export({ format: 'jwk' }), kid: randomUUID(), alg: 'ES256', use: 'sig', key_ops: ['sign', 'verify'] };
  writeFileSync(join(configDir, 'signing-keys.json'), JSON.stringify([signingKey]), { mode: 0o600 });
  writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
  cpSync('supabase/migrations', join(configDir, 'migrations'), { recursive: true });
  cpSync('supabase/seed.sql', join(configDir, 'seed.sql'));
  const volumes = run('docker', [...dockerOptions, 'volume', 'ls', '--format', '{{.Name}}'], 'volumes');
  assert.ok(!volumes.includes(profile.project), 'Uma base com esse identificador já existe. Preserve seu volume e use a configuração original.');
  run('docker', [...dockerOptions, 'network', 'create', '--driver', 'bridge', '--opt',
    'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', network], 'rede');
}
const config = JSON.parse(readFileSync(configPath, 'utf8'));
assert.ok(config.project_id === profile.project && config.api.port === profile.api && config.auth.site_url === origin
  && config.auth.signing_keys_path === './signing-keys.json');
try {
  if (!resumeFolder) run(process.execPath, [cli, 'start', ...cliArgs, '--ignore-health-check'], 'supabase-start');
  for (const [kind, port] of [['kong', '8000/tcp'], ['db', '5432/tcp']]) {
    const bindings = run('docker', [...dockerOptions, 'port', `supabase_${kind}_${profile.project}`, port], 'portas');
    if (!bindings || !bindings.split('\n').every((binding) => /^127\.0\.0\.1:\d+$/.test(binding))) {
      throw new Error('Os serviços precisam estar vinculados exclusivamente a 127.0.0.1.');
    }
  }
} catch (error) {
  run(process.execPath, [cli, 'stop', ...cliArgs, '--project-id', profile.project], 'supabase-stop');
  throw error;
}

const rawStatus = run(process.execPath, [cli, 'status', ...cliArgs, '-o', 'env'], 'status');
const status = parseEnv(rawStatus);
assert.equal(status.API_URL, `http://127.0.0.1:${profile.api}`);
assert.ok(status.PUBLISHABLE_KEY === config.auth.publishable_key && status.SECRET_KEY === config.auth.secret_key,
  'O gateway precisa usar as chaves exclusivas do projeto.');
assert.ok(status.JWT_SECRET === config.auth.jwt_secret, 'A assinatura JWT precisa ser exclusiva do projeto.');
const databasePassword = randomBytes(32).toString('hex');
const clinic = run('docker', [...dockerOptions, 'exec', '-i', container, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-XqAt', '-v', 'ON_ERROR_STOP=1'],
  'identidade', `set log_statement=none;
    set log_min_error_statement=panic;
    begin;
    do $$ begin
      if exists(select 1 from auth.users) then raise exception 'A base de provisionamento já possui contas.'; end if;
    end $$;
    update booking.clinic_settings set display_name='${clinicName}' where test_environment returning id;
    alter role postgres password '${databasePassword}';
    commit;`);
assert.match(clinic, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
const database = new URL(status.DB_URL);
database.password = databasePassword;
const newStatus = rawStatus.replace(/^DB_URL=.*$/m, `DB_URL="${database}"`);
writeFileSync(statusPath, newStatus + '\n', { mode: 0o600 });

Object.assign(process.env, { DOCKER_HOST: runtime.DOCKER_HOST, DOCKER_CONTEXT: '', SUPABASE_STATUS_ENV: statusPath,
  ICON_QA_DB_CONTAINER: container, ICON_QA_API_PORT: String(profile.api) });
const { localSupabase, makeAccount, privateEditionGrants, profA, sql } = await import('./admin-local-fixtures.mjs');
assert.equal(sql('select count(*) from auth.users'), '0');
assert.equal(sql("select count(*) from supabase_migrations.schema_migrations where version='20261210000400'"), '1');
if (privateEdition) {
  const grants = (permissions) => permissions.map((permission) => "'" + permission + "'").join(',');
  sql(`begin;
    alter table booking.admin_users add constraint private_edition_grants check (
      (role='proprietario' and professional_id is null and permissions <@ array[${grants(privateEditionGrants.owner)}])
      or (role='profissional' and professional_id is not distinct from '${profA}'::uuid
        and permissions <@ array[${grants(privateEditionGrants.dentist)}])
    );
    create unique index private_edition_active_roles on booking.admin_users(role) where active;
    alter table booking.portal_members add constraint private_edition_portal_disabled check (false);
    commit;`);
}
const auth = localSupabase();
const owner = await makeAccount(auth, privateEdition ? 'private-owner' : 'administrador');
writeFileSync(join(folder, 'conta.json'), JSON.stringify(owner), { mode: 0o600 });
if (privateEdition) {
  const dentist = await makeAccount(auth, 'private-dentist');
  writeFileSync(join(folder, 'dentista.json'), JSON.stringify(dentist), { mode: 0o600 });
}
const appEnv = { ...profile, label, origin, clinic, folder, container, network, statusPath, BOOKING_HMAC_SECRET: randomBytes(32).toString('hex') };
writeFileSync(join(folder, 'clinic.json'), JSON.stringify(appEnv), { mode: 0o600 });
writeFileSync(join(folder, 'app.env'), [
  `ICON_CLINIC_ID=${clinic}`, `ICON_TEST_HOST=${profile.host}`, `SUPABASE_STATUS_ENV=${statusPath}`,
  `BOOKING_HMAC_SECRET=${appEnv.BOOKING_HMAC_SECRET}`,
  ...(privateEdition ? ['ICON_PRIVATE_EDITION=true'] : []),
].join('\n') + '\n', { mode: 0o600 });
console.log(JSON.stringify({ clinic: label, origin, folder, bindings: '127.0.0.1' }));
