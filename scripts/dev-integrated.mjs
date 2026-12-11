import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { adminConfig } from '../src/lib/admin/config.ts';
import { bookingMode } from '../src/lib/agendamento/server/config.ts';

const cli = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
const next = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const secretPath = fileURLToPath(new URL('../supabase/.temp/icon-booking-hmac', import.meta.url));
const args = process.argv.slice(2);
const port = args.length === 0 ? '3560' : args.length === 2 && args[0] === '--port' ? args[1] : '';
const siteHost = process.env.ICON_TEST_HOST ?? '127.0.0.1';
const expectedClinic = process.env.ICON_CLINIC_ID;
const privateEdition = process.env.ICON_PRIVATE_EDITION === 'true';

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  stop('Use npm run dev:integrated -- --port 3560 ou uma porta local válida.');
}
if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') {
  stop('O modo integrado só pode ser iniciado em um ambiente de desenvolvimento local.');
}
if (!['127.0.0.1', 'localhost'].includes(siteHost)) stop('A origem do modo integrado precisa usar o loopback.');
if (privateEdition && !expectedClinic) stop('A edição privada precisa do identificador da clínica fictícia.');
if (expectedClinic !== undefined && (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(expectedClinic)
  || !process.env.SUPABASE_STATUS_ENV || !process.env.BOOKING_HMAC_SECRET)) {
  stop('Uma clínica identificada precisa de UUID local, status privado e segredo de agendamento próprios.');
}

function status() {
  if (process.env.SUPABASE_STATUS_ENV) {
    try { return parseEnv(readFileSync(process.env.SUPABASE_STATUS_ENV, 'utf8')); }
    catch { stop('O arquivo privado indicado por SUPABASE_STATUS_ENV está indisponível.'); }
  }
  const result = spawnSync(process.execPath, [cli, 'status', '-o', 'env'], { encoding: 'utf8', timeout: 10000 });
  if (result.status !== 0) stop('Inicie o Supabase local com npx supabase start e tente novamente.');
  return parseEnv(result.stdout);
}

function localSecret() {
  if (process.env.BOOKING_HMAC_SECRET) return process.env.BOOKING_HMAC_SECRET;
  mkdirSync(new URL('../supabase/.temp/', import.meta.url), { recursive: true, mode: 0o700 });
  try { writeFileSync(secretPath, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') stop('O arquivo local que protege as solicitações está indisponível.'); }
  return readFileSync(secretPath, 'utf8').trim();
}

try {
  await new Promise((resolve, reject) => {
    const portCheck = createServer();
    portCheck.once('error', reject);
    portCheck.listen(Number(port), '127.0.0.1', () => portCheck.close(resolve));
  });
} catch {
  stop('A porta ' + port + ' já está em uso ou não pode ser aberta.');
}

const local = status();
const origin = `http://${siteHost}:${port}`;
const settings = {
  NODE_ENV: 'development', APP_ENV: 'test', NEXT_PUBLIC_SITE_URL: origin, ADMIN_TEST_ENABLED: 'true',
  PATIENT_TEST_ENABLED: privateEdition ? 'false' : 'true',
  BOOKING_TEST_ENABLED: 'true', BOOKING_DEMO_ENABLED: 'false', SUPABASE_URL: local.API_URL ?? '',
  SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY ?? '', SUPABASE_SECRET_KEY: local.SECRET_KEY ?? '',
  SUPABASE_SERVICE_ROLE_KEY: local.SECRET_KEY ? '' : local.SERVICE_ROLE_KEY ?? '', BOOKING_HMAC_SECRET: localSecret(),
};
Object.assign(process.env, settings);
const booking = bookingMode();
const admin = adminConfig();
if (booking.kind !== 'teste' || !admin || admin.url !== booking.config.supabaseUrl || admin.origin !== origin) {
  stop('O Supabase e as chaves precisam pertencer à mesma instância local. Confira o status do Supabase.');
}
try {
  const { supabaseUrl, supabaseKey } = booking.config;
  const response = await fetch(supabaseUrl + '/rest/v1/rpc/catalog', {
    method: 'POST', headers: { apikey: supabaseKey, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' },
    body: '{}', redirect: 'error', signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !Array.isArray((await response.json()).motivos)) throw new Error();
} catch {
  stop('O catálogo V12 não abriu no banco fictício. Confira o Supabase local e execute npx supabase migration up.');
}
if (expectedClinic) {
  try {
    const { supabaseUrl, supabaseKey } = booking.config;
    const response = await fetch(supabaseUrl + '/rest/v1/rpc/clinic_instance', {
      method: 'POST', headers: { apikey: supabaseKey, 'Content-Profile': 'booking_api', 'Content-Type': 'application/json' },
      body: '{}', redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok || await response.json() !== expectedClinic) throw new Error();
    const auth = await fetch(admin.url + '/auth/v1/settings', {
      headers: { apikey: admin.publishable }, redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!auth.ok) throw new Error();
  } catch {
    stop('O endpoint ou as credenciais não correspondem à clínica fictícia esperada.');
  }
}

console.log('Site integrado ' + origin + '/');
console.log('Painel administrativo ' + origin + '/admin/login');
console.log('Agendamento de testes ' + origin + '/agendamento');
const app = spawn(process.execPath, [next, 'dev', '--hostname', '127.0.0.1', '--port', port], {
  stdio: 'inherit', env: { ...process.env, ...settings },
});
app.on('error', () => stop('O Next.js não conseguiu iniciar.'));
app.on('exit', (code) => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.kill(signal));
