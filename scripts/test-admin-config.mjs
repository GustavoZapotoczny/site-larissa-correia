import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminConfig, localOrigin } from '../src/lib/admin/config.ts';

const example = {
  NODE_ENV: 'development', APP_ENV: 'test', ADMIN_TEST_ENABLED: 'true',
  NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3520', SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example_key_12345',
};

function configWith(patch) {
  const saved = new Map(Object.keys(example).map((key) => [key, process.env[key]]));
  try {
    for (const [key, value] of Object.entries({ ...example, ...patch })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return adminConfig();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('modo local explícito com chave publicável', () => {
  assert.equal(configWith({})?.host, '127.0.0.1:3520');
  assert.equal(configWith({ NEXT_PUBLIC_SITE_URL: 'https://localhost:3520' })?.secure, true);
});

test('padrão, desenvolvimento sem fixture e produção fechados', () => {
  for (const change of [
    { ADMIN_TEST_ENABLED: undefined }, { ADMIN_TEST_ENABLED: 'false' },
    { APP_ENV: 'development' }, { APP_ENV: 'production' }, { NODE_ENV: 'production' },
  ]) assert.equal(configWith(change), null);
});

test('origem externa, URL malformada e chave privilegiada são recusadas', () => {
  for (const url of ['https://example.invalid:54321', 'http://localhost:3520@domain.invalid:54321', 'incompleta', 'http://localhost:1234/rota']) {
    assert.equal(localOrigin(url), null);
    assert.equal(configWith({ SUPABASE_URL: url }), null);
  }
  assert.equal(configWith({ SUPABASE_PUBLISHABLE_KEY: 'sb_secret_chave_de_teste' }), null);
});
