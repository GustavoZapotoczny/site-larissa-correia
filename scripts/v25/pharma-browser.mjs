import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

export async function testPharma({page,origin,fixtures}){
  assert.equal(new URL(origin).hostname,'127.0.0.1');
  const output=process.env.ICON_PHARMA_OUTPUT??'docs/v25.12';
  if(output!=='off')mkdirSync(output,{recursive:true});
  const path=origin+'/admin/documentos-clinicos';
  const button=name=>page.getByRole('button',{name,exact:true});
  const sheet=page.locator('dialog.ph-sheet');
  async function capture(name){
    if(output==='off')return;
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
  }
  async function fit(locator){
    for(const width of [360,390,768,1024,1440]){
      await page.setViewportSize({width,height:980});
      assert.ok(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width);
    }
  }
  await page.goto(path);
  await button('Medicamentos e modelos').click();
  await page.locator('.ph-grid article').first().waitFor();
  const cards=page.locator('.ph-grid article');
  assert.equal(await cards.count(),67);
  const query=page.getByPlaceholder('Medicamento, princípio ativo, DCB ou categoria');
  const category=page.locator('.ph-catalog select');
  for(let n=1;n<=12;n++){
    await category.selectOption(String(n));
    assert.ok(await cards.count());
  }
  await category.selectOption('');
  await fit(page.locator('.ph-grid'));
  await page.locator('.ph-title').evaluate(el=>el.scrollIntoView({block:'start'}));
  await capture('01-catalogo');
  await query.fill('transamin');
  assert.equal(await cards.count(),1);
  await query.fill('Acido tranexamico');
  assert.equal(await cards.count(),1);
  await button('Favorito · Ácido tranexâmico').click();
  await page.locator('.ph-star[aria-pressed=true]').waitFor();
  await page.reload();
  await button('Medicamentos e modelos').click();
  await button('Favoritos').click();
  await page.locator('.ph-star[aria-pressed=true]').waitFor();
  await button('Consultar').press('Enter');
  await sheet.waitFor();
  assert.equal(await sheet.getByText(/Impressa/).count(),2);
  assert.equal(await button('Adicionar à minha biblioteca').count(),0);
  await fit(sheet);
  await capture('02-ficha');
  await sheet.locator('summary').filter({hasText:'Registrar revisão'}).click();
  await sheet.locator('textarea').fill('Conferência acadêmica fictícia');
  await button('Registrar versão').click();
  await sheet.locator('.ph-state',{hasText:'Em revisão'}).waitFor();
  await page.keyboard.press('Escape');
  await sheet.waitFor({state:'hidden'});
  await button('Ativar tema escuro').click();
  await button('Consultar').click();
  await sheet.waitFor();
  await fit(sheet);
  await button('Fechar').click();
  await button('Ativar tema claro').click();
  console.log('OK 12 capítulos, busca por nome e marca, apresentações, favorito persistente, ficha, revisão e temas.');
  const lineage=fixtures.clinical.appointments.find(a=>a.id===fixtures.appointment).lineage_id;
  await page.goto(path+'?tipo=prescription&atendimento='+lineage);
  const card=page.locator('.rx-cards .rx-card').first();
  const input=card.getByRole('combobox',{name:'Medicamento',exact:true});
  await input.fill('ibuprofeno');
  await input.press('Enter');
  await sheet.waitFor();
  assert.equal(await button('Usar esta apresentação').count(),0);
  await page.keyboard.press('Escape');
  for(const name of ['Princípio ativo (DCB)','Posologia','Duração','Quantidade'])assert.equal(await card.getByLabel(name,{exact:true}).inputValue(),'');
  await page.getByText(/Conferir anamnese/).click();
  await page.getByText(/Ausência de alerta/).waitFor();
  await page.getByText(/Exemplo fictício em uso/).waitFor();
  await page.getByText(/Gestação · Não informado/).waitFor();
  await page.getByText(/Conferir anamnese/).click();
  await card.getByLabel('Princípio ativo (DCB)').fill('Teste A + Teste B');
  await button('Adicionar medicamento').click();
  await page.getByLabel('Princípio ativo (DCB)').last().fill('Téste b');
  await page.getByText(/Possível duplicidade/).waitFor();
  await button('Remover item 2').click();
  await card.getByLabel('Princípio ativo (DCB)').fill('');
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  await input.click();
  await page.getByRole('option',{name:/Consultar ficha/}).first().waitFor();
  await capture('03-integracao');
  const doc=fixtures.documents.prescription.id;
  await page.goto(path+'/'+doc);
  await button('Arquivar modelo no prontuário').click();
  await page.getByText(/Modelo arquivado/).waitFor();
  await page.reload();
  await page.getByText(/Modelo arquivado/).waitFor();
  const download=await page.request.get(path.replace('/admin/documentos-clinicos','/api/admin/documentos')+'/'+doc+'/pdf?comprovante=1&versao=2');
  assert.equal(download.status(),200);
  assert.match(download.headers()['content-type'],/application\/pdf/);
  assert.equal((await download.body()).subarray(0,4).toString(),'%PDF');
  console.log('OK rascunho, consulta sem preenchimento, duplicidade, dados ausentes, arquivo e PDF vinculados.');
}
