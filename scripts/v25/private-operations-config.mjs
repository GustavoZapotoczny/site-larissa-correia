import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { adminConfig } from '../../src/lib/admin/config.ts';
import { homologationDatabase } from '../../src/lib/admin/remote-preview.ts';
import { permitsPrivateProfile, privateSessionLevel } from '../../src/lib/admin/private-operations.ts';
import { bookingMode } from '../../src/lib/agendamento/server/config.ts';

const [operator, clinic, professional, session] = Array.from({length:4}, () => randomUUID());
const database = 'abcdefghijklmnopqrst';
const destination = 'https://' + database + '.supabase.co';
const origin = 'https://icon-ops.example.invalid';
const valid = {
  APP_ENV:'private-production', NODE_ENV:'production', VERCEL:'1', VERCEL_ENV:'production',
  VERCEL_PROJECT_ID:'prj_DisposableOnly', VERCEL_GIT_COMMIT_REF:'feature/disposable',
  VERCEL_GIT_PROVIDER:'github', VERCEL_GIT_REPO_OWNER:'GustavoZapotoczny', VERCEL_GIT_REPO_SLUG:'site-larissa-correia',
  ICON_PRIVATE_OPERATIONS_ENABLED:'true', ICON_PRIVATE_VERCEL_PROJECT_ID:'prj_DisposableOnly',
  ICON_PRIVATE_DEPLOY_REF:'feature/disposable', ICON_PRIVATE_ORIGIN:origin, ICON_PRIVATE_SUPABASE_PROJECT_REF:database,
  ICON_PRIVATE_OPERATOR_ID:operator, ICON_PRIVATE_CLINIC_ID:clinic, ICON_PRIVATE_PROFESSIONAL_ID:professional,
  SUPABASE_URL:destination, SUPABASE_PUBLISHABLE_KEY:'sb_publishable_' + 'f'.repeat(24),
  BOOKING_TEST_ENABLED:'false', BOOKING_DEMO_ENABLED:'false', PATIENT_TEST_ENABLED:'false',
  ICON_REMOTE_PREVIEW_ENABLED:undefined, ADMIN_TEST_ENABLED:undefined,
  SUPABASE_SECRET_KEY:undefined, SUPABASE_SERVICE_ROLE_KEY:undefined,
};
function inspect(patch = {}) {
  const values = {...valid, ...patch};
  const saved = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    return {config:adminConfig(), booking:bookingMode()};
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('o recorte privado exige autorização, projeto, branch, origem HTTPS e Supabase dedicados', () => {
  const {config, booking} = inspect();
  assert.equal(config.origin, origin);
  assert.equal(config.secure, true);
  assert.equal(config.remote, null);
  assert.equal(config.privateOperations.issuer, destination + '/auth/v1');
  assert.equal(booking.kind, 'indisponivel');
  for (const patch of [
    {ICON_PRIVATE_OPERATIONS_ENABLED:undefined}, {VERCEL_ENV:'preview'}, {APP_ENV:'test'}, {VERCEL:undefined},
    {VERCEL_PROJECT_ID:'prj_Different'}, {VERCEL_PROJECT_ID:undefined}, {VERCEL_GIT_COMMIT_REF:'main'},
    {VERCEL_GIT_REPO_SLUG:'different'}, {ICON_PRIVATE_ORIGIN:'http://icon-ops.example.invalid'},
    {ICON_PRIVATE_ORIGIN:origin+'/admin'}, {ICON_PRIVATE_ORIGIN:'https://user@icon-ops.example.invalid'},
    {ICON_PRIVATE_ORIGIN:'https://127.0.0.1'}, {ICON_PRIVATE_ORIGIN:'https://icon-ops.local'},
    {SUPABASE_URL:homologationDatabase,ICON_PRIVATE_SUPABASE_PROJECT_REF:new URL(homologationDatabase).hostname.split('.')[0]},
    {SUPABASE_URL:'https://other.supabase.co'}, {ICON_PRIVATE_CLINIC_ID:'invalid'},
    {BOOKING_TEST_ENABLED:'true'}, {BOOKING_DEMO_ENABLED:'true'}, {PATIENT_TEST_ENABLED:'true'},
    {ICON_REMOTE_PREVIEW_ENABLED:'true'}, {ADMIN_TEST_ENABLED:'true'}, {SUPABASE_SECRET_KEY:'fixture'},
  ]) {
    assert.equal(inspect(patch).config,null,JSON.stringify(patch));
    assert.equal(inspect(patch).booking.kind,'indisponivel');
  }
});

test('contexto privado recusa troca de sessão, permissões externas e vínculo divergente', () => {
  const {privateOperations:config} = inspect().config;
  const now = Math.floor(Date.now()/1000);
  const jwt = (patch={}) => 'fixture.'+Buffer.from(JSON.stringify({
    iss:config.issuer,sub:operator,role:'authenticated',session_id:session,aal:'aal2',
    amr:[{method:'totp',timestamp:now}],...patch,
  })).toString('base64url')+'.fixture';
  assert.equal(privateSessionLevel(config,jwt(),operator),'aal2');
  assert.equal(privateSessionLevel(config,jwt({aal:'aal1',amr:[]}),operator),'aal1');
  for (const patch of [
    {iss:homologationDatabase+'/auth/v1'}, {sub:randomUUID()}, {role:'service_role'},
    {session_id:''}, {amr:[]}, {amr:[{method:'totp',timestamp:now-3601}]},
  ]) assert.equal(privateSessionLevel(config,jwt(patch),operator),null);
  assert.equal(privateSessionLevel(config,jwt(),randomUUID()),null);

  const profile = {estado:'autorizado',perfil:'recepcao',profissionalId:null,
    permissoes:['agenda.read','agenda.hours','patients.read'], privateOperations:{clinic,professional}};
  assert.equal(permitsPrivateProfile(config,profile),true);
  for (const patch of [
    {privateOperations:undefined},{privateOperations:{clinic:randomUUID(),professional}},{perfil:'administrador'},
    {profissionalId:professional},{homologacao:{clinica:clinic,profissional:professional}},
    ...['admin.settings','clinical.read','documents.clinical','finance.read','portal.identity'].map(grant => ({
      permissoes:[...profile.permissoes,grant],
    })),
  ]) assert.equal(permitsPrivateProfile(config,{...profile,...patch}),false);
});
