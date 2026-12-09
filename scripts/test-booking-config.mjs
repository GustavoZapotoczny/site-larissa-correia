import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { bookingMode } from '../src/lib/agendamento/server/config.ts';

const keys = [
  'NODE_ENV', 'APP_ENV', 'BOOKING_TEST_ENABLED', 'BOOKING_DEMO_ENABLED', 'NEXT_PUBLIC_SITE_URL',
  'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'BOOKING_HMAC_SECRET',
];
const valid = {
  NODE_ENV: 'development', APP_ENV: 'test', BOOKING_TEST_ENABLED: 'true', BOOKING_DEMO_ENABLED: 'false',
  NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3512', SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SECRET_KEY: 'sb_secret_' + randomBytes(24).toString('hex'),
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + randomBytes(24).toString('hex'),
  BOOKING_HMAC_SECRET: randomBytes(32).toString('hex'),
};

function modeWith(settings) {
  const saved = new Map(keys.map((key) => [key, process.env[key]]));
  try {
    for (const key of keys) {
      if (settings[key] === undefined) delete process.env[key];
      else process.env[key] = settings[key];
    }
    return bookingMode();
  } finally {
    for (const [key, previous] of saved) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  }
}

test('por padrão os modos de envio e demonstração ficam desligados', () => {
  assert.deepEqual(modeWith({ NODE_ENV: 'development' }), { kind: 'indisponivel', reason: 'fechada' });
});

test('modo de demonstração exige ambiente e autorização explícitos', () => {
  assert.deepEqual(modeWith({ NODE_ENV: 'development', APP_ENV: 'development', BOOKING_DEMO_ENABLED: 'true' }), { kind: 'demonstracao' });
  assert.notEqual(modeWith({ ...valid, BOOKING_DEMO_ENABLED: 'true' }).kind, 'demonstracao');
});

test('modo do banco aceita somente as origens e as chaves locais esperadas', () => {
  assert.equal(modeWith(valid).kind, 'teste');
  for (const patch of [
    { APP_ENV: 'development' },
    { SUPABASE_URL: 'https://project.supabase.co' },
    { SUPABASE_URL: 'url incompleta' },
    { SUPABASE_URL: 'http://127.0.0.1:54321@project.supabase.co' },
    { NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3512/agenda' },
    { BOOKING_HMAC_SECRET: 'curto' },
    { SUPABASE_SECRET_KEY: undefined },
    { SUPABASE_PUBLISHABLE_KEY: valid.SUPABASE_SECRET_KEY },
    { BOOKING_DEMO_ENABLED: 'true' },
  ]) {
    assert.deepEqual(modeWith({ ...valid, ...patch }), { kind: 'indisponivel', reason: 'configuracao' });
  }
});

test('produção permanece fechada mesmo com variáveis de teste completas', () => {
  assert.deepEqual(modeWith({ ...valid, NODE_ENV: 'production', BOOKING_DEMO_ENABLED: 'true' }), { kind: 'indisponivel', reason: 'fechada' });
  assert.equal(modeWith({ ...valid, APP_ENV: 'production' }).kind, 'indisponivel');
});
