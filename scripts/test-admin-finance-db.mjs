import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function testFinance({ sql, session, json, race, identities, partial, partialVersion, approveFull }) {
  const grants = ['finance.read','finance.receivables','finance.create','finance.receive','finance.pay',
    'finance.adjust','finance.reverse','finance.cancel','finance.manage'];
  for (const role of ['owner','finance','dentist','reception']) {
    const permissions = role === 'reception' ? ['finance.receivables','finance.receive'] : grants;
    sql(`update booking.admin_users set permissions=permissions||array[${permissions.map((grant) => "'" + grant + "'").join(',')}]
      where user_id='${identities[role].id}';`);
  }

  const write = (command, key = randomUUID(), role = 'finance', aal = 'aal2') =>
    session(role,aal)+`select booking_api.admin_finance_write('${key}',${json(command)});`;
  const query = (query, role = 'finance', aal = 'aal2') => session(role,aal)+`select booking_api.admin_finance_query(${json(query)});`;
  const run = (command, role) => sql(write(command,undefined,role));
  const read = (input, role) => JSON.parse(sql(query(input,role)));
  const day = (offset) => sql(`select ((statement_timestamp() at time zone 'America/Sao_Paulo')::date+${offset})::text;`);
  const today = day(0), yesterday = day(-1), tomorrow = day(1);
  const options = read({op:'options'});
  const option = (code) => options.find((item) => item.code === code).id;
  const cash = option('cash'), bank = option('bank'), pix = option('pix');
  const getCash = (account) => read({ op:'cash', from:yesterday, to:tomorrow, account });
  const getTitle = (id) => read({op:'detail',id});
  const convert = {op:'convert',id:partial,version:partialVersion,due:tomorrow,entryDue:yesterday,competency:today,
    responsible:'Responsável Financeiro Sintético'};

  for (const role of ['anon','authenticated','service_role']) {
    for (const table of ['finance_catalog','finance_titles','finance_installments','finance_events','finance_commands','finance_balances','finance_cash']) {
      sql(`set role ${role}; select * from booking.${table};`,'42501');
    }
  }
  for (const role of ['anon','service_role']) sql(`set role ${role}; select booking_api.admin_finance_query('{}');`,'42501');
  sql(query({op:'cash'},'finance','aal1'),'42501');
  sql(query({op:'titles',kind:'receivable'},'dentist'),'42501');
  sql(query({op:'cash'},'reception'),'42501');
  sql(session('finance')+"select booking_api.admin_clinical_list('');",'42501');
  sql(write(convert,undefined,'reception'),'42501');
  sql(write(convert,undefined,'finance','aal1'),'42501');
  sql(write({...convert,version:partialVersion-1}),'BK010');

  const conversionKey = randomUUID();
  const title = sql(write(convert,conversionKey));
  assert.equal(sql(write(convert,conversionKey)),title);
  sql(write({...convert,due:today},conversionKey),'BK004');
  sql(write(convert),'BK010');
  assert.deepEqual(read({op:'recover',id:conversionKey}),{id:title});
  assert.equal(sql(query({op:'recover',id:conversionKey},'owner')),'');
  const titles = (kind,extra = {}) => read({op:'titles',kind,...extra});
  const receivables = titles('receivable',{search:'Responsável Financeiro Sintético'}).filter((row) => row.title_id === title);
  assert.deepEqual(receivables.map((row) => row.amount),[101,6633,6633,6632]);
  assert.equal(titles('receivable',{status:'overdue'})[0].id,receivables[0].id);
  assert.equal(getCash().overdue_receipts,101);
  assert.equal(getCash().expected_receipts,6734);
  const [entry, first, second] = receivables;
  assert.equal(getTitle(entry.id).title.original,20002);
  assert.equal(getTitle(entry.id).title.discount,3);
  assert.equal(getTitle(entry.id).title.total,19999);
  assert.equal(getCash().receipts,0);
  assert.doesNotMatch(JSON.stringify(getTitle(entry.id)),/Observação clínica|"tooth"|"surfaces"|"plan"/);

  const receive = {op:'receive',id:entry.id,account:cash,method:pix,date:today,amount:50};
  const receiptKey = randomUUID();
  const receipt = sql(write(receive,receiptKey,'reception'));
  assert.equal(sql(write(receive,receiptKey,'reception')),receipt);
  assert.deepEqual(read({op:'recover',id:receiptKey},'reception'),{id:receipt});
  assert.equal(getTitle(entry.id).installments[0].balance,51);
  assert.equal(getCash().receipts,50);
  sql(write({op:'cancel',id:entry.id,date:today,reason:'Cancelar após estorno'}),'BK008');

  const card = run({op:'receive',id:first.id,account:bank,method:option('credit-card'),date:today,amount:1001,
    parts:2,fee:30,due:tomorrow});
  assert.equal(getTitle(first.id).installments[1].balance,5632);
  assert.equal(getTitle(first.id).installments[1].status,'partial');
  assert.equal(getCash().receipts,50);
  assert.equal(getCash().pending_cards,971);
  assert.equal(getCash().methods.find((item) => item.name === 'Cartão de crédito').amount,1001);
  assert.equal(read({op:'cards',status:'open'})[0].net,971);
  assert.equal(read({op:'detail',id:first.id},'reception').events.find((item) => item.id===card).fee,0);
  sql(write({op:'settle',id:card,date:today},undefined,'reception'),'42501');
  run({op:'settle',id:card,date:today});
  assert.equal(getCash().receipts,1021);
  assert.equal(getCash().pending_cards,0);
  assert.equal(read({op:'cards',status:'paid'})[0].settled_on,today);
  sql(write({op:'settle',id:card,date:today}),'BK008');
  run({op:'reverse',id:card,date:today,reason:'Estorno fictício de cartão'});
  assert.equal(getCash().receipts,50);
  assert.equal(getTitle(first.id).installments[1].balance,6633);
  assert.equal(read({op:'cards',status:'cancelled'})[0].net,971);

  const makeReceipt = (role) => race(write({...receive,id:second.id,amount:5000},undefined,role));
  const concurrent = await Promise.all([makeReceipt('finance'),makeReceipt('owner')]);
  assert.equal(concurrent.filter((result) => !result.error).length,1);
  assert.match(concurrent.find((result) => result.error).stderr,/BK010/);
  assert.equal(getTitle(second.id).installments[2].balance,1633);
  run({op:'reverse',id:concurrent.find((result) => !result.error).stdout.trim(),date:today,reason:'Estorno após concorrência'});
  run({op:'reverse',id:receipt,date:today,reason:'Estorno autorizado de teste'});
  sql(write({op:'reverse',id:receipt,date:today,reason:'Repetição com chave diferente'}),'BK008');
  assert.equal(getCash().receipts,0);
  const adjust = {op:'adjust',id:entry.id,amount:-10,date:today,reason:'Desconto financeiro autorizado'};
  sql(write(adjust,undefined,'reception'),'42501');
  run(adjust);
  assert.equal(getTitle(entry.id).installments[0].balance,91);
  run({...adjust,amount:5,reason:'Acréscimo financeiro autorizado'});
  assert.equal(getTitle(entry.id).installments[0].balance,96);
  sql(`delete from booking.finance_events where id='${receipt}';`,'BK022');
  sql(`update booking.finance_events set amount=1 where id='${receipt}';`,'BK022');

  const supplier = run({op:'catalog',kind:'supplier',name:'Fornecedor fictício'});
  const category = run({op:'catalog',kind:'category',name:'Categoria fictícia'});
  const other = run({op:'catalog',kind:'method',name:'Convênio fictício'});
  const expense = run({op:'payable',amount:1001,discount:25,surcharge:21,parts:3,due:yesterday,
    competency:today,description:'Material administrativo fictício',supplier,category});
  const expenses = titles('payable',{search:'Fornecedor fictício'}).filter((row) => row.title_id === expense);
  assert.deepEqual(expenses.map((row) => row.amount),[333,332,332]);
  assert.equal(getCash().overdue_payments,333);
  sql(query({op:'detail',id:expenses[0].id},'reception'),'42501');
  sql(write({...receive,id:expenses[0].id},undefined,'reception'),'BK008');
  const pay = {op:'pay',id:expenses[0].id,account:bank,method:other,date:today,amount:200};
  const payment = run(pay);
  assert.equal(getTitle(expenses[0].id).installments[0].balance,133);
  assert.equal(getCash().payments,200);
  run({...pay,amount:133});
  assert.equal(getTitle(expenses[0].id).installments[0].status,'paid');
  assert.equal(getCash().payments,333);
  run({op:'reverse',id:payment,date:today,reason:'Estorno de pagamento fictício'});
  assert.equal(getCash().payments,133);
  run({op:'cancel',id:expenses[1].id,date:today,reason:'Despesa fictícia cancelada'});
  assert.equal(getTitle(expenses[1].id).installments[1].status,'cancelled');

  run({op:'opening',account:cash,amount:5000,date:yesterday,reason:'Saldo fictício autorizado'});
  run({op:'transfer',account:cash,destination:bank,amount:2200,date:today,reason:'Transferência fictícia entre contas'});
  assert.equal(getCash().opening,5000);
  assert.equal(getCash().transfers,0);
  assert.equal(getCash().balance,4867);
  assert.equal(getCash(cash).balance,2800);
  assert.equal(getCash(bank).balance,2067);

  const full = approveFull();
  sql(write({...convert,id:full,version:3}),'BK010');
  for (const row of receivables) run({op:'cancel',id:row.id,date:today,reason:'Substituição expressa do título'});
  const next = run({...convert,id:full,version:3});
  const replacement = titles('receivable').filter((row) => row.title_id===next);
  assert.deepEqual(replacement.map((row) => row.amount),[101,13300,13299,13299]);
  assert.equal(getTitle(entry.id).title.total,19999);
  assert.equal(getTitle(entry.id).installments[0].status,'cancelled');
  assert.equal(getTitle(replacement[0].id).title.total,39999);
  assert.doesNotMatch(sql("select jsonb_agg(agenda_details) from booking.audit_logs where action='finance.change';"),
    /Responsável|Estorno autorizado|Fornecedor fictício/);
  assert.match(sql("select jsonb_agg(agenda_details) from booking.audit_logs where action='finance.change';"),/convert.*reverse/);
  console.log('✓ V17: AAL2, RLS, conversões, centavos, concorrência, recuperação, baixas, fluxo de caixa, estornos e auditoria.');
  return full;
}
