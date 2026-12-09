import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, snapshot, verify } from './admin-browser-fixtures.mjs';
import { container, sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v18-homologacao$/);
const api='/api/admin/controladoria';
async function captureScreen(page,name) {
  await page.addStyleTag({content:'nextjs-portal { display: none !important; }'});
  await snapshot(page,name,[page.locator('.adm-profile')]);
}
const title=(page,name)=>page.getByRole('heading',{name,exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const label=(page,name)=>page.getByLabel(name,{exact:true});
const date=sql("select (statement_timestamp() at time zone 'America/Sao_Paulo')::date");
const unique=randomUUID().slice(0,8);
const endpoint=(page,path,data)=>page.request.post(origin+path,{headers:{Origin:origin},data});
const request=(page,data)=>endpoint(page,api,data);
const read=async(page,query)=>{
  const response=await request(page,{action:'read',query});
  assert.equal(response.status(),200,query.op);
  return response.json();
};
const write=async(page,path,command)=>{
  const response=await endpoint(page,path,{action:'write',key:randomUUID(),command});
  assert.equal(response.status(),200,command.op);
  return (await response.json()).id;
};
const login=async(role,width)=>{
  const user=await fixture(role);
  const page=await browser.newPage({viewport:{width,height:950},locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,user,true);
  assert.equal((await request(page,{action:'read',query:{op:'options'}})).status(),403);
  await verify(page,(await enroll(page)).secret);
  return {page,user};
};
const confirmation=(page)=>page.getByRole('status').filter({hasText:'Operação confirmada.'});

try {
  const {page}=await login('financeiro',1440);
  await page.goto(origin+'/admin/controladoria');
  await title(page,'Controladoria').waitFor();

  const finance='/api/admin/financeiro';
  const supplier=await write(page,finance,{op:'catalog',kind:'supplier',name:'Fornecedor fictício '+unique});
  const category=await write(page,finance,{op:'catalog',kind:'category',name:'Categoria fictícia '+unique});
  const options=await read(page,{op:'options'});
  const bank=options.banks.find(({name})=>name==='Banco fictício');
  const pix=sql("select id from booking.finance_catalog where code='pix'");
  const titleId=await write(page,finance,{op:'payable',amount:12345,parts:1,due:date,competency:date,
    description:'Custo fictício '+unique,supplier,category});
  const parcel=sql(`select id from booking.finance_installments where title_id='${titleId}';`);
  const movement=await write(page,finance,{op:'pay',id:parcel,date,amount:12345,account:bank.id,method:pix});
  const center=await write(page,api,{op:'dimension',kind:'center',code:'TESTE-'+unique,name:'=Centro fictício '+unique,reason:'Conferência de exportação'});
  await write(page,api,{op:'classify',id:titleId,account:options.dimensions.find((item)=>item.code==='3.1').id,center,reason:'Material de teste'});
  await write(page,api,{op:'recognize',id:titleId,date,reason:'Despesa fictícia incorrida'});
  await page.reload();
  await page.getByRole('cell',{name:'Custo fictício '+unique,exact:true}).waitFor();
  await captureScreen(page,'visao-gerencial');

  await page.goto(origin+'/admin/financeiro/dre');
  await title(page,'DRE gerencial').waitFor();
  await label(page,'Regime').selectOption('accrual');
  await label(page,'Centro de custo').selectOption(center);
  await button(page,'Consultar DRE').click();
  await page.getByRole('heading',{name:/Competência ·/}).waitFor();
  const d=await read(page,{op:'report',regime:'accrual',center});
  assert.equal(d.result,-12345);
  const capture=page.waitForEvent('download');
  await button(page,'Exportar CSV').click();
  assert.equal((await capture).suggestedFilename(),'icon-dre.csv');
  const csv=await request(page,{action:'export',format:'csv',query:{op:'export',regime:'accrual',center}});
  assert.equal(csv.status(),200);
  assert.match(csv.headers()['cache-control'],/no-store/);
  assert.match(await csv.text(),/"'\=Centro fictício/);
  const pdf=await request(page,{action:'export',format:'pdf',query:{op:'export',regime:'accrual',center}});
  assert.equal(pdf.status(),200);
  assert.equal((await pdf.body()).subarray(0,5).toString(),'%PDF-');
  await captureScreen(page,'dre');

  await page.goto(origin+'/admin/controladoria/conciliacao');
  await title(page,'Conciliação bancária').waitFor();
  await label(page,'Conta bancária').selectOption(bank.id);
  await button(page,'Consultar conta').click();
  await page.getByRole('region',{name:'Movimentos internos pendentes'}).waitFor();
  await page.locator('summary').filter({hasText:'Importar extrato fictício'}).click();
  const input=label(page,'Extrato CSV ou OFX');
  const csvFile={name:'extrato-ficticio.csv',mimeType:'text/csv',buffer:Buffer.from('data;valor;referencia\n'+date+';-123,45;'+movement+'\n')};
  await input.setInputFiles(csvFile);
  await page.getByRole('region',{name:'Prévia do extrato'}).waitFor();
  await button(page,'Confirmar importação').click();
  await confirmation(page).waitFor();
  const list=page.getByRole('row').filter({hasText:movement});
  await button(list,'Usar sugestão').click();
  await button(page,'Conciliar seleção').click();
  await confirmation(page).waitFor();
  const ofxDate=date.replaceAll('-','');
  await input.setInputFiles({name:'extrato-ficticio.ofx',mimeType:'application/x-ofx',buffer:Buffer.from(
    '<OFX><STMTTRN><DTPOSTED>'+ofxDate+'<TRNAMT>5.00<FITID>OFX-'+unique+'</STMTTRN></OFX>')});
  await page.getByRole('region',{name:'Prévia do extrato'}).getByText('OFX-'+unique).waitFor();
  await button(page,'Confirmar importação').click();
  await confirmation(page).waitFor();
  const bankState=await read(page,{op:'bank',account:bank.id,date:date.slice(0,7)+'-01'});
  assert.ok(bankState.statements.some(({reference})=>reference==='OFX-'+unique));
  assert.ok(bankState.history.some(({cash_ids})=>cash_ids.includes(movement)));
  await captureScreen(page,'conciliacao');

  await sql(`update booking.admin_users set permissions=array_remove(permissions,'controller.export')
    where user_id=(select actor from booking.controller_classifications where title_id='${titleId}' limit 1);`);
  assert.equal((await request(page,{action:'export',format:'csv',query:{op:'export',regime:'cash'}})).status(),403);

  const {page:reception}=await login('recepcao',390);
  assert.equal((await request(reception,{action:'read',query:{op:'options'}})).status(),403);
  await reception.goto(origin+'/admin/controladoria');
  await reception.waitForURL(origin+'/admin/acesso-negado');
  assert.equal((await reception.request.post(production+api,{data:{}})).status(),404);
  assert.equal((await reception.goto(production+'/admin/controladoria')).status(),404);
  console.log('✓ Chromium: MFA, classificação e competência, DRE, CSV protegido, PDF, importação CSV/OFX, sugestões, controle de acesso e bloqueio de produção.');
} finally {await browser.close();}
