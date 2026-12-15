import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminConfig } from '../src/lib/admin/config.ts';
import { homologationDatabase, permitsPreviewProfile, safePreviewAuthSettings } from '../src/lib/admin/remote-preview.ts';
import { privateEditionGrants } from '../src/lib/admin/private-grants.mjs';
import { adminEnvironment, adminRelease } from '../src/lib/admin/release.ts';
import { homologationGrants } from '../src/lib/admin/homologation-grants.mjs';
import { adminNavigation } from '../src/lib/admin/navigation.ts';
import { remainingMfaSession } from '../src/lib/admin/session-age.ts';
import { adminPost } from '../src/lib/admin/client-session.ts';
import { bookingMode, isPreviewContact } from '../src/lib/agendamento/server/config.ts';
import { contatoSchema } from '../src/lib/agendamento/validation.ts';

const ids = ['1', '2', '3', '4'].map((id) => `10000000-0000-4000-8000-00000000000${id}`);
const valid = {
  NODE_ENV: 'production', APP_ENV: 'homologation', VERCEL: '1', VERCEL_ENV: 'preview',
  VERCEL_GIT_PROVIDER: 'github', VERCEL_GIT_REPO_OWNER: 'GustavoZapotoczny', VERCEL_GIT_REPO_SLUG: 'site-larissa-correia',
  VERCEL_GIT_COMMIT_REF: 'feature/v25-total-assurance', VERCEL_BRANCH_URL: 'icon-private-example.vercel.app',
  ICON_REMOTE_PREVIEW_ENABLED: 'true', ICON_REMOTE_PREVIEW_ORIGIN: 'https://icon-private-example.vercel.app',
  ICON_HOMOLOGATION_OWNER_ID: ids[0], ICON_HOMOLOGATION_DENTIST_ID: ids[1],
  ICON_HOMOLOGATION_PROFESSIONAL_ID: ids[2], ICON_HOMOLOGATION_CLINIC_ID: ids[3],
  SUPABASE_URL: homologationDatabase, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'x'.repeat(24),
  SUPABASE_SECRET_KEY: 'sb_secret_' + 'x'.repeat(24), BOOKING_HMAC_SECRET: 'a'.repeat(64),
  SUPABASE_SERVICE_ROLE_KEY: undefined, BOOKING_TEST_ENABLED: 'true', BOOKING_DEMO_ENABLED: 'false',
};

function modes(patch = {}) {
  const values = { ...valid, ...patch };
  const previous = Object.entries(values).map(([key, value]) => {
    const saved = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    return [key, saved];
  });
  try {
    return { admin: adminConfig(), booking: bookingMode() };
  } finally {
    for (const [key, saved] of previous) {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    }
  }
}

test('somente o Preview Git da branch autorizada aceita o backend remoto e cookies Secure', () => {
  const { admin, booking } = modes();
  assert.equal(admin?.secure, true);
  assert.equal(admin?.origin, valid.ICON_REMOTE_PREVIEW_ORIGIN);
  assert.equal(booking.config.remoteClinic, ids[3]);
  for (const invalid of [
    { APP_ENV: 'production' }, { APP_ENV: 'test' }, { VERCEL_ENV: 'production' },
    { VERCEL: undefined }, { ICON_REMOTE_PREVIEW_ENABLED: undefined },
    { VERCEL_GIT_COMMIT_REF: 'main' }, { VERCEL_GIT_REPO_OWNER: 'other' },
    { VERCEL_GIT_REPO_SLUG: 'other' }, { VERCEL_GIT_PROVIDER: 'gitlab' },
    { ICON_REMOTE_PREVIEW_ORIGIN: 'http://icon-private-example.vercel.app' },
    { VERCEL_BRANCH_URL: 'icon-private-example.vercel.app.evil.invalid' },
    { SUPABASE_URL: 'https://different.supabase.co' }, { ICON_HOMOLOGATION_CLINIC_ID: '' },
    { ICON_HOMOLOGATION_DENTIST_ID: ids[0] }, { ICON_HOMOLOGATION_OWNER_ID: 'inválido' },
  ]) {
    assert.equal(modes(invalid).admin, null);
    assert.equal(modes(invalid).booking.kind, 'indisponivel');
  }
});

test('agendamento exige opt-in próprio e chaves distintas por finalidade', () => {
  for (const invalid of [
    { BOOKING_TEST_ENABLED: 'false' }, { BOOKING_DEMO_ENABLED: 'true' },
    { SUPABASE_SECRET_KEY: undefined }, { BOOKING_HMAC_SECRET: 'curto' },
    { SUPABASE_SECRET_KEY: valid.SUPABASE_PUBLISHABLE_KEY }, { SUPABASE_SERVICE_ROLE_KEY: 'legacy' },
  ]) assert.equal(modes(invalid).booking.kind, 'indisponivel');
});

test('o painel do Preview permanece autorizado com agendamento público desligado', () => {
  const { admin, booking } = modes({ BOOKING_TEST_ENABLED: 'false' });
  assert.ok(admin?.remote);
  assert.equal(booking.kind, 'indisponivel');
  assert.match(adminEnvironment(!!admin.remote), /Homologação privada.*Preview/);
  assert.equal(adminRelease, 'V25.10.5');
});

test('concessão ampliada exige a combinação exata de proprietário, clínica e profissional no Preview fechado', () => {
  const remote = modes({ BOOKING_TEST_ENABLED: 'false' }).admin.remote;
  const profile = { estado:'autorizado', perfil:'administrador', profissionalId:null, permissoes:homologationGrants,
    homologacao:{ clinica:ids[3], profissional:ids[2] } };
  assert.ok(permitsPreviewProfile(remote,ids[0],profile));
  assert.equal(permitsPreviewProfile(remote,ids[1],profile),false);
  assert.equal(permitsPreviewProfile(remote,ids[0],{...profile,homologacao:{...profile.homologacao,profissional:ids[1]}}),false);
  assert.equal(permitsPreviewProfile(remote,ids[0],{...profile,homologacao:{...profile.homologacao,clinica:ids[1]}}),false);
  assert.equal(permitsPreviewProfile(modes().admin.remote,ids[0],profile),false);
  assert.equal(modes({ VERCEL_ENV:'production', BOOKING_TEST_ENABLED:'false' }).admin,null);
  const visible = adminNavigation.flatMap(({items})=>items).filter(({ permission, anyPermission })=>
    (!permission || profile.permissoes.includes(permission)) && (!anyPermission || anyPermission.some((p)=>profile.permissoes.includes(p))));
  assert.deepEqual(adminNavigation.flatMap(({items})=>items).filter(({path})=>!visible.some((item)=>item.path===path)).map(({path})=>path),['portal-paciente']);
  assert.ok(visible.some(({path,homologationOnly})=>path==='portal-homologacao'&&homologationOnly));
});

test('renovação conta desde o TOTP original e mantém o limite mesmo com novo token', () => {
  const jwt = (aal, amr, iat) => 'fixture.'+Buffer.from(JSON.stringify({aal,amr,iat})).toString('base64url')+'.fixture';
  const amr = [{method:'password',timestamp:900},{method:'totp',timestamp:1000}];
  assert.equal(remainingMfaSession(jwt('aal2',amr,1100),1100),3500);
  assert.equal(remainingMfaSession(jwt('aal2',amr,4500),4500),100);
  assert.equal(remainingMfaSession(jwt('aal2',amr,4601),4601),0);
  assert.equal(remainingMfaSession(jwt('aal1',amr,1100),1100),null);
  assert.equal(remainingMfaSession(jwt('aal2',['totp'],1100),1100),null);
});

test('leituras concorrentes compartilham a renovação e repetem a consulta uma vez', async ({mock}) => {
  const queries = new Map();
  let renewals = 0;
  mock.method(globalThis,'fetch',async (path) => {
    if(path === '/api/admin/session/refresh') {
      renewals++;
      return Response.json({ estado:'renovada' });
    }
    const count = (queries.get(path) ?? 0) + 1;
    queries.set(path,count);
    return Response.json({}, { status:count === 1 ? 401 : 200 });
  });
  const responses = await Promise.all([
    adminPost('/api/admin/estoque',{ action:'read' },'read'),
    adminPost('/api/admin/operacoes',{ kind:'read' },'read'),
  ]);
  assert.deepEqual(responses.map(({status})=>status),[200,200]);
  assert.deepEqual([...queries.values()],[2,2]);
  assert.equal(renewals,1);
});

test('confirmação expirada é renovada sem reenviar e a perda de resposta preserva a recuperação', async ({mock}) => {
  let writes = 0;
  let renewals = 0;
  mock.method(globalThis,'fetch',async (path) => {
    if(path === '/api/admin/session/refresh') {
      renewals++;
      return Response.json({ estado:'renovada' });
    }
    if(++writes === 1) return Response.json({}, { status:401 });
    throw new TypeError('Conexão interrompida no teste');
  });
  const result = await adminPost('/api/admin/estoque',{ action:'write' },'write');
  assert.match((await result.json()).mensagem,/Sessão renovada/);
  assert.equal(writes,1);
  assert.equal(renewals,1);
  await assert.rejects(adminPost('/api/admin/estoque',{ action:'write' },'write'),TypeError);
  assert.equal(writes,2);
  assert.equal(renewals,1);
});

test('perfis remotos recusam outra identidade, outro escopo e privilégios fora da edição', () => {
  assert.equal(privateEditionGrants.owner.length, 36);
  assert.equal(privateEditionGrants.dentist.length, 15);
  const config = modes().admin.remote;
  const owner = { estado: 'autorizado', perfil: 'administrador', profissionalId: null, permissoes: ['finance.read'] };
  const dentist = { estado: 'autorizado', perfil: 'dentista', profissionalId: ids[2], permissoes: ['clinical.read'] };
  assert.equal(permitsPreviewProfile(config, ids[0], owner), true);
  assert.equal(permitsPreviewProfile(config, ids[1], dentist), true);
  assert.equal(permitsPreviewProfile(config, ids[3], owner), false);
  assert.equal(permitsPreviewProfile(config, ids[1], owner), false);
  assert.equal(permitsPreviewProfile(config, ids[1], { ...dentist, profissionalId: ids[3] }), false);
  for (const grant of ['documents.clinical', 'inventory.read', 'portal.publish', 'lab.read', 'crm.read',
    'controller.read', 'bi.read', 'intelligence.read', 'waiting.read']) {
    assert.equal(permitsPreviewProfile(config, ids[0], { ...owner, permissoes: [grant] }), false, grant);
  }
});

test('agendamento remoto aceita somente o formato da fixture fictícia', () => {
  const fixture = contatoSchema.parse({ nome: 'Paciente Fictício', telefone: '(10) 0000-0123',
    email: 'paciente-123@example.invalid', ciente: true });
  assert.equal(isPreviewContact(fixture), true);
  for (const invalid of [{ nome: 'Nome Real' }, { email: 'paciente-123@example.com' }, { telefone: '1100000123' }]) {
    assert.equal(isPreviewContact({ ...fixture, ...invalid }), false);
  }
});

test('o login de Preview depende do cadastro público e anônimo fechados no Auth', () => {
  const valid = { disable_signup: true, external: { email: true, anonymous_users: false } };
  assert.equal(safePreviewAuthSettings(valid), true);
  assert.equal(safePreviewAuthSettings({ ...valid, disable_signup: false }), false);
  assert.equal(safePreviewAuthSettings({ ...valid, external: { email: true, anonymous_users: true } }), false);
  assert.equal(safePreviewAuthSettings({ ...valid, external: { email: true } }), false);
});
