import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, verify } from './admin-browser-fixtures.mjs';
import { container, profA, sql } from './admin-local-fixtures.mjs';

assert.match(container, /^supabase_db_icon-v17-homologacao$/);
const api = origin + '/api/admin/financeiro';
const root = origin + '/admin/financeiro/';
const name = 'Paciente V17 Fictício ' + randomUUID().slice(0, 6);
const department = 'Despesa V17 Fictícia ' + randomUUID().slice(0, 6);
const category = 'Categoria ' + department;
const today = sql("select (statement_timestamp() at time zone 'America/Sao_Paulo')::date;");
const budget = randomUUID();
const literal = (value) => "'" + value.replaceAll("'", "''") + "'";

const button = (page, text) => page.getByRole('button', { name: text, exact: true });
const heading = (page, text) => page.getByRole('heading', { name: text, exact: true });
const label = (page, text) => page.getByLabel(text, { exact: true });
const summary = (page, text) => page.locator('summary').filter({ hasText: new RegExp('^' + text + '$') });
const table = (page, caption) => page.getByRole('region', { name: caption, exact: true });
const lookup = (page, query) => page.request.post(api, { headers: { Origin: origin }, data: { action: 'read', query } });

async function login(role, viewport) {
  const user = await fixture(role);
  const context = await browser.newContext({ viewport, locale: 'pt-BR', reducedMotion: 'reduce' });
  context.setDefaultTimeout(20000);
  const page = await context.newPage();
  await page.goto(origin + '/admin/login');
  await showMfa(page, user, true);
  assert.equal((await lookup(page, { op: 'options' })).status(), 403);
  await verify(page, (await enroll(page)).secret);
  return { user, page, context };
}

function seed(actor) {
  const patient = randomUUID(), appointment = randomUUID(), record = randomUUID(), plan = randomUUID(), item = randomUUID();
  sql(`begin;
    insert into booking.patients(id,full_name,phone) values('${patient}',${literal(name)},'+5510000000770');
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
      select '${appointment}','${patient}','${profA}','20000000-0000-4000-8000-000000000001',
      t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),
      'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v17','solicitado'
      from generate_series(now()-interval '105 days',now()-interval '90 days',interval '1 day') t
      where not exists(select 1 from booking.appointments where professional_id='${profA}' and occupied &&
        tstzrange(t,t+interval '30 minutes','[)')) limit 1;
    insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
      values('${record}','${patient}','${profA}','${appointment}','${actor}','draft','{}');
    insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
      values('${plan}','${patient}','${profA}','${record}','Plano fictício V17','${actor}');
    insert into booking.treatment_budgets(id,plan_id,author_id,version,status)
      values('${budget}','${plan}','${actor}',3,'approved');
    insert into booking.treatment_budget_versions(budget_id,version,status,terms,acceptance,author_id,operation)
      values('${budget}',3,'approved','{}',jsonb_build_object('items',jsonb_build_array(jsonb_build_object(
        'item','${item}','amount',10001,'unit',10001,'quantity',1)),'entry',1001,'total',10001,
        'installments',jsonb_build_array(4500,4500)),'${actor}','accept');
    commit;`);
}

async function submit(page, title, op) {
  const response = page.waitForResponse((event) => event.url() === api && event.request().postDataJSON()?.command?.op === op);
  await button(page, title).click();
  const result = await response;
  assert.equal(result.status(), 200, title);
  assert.match(result.headers()['cache-control'], /no-store/);
  await page.getByRole('status').filter({ hasText: 'Operação confirmada.' }).waitFor();
}

try {
  const { page, user } = await login('financeiro', { width: 1440, height: 980 });
  seed(user.id);
  const initialCash = await (await lookup(page, { op:'cash', from:today, to:today })).json();
  await page.goto(root + 'contas-a-receber');
  await heading(page, 'Contas a receber').waitFor();
  assert.equal((await page.request.post(api, {
    headers: { Origin: 'http://127.0.0.1:3599' }, data: { action: 'read', query: { op: 'options' } },
  })).status(), 403);

  await summary(page, 'Converter orçamento aprovado').click();
  await label(page, 'Paciente ou referência do orçamento').fill(budget);
  const search = page.waitForResponse((event) => event.url() === api && event.request().postDataJSON()?.query?.op === 'budgets');
  await button(page, 'Buscar orçamentos').click();
  const found = await search;
  assert.equal(found.status(), 200);
  assert.equal((await found.json()).some((item) => item.id === budget), true);
  await label(page, 'Orçamento').selectOption(budget);
  await label(page, 'Responsável financeiro, quando aplicável').fill('Responsável Fictício V17');
  await submit(page, 'Confirmar conversão', 'convert');
  const entry = table(page, 'Contas a receber').getByRole('row').filter({ hasText: 'Entrada' }).filter({ hasText: name });
  await button(entry, 'Detalhes').click();
  await heading(page, 'Detalhes do título').waitFor();
  await label(page, 'Valor (R$)').fill('5,01');
  await label(page, 'Conta financeira').selectOption({ label: 'Banco fictício' });
  await label(page, 'Forma de pagamento').selectOption({ label: 'Cartão de crédito' });
  await label(page, 'Taxa total da operadora (R$)').fill('0,10');
  await label(page, 'Parcelas no cartão').fill('2');

  const route = async (interception) => {
    const { command } = interception.request().postDataJSON();
    if (command?.op !== 'receive') return interception.continue();
    const result = await interception.fetch();
    assert.equal(result.status(), 200);
    await interception.abort();
  };
  await page.route(api, route);
  await button(page, 'Registrar recebimento').click();
  await heading(page, 'Confirmação pendente').waitFor();
  await button(page, 'Verificar operação anterior').click();
  await page.getByRole('status').filter({ hasText: 'Operação confirmada.' }).waitFor();
  await page.unroute(api, route);
  const rows = await (await lookup(page, {op:'titles',kind:'receivable',search:name})).json();
  assert.equal(rows.find((row) => row.number === 0).balance, 500);

  await page.goto(root + 'cartoes');
  const card = table(page, 'Baixa de cartão').getByRole('row').filter({ hasText: name });
  await card.getByRole('cell', { name: /4,91/ }).waitFor();
  await button(card, 'Conferir').click();
  await submit(page, 'Confirmar liquidação', 'settle');
  await card.getByRole('cell', { name: 'Liquidado', exact: true }).waitFor();

  await page.goto(root + 'contas-a-pagar');
  await summary(page, 'Cadastros financeiros').click();
  await label(page, 'Nome').fill(department);
  await submit(page, 'Adicionar cadastro', 'catalog');
  await label(page, 'Tipo').selectOption('category');
  await label(page, 'Nome').fill(category);
  await submit(page, 'Adicionar cadastro', 'catalog');
  await summary(page, 'Nova conta a pagar').click();
  await label(page, 'Descrição').fill(department);
  await label(page, 'Fornecedor').selectOption({ label: department });
  await label(page, 'Categoria').selectOption({ label: category });
  await label(page, 'Valor original (R$)').fill('3,10');
  await submit(page, 'Criar conta a pagar', 'payable');
  const expense = table(page, 'Contas a pagar').getByRole('row').filter({ hasText: department });
  await button(expense, 'Detalhes').click();
  await label(page, 'Valor (R$)').fill('1,00');
  await label(page, 'Conta financeira').selectOption({ label: 'Caixa fictício' });
  await label(page, 'Forma de pagamento').selectOption({ label: 'Pix' });
  await submit(page, 'Registrar pagamento', 'pay');

  await page.goto(root + 'fluxo-de-caixa');
  await heading(page, 'Fluxo de caixa').waitFor();
  const cash = await (await lookup(page, { op:'cash', from:today, to:today })).json();
  assert.equal(cash.receipts-initialCash.receipts,491);
  assert.equal(cash.payments-initialCash.payments,100);
  assert.equal(cash.balance-initialCash.balance,391);
  await page.goto(origin + '/admin/prontuarios');
  await page.waitForURL(origin + '/admin/acesso-negado');

  const reception = await login('recepcao', { width: 390, height: 844 });
  await reception.page.goto(root + 'contas-a-receber');
  await heading(reception.page, 'Contas a receber').waitFor();
  assert.equal(await reception.page.getByText('Converter orçamento aprovado', { exact: true }).count(), 0);
  assert.equal(await reception.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal((await lookup(reception.page, { op:'cash' })).status(), 403);
  await reception.page.goto(root + 'contas-a-pagar');
  await reception.page.waitForURL(origin + '/admin/acesso-negado');
  assert.equal((await reception.page.request.post(production + '/api/admin/financeiro', { data:{} })).status(), 404);
  assert.equal((await reception.page.goto(production + '/admin/financeiro/fluxo-de-caixa')).status(), 404);
  console.log('✓ V17 Chromium: MFA, conversão, recuperação após resposta perdida, cartão, pagamento parcial, caixa, acesso móvel e produção bloqueada.');
} finally {
  await browser.close();
}
