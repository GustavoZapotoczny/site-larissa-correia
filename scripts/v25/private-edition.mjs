import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { privateEditionGrants, sql } from '../admin-local-fixtures.mjs';

const [folder] = process.argv.slice(2);
const clinic = JSON.parse(readFileSync(join(folder, 'clinic.json'), 'utf8'));
assert.equal(clinic.container, 'supabase_db_icon-v2592-homologacao');
assert.equal(process.env.ICON_QA_DB_CONTAINER, clinic.container);
assert.equal(process.env.ADMIN_TEST_URL, clinic.origin);
assert.equal(sql('select count(*) from booking.admin_users where active'), '2');
assert.equal(sql('select count(*) from booking.portal_members'), '0');
assert.equal(sql(`select count(*) from pg_constraint where convalidated
  and conname in ('private_edition_grants','private_edition_portal_disabled')`), '2');
assert.equal(sql(`select count(*) from pg_indexes where schemaname='booking'
  and indexname='private_edition_active_roles'`), '1');
assert.equal(sql('select count(*) from auth.mfa_factors'), '0', 'Use uma base recém-provisionada sem MFA humano.');

const { auth, browser, enroll, logoutRequest, origin, redact, rpc, sensitive, showMfa, state, stateCookie, verify } =
  await import('../admin-browser-fixtures.mjs');
const read = (query) => ({ action: 'read', query });
const restricted = [
  ['documentos', { action: 'list', filters: {} }, 'admin_documents_list', { p_filters: {} }],
  ['estoque', read({ op: 'options' }), 'admin_inventory_query', { p_data: { op: 'options' } }],
  ['laboratorio', read({ op: 'options' }), 'admin_lab_query', { p_data: { op: 'options' } }],
  ['crm', read({ op: 'owners' }), 'admin_crm_query', { p_data: { op: 'owners' } }],
  ['controladoria', read({ op: 'options' }), 'admin_controller_query', { p_data: { op: 'options' } }],
  ['indicadores', { action: 'read', filters: { section: 'operations', period: 'month' } },
    'admin_bi_query', { p_data: { section: 'operations', period: 'month' } }],
  ['intelligence', { action: 'history' }, 'intelligence_read', { p_op: 'history' }],
  ['portal-paciente', read({ op: 'requests' }), 'portal_staff_read', { p_data: { op: 'requests' } }, 404],
];
const positive = {
  owner: ['Agenda', 'Recepção', 'Solicitações', 'Pacientes', 'Orçamentos', 'Contas a pagar', 'Contas a receber', 'Fluxo de caixa', 'Auditoria'],
  dentist: ['Agenda', 'Recepção', 'Pacientes', 'Prontuários', 'Planos de tratamento', 'Orçamentos'],
};
const hidden = ['Documentos Clínicos', 'Portal do Paciente', 'Lista de espera', 'Estoque', 'Laboratório',
  'CRM', 'Indicadores', 'ICON Intelligence', 'Controladoria', 'DRE gerencial', 'Conciliação bancária'];
const post = (page, route, data) => page.request.post(origin + '/api/admin/' + route, { headers: { Origin: origin }, data });

try {
  for (const [role, filename] of [['owner','conta.json'], ['dentist','dentista.json']]) {
    const user = JSON.parse(readFileSync(join(folder, filename), 'utf8'));
    sensitive.push(user.email, user.password);
    const page = await browser.newPage();
    let factor;
    try {
      assert.equal((await page.goto(origin + '/admin/login')).status(), 200);
      await showMfa(page, user, true);
      await state(page, 403);
      const enrollment = await enroll(page);
      factor = enrollment.factor;
      await verify(page, enrollment.secret);
      const { token, decoded } = stateCookie(await page.context().cookies());
      assert.equal(decoded.aal, 'aal2');
      const context = await (await state(page, 200)).json();
      assert.ok(context.permissoes.every((grant) => privateEditionGrants[role].includes(grant)), 'Concessão efetiva fora da edição.');
      const menu = page.locator('#admin-sidebar');
      for (const name of positive[role]) await menu.getByRole('link', { name, exact: true }).waitFor();
      for (const name of hidden) assert.equal(await menu.getByRole('link', { name, exact: true }).count(), 0, name);
      for (const [route, input, functionName, args, status = 403] of restricted) {
        assert.equal((await post(page, route, input)).status(), status, route);
        const result = await rpc(functionName, token.value, args);
        assert.equal((await result.json()).code, '42501', functionName);
      }
      for (const query of [{ op: 'cash' }, { op: 'titles', kind: 'payable' }, { op: 'titles', kind: 'receivable' }]) {
        assert.equal((await post(page, 'financeiro', read(query))).status(), role === 'owner' ? 200 : 403);
      }
      assert.equal((await page.request.get(origin + '/portal')).status(), 404);
      await logoutRequest(page);
      console.log(`OK ${role}: MFA, menu, Financeiro e oito restrições em HTTP e RPC.`);
    } finally {
      await page.close();
      if (factor) {
        const { error } = await auth.privileged.auth.admin.mfa.deleteFactor({ id: factor, userId: user.id });
        assert.ok(!error, 'O fator fictício do ensaio precisa ser removido antes da homologação.');
      }
    }
  }
  assert.equal(sql('select count(*) from auth.mfa_factors'), '0');
} catch (error) {
  console.error(redact(error.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser.close();
}
