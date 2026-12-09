import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, enroll, fixture, origin, production, showMfa, snapshot, verify } from './admin-browser-fixtures.mjs';
import { container, sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v19-homologacao$/);
const api='/api/admin/estoque';
const unique=randomUUID().slice(0,8);
const name='Material fictício '+unique;
const date=sql("select (statement_timestamp() at time zone 'America/Sao_Paulo')::date");
const title=(page,name)=>page.getByRole('heading',{name,exact:true});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const label=(page,name)=>page.getByLabel(name,{exact:true});
const summary=(page,text)=>page.locator('summary').filter({hasText:new RegExp('^'+text+'$')});
const endpoint=(page,path,data)=>page.request.post(origin+path,{headers:{Origin:origin},data});
const read=async(page,query)=>{
  const response=await endpoint(page,api,{action:'read',query});
  assert.equal(response.status(),200,query.op);
  return response.json();
};
const write=async(page,path,command)=>{
  const response=await endpoint(page,path,{action:'write',key:randomUUID(),command});
  assert.equal(response.status(),200,command.op);
  return (await response.json()).id;
};
const login=async(role,width)=>{
  const account=await fixture(role);
  const page=await browser.newPage({viewport:{width,height:950},locale:'pt-BR',reducedMotion:'reduce'});
  page.setDefaultTimeout(20000);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  assert.equal((await endpoint(page,api,{action:'read',query:{op:'options'}})).status(),403);
  await verify(page,(await enroll(page)).secret);
  return page;
};
const confirm=(page)=>page.getByRole('status').filter({hasText:'Operação confirmada.'});
async function submit(page,element,operation){
  const response=page.waitForResponse((event)=>event.url()===origin+api&&event.request().postDataJSON()?.command?.op===operation);
  await element.click();
  const result=await response;
  assert.equal(result.status(),200,operation);
  assert.match(result.headers()['cache-control'],/no-store/);
  await confirm(page).waitFor();
}
async function capture(page,name){
  await page.addStyleTag({content:'nextjs-portal { display: none !important; }'});
  await snapshot(page,name,[page.locator('.adm-profile')]);
}

try{
  const page=await login('administrador',1440);
  const finance='/api/admin/financeiro';
  const vendor='Fornecedor fictício '+unique;
  const supplier=await write(page,finance,{op:'catalog',kind:'supplier',name:vendor});
  const category=await write(page,finance,{op:'catalog',kind:'category',name:'Categoria fictícia '+unique});
  await page.goto(origin+'/admin/estoque');
  await title(page,'Central de estoque').waitFor();
  await summary(page,'Novo material').click();
  for(const [field,value] of [
    ['Código interno','QA19-'+unique],['Nome',name],['Descrição','Insumo fictício'],['Categoria','Insumos'],
    ['Fabricante','Fabricante fictício'],['Unidade de compra','caixa'],['Unidade de consumo','un'],
    ['Unidades de consumo por unidade de compra','10'],['Estoque mínimo','2'],['Estoque máximo','30'],
    ['Localização','Armário fictício'],['Justificativa','Cadastro fictício'],
  ]) await label(page,field).fill(value);
  await label(page,'Fornecedor preferencial').selectOption(supplier);
  await page.getByRole('checkbox',{name:'Controlar lote',exact:true}).check();
  await page.getByRole('checkbox',{name:'Controlar validade',exact:true}).check();
  await submit(page,button(page,'Cadastrar material'),'material');
  const [material]=await read(page,{op:'materials',search:name});

  await page.goto(origin+'/admin/estoque/compras');
  await title(page,'Compras').waitFor();
  await summary(page,'Novo pedido de compra').click();
  await label(page,'Código ou nome do material').fill(name);
  await button(page,'Localizar material').click();
  await label(page,'Material da compra').selectOption(material.id);
  await label(page,'Quantidade na unidade de compra').fill('2');
  await label(page,'Valor unitário de compra (R$)').fill('10,00');
  await button(page,'Adicionar item').click();
  await label(page,'Fornecedor do pedido').selectOption(supplier);
  await label(page,'Justificativa').fill('Pedido fictício de teste');
  await submit(page,button(page,'Registrar pedido'),'order');
  const [order]=await read(page,{op:'orders',search:vendor});
  await button(page.getByRole('row').filter({hasText:vendor}),'Abrir pedido').click();
  await label(page,'Quantidade recebida em un').fill('10');
  await label(page,'Lote recebido').fill('LOTE-FICTICIO');
  await label(page,'Validade do lote').fill(date);
  const receiptForm=button(page,'Registrar recebimento').locator('xpath=ancestor::form');
  await label(receiptForm,'Justificativa').fill('Recebimento físico parcial');
  await submit(page,button(page,'Registrar recebimento'),'receive');
  await summary(page,'Gerar conta a pagar').click();
  await label(page,'Categoria financeira').selectOption(category);
  const billForm=button(page,'Autorizar conta a pagar').locator('xpath=ancestor::form');
  await label(billForm,'Justificativa').fill('Obrigação fictícia autorizada');
  await submit(page,button(page,'Autorizar conta a pagar'),'payable');
  const [updated]=await read(page,{op:'orders',id:order.id});
  assert.equal(updated.status,'partial');
  assert.equal(updated.items[0].received,10000);
  assert.ok(updated.items[0].receipts[0].payable);
  await capture(page,'compras');

  await page.goto(origin+'/admin/estoque/movimentacoes');
  await title(page,'Movimentações').waitFor();
  await summary(page,'Registrar movimentação ou contagem').click();
  await label(page,'Código ou nome do material').fill(name);
  await button(page,'Localizar material').click();
  await label(page,'Material selecionado').selectOption(material.id);
  await label(page,'Tipo de movimento').selectOption('consume');
  const form=button(page,'Registrar movimentação').locator('xpath=ancestor::form');
  await label(form,'Quantidade em un').fill('2');
  const [lot]=await read(page,{op:'lots',id:material.id});
  await label(form,'Lote da movimentação').selectOption(lot.id);
  const options=await read(page,{op:'options'});
  await label(form,'Centro de custo').selectOption(options.centers[0].id);
  await form.getByRole('checkbox',{name:/Confirmo o consumo/}).check();
  await label(form,'Justificativa').fill('Consumo fictício confirmado');
  await submit(page,button(form,'Registrar movimentação'),'move');
  const history=await read(page,{op:'movements',material:material.id});
  assert.ok(history.some((row)=>row.kind==='consume'&&row.quantity===-2000&&row.value===-200));
  await capture(page,'movimentacoes');

  await page.goto(origin+'/admin/estoque');
  await title(page,'Central de estoque').waitFor();
  await page.getByRole('row').filter({hasText:name}).getByRole('cell',{name:'8 un',exact:true}).waitFor();
  await capture(page,'central-estoque');
  const restricted=await login('dentista',390);
  await restricted.goto(origin+'/admin/estoque');
  await title(restricted,'Central de estoque').waitFor();
  assert.equal(await restricted.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal((await endpoint(restricted,api,{action:'read',query:{op:'orders'}})).status(),403);
  assert.equal((await restricted.request.post(production+api,{data:{}})).status(),404);
  assert.equal((await restricted.goto(production+'/admin/estoque')).status(),404);
  console.log('✓ Chromium V19: MFA, cadastro, pedido e recebimento parcial, conta a pagar, baixa confirmada de lote, acesso móvel e bloqueio de produção.');
}finally{await browser.close();}
