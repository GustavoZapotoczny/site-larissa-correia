import assert from 'node:assert/strict';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

// Somente sessão de teste local com dados sintéticos e evolução finalizada.
export async function testPrescription({page,origin,output,lineage}){
  assert.equal(new URL(origin).hostname,'127.0.0.1');
  const stamp=randomUUID().slice(0,6);
  const name='Exemplo fictício '+stamp;
  const active='Substância de teste '+stamp;
  const button=(name)=>page.getByRole('button',{name,exact:true});
  const dlg=page.locator('.rx-dialog');
  const card=page.locator('.rx-cards .rx-card').first();
  const field=(parent,name)=>parent.getByLabel(name,{exact:true});
  const photo=async (locator,name)=>{
    if(!output)return;
    await page.evaluate(()=>document.fonts.ready);
    await locator.screenshot({path:join(output,name+'.png'),animations:'disabled'});
  };
  async function alignment(parent){
    const rows=await parent.locator('.rx-pair:visible').evaluateAll(pairs=>pairs.map(el=>
      [...el.querySelectorAll('input,select')].map(f=>Math.round(f.getBoundingClientRect().top))));
    assert.ok(rows.length&&rows.every(row=>new Set(row).size===1),'Campos desalinhados');
  }
  async function widthCheck(locator){
    for(const width of [360,390,768,1024,1440,1920]){
      await page.setViewportSize({width,height:950});
      assert.ok(await locator.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),'Largura '+width);
    }
    await page.setViewportSize({width:1440,height:1320});
  }
  async function essential(title,dcb,category='simple'){
    await dlg.getByPlaceholder('Digite o nome comercial ou genérico').fill(title);
    await dlg.getByPlaceholder('Nome oficial do princípio ativo').fill(dcb);
    await dlg.getByPlaceholder('Ex.: ___ mg').fill('Valor fictício');
    await dlg.locator('select').first().selectOption('Comprimido');
    await dlg.locator('select').nth(1).selectOption(category);
  }
  async function save(){
    await button('Salvar medicamento').click();
    await dlg.waitFor({state:'hidden'});
  }
  async function picker(locator,name){
    await locator.click();
    assert.ok(await locator.evaluate(el=>el.matches(':open')));
    await photo(dlg,name);
    await page.keyboard.press('Escape');
  }
  const path=origin+'/admin/documentos-clinicos';
  await page.goto(path);
  await button('Medicamentos e modelos').click();
  await button('Novo medicamento').click();
  await dlg.waitFor();
  await widthCheck(dlg);
  await alignment(dlg);
  assert.ok(!await dlg.locator('details').evaluate(el=>el.open));
  await photo(dlg,'01-novo-medicamento');
  await picker(dlg.locator('select').first(),'02-formas');
  await button('Salvar medicamento').click();
  await dlg.locator('[aria-invalid=true]').first().waitFor();
  assert.equal(await dlg.locator('[aria-invalid=true]').count(),5);
  assert.ok(await dlg.locator('input').first().evaluate(el=>el===document.activeElement));
  await photo(dlg,'03-validacao');
  await essential(name,active);
  await save();
  await page.reload();
  await button('Medicamentos e modelos').click();
  await button('Meus medicamentos').click();
  const row=page.locator('.rx-entry').filter({hasText:name}).first();
  await row.waitFor();
  const action=async label=>{
    const response=page.waitForResponse(r=>r.url().endsWith('/api/admin/documentos')&&r.request().postDataJSON()?.data?.op==='save');
    await row.getByRole('button',{name:label,exact:true}).click();
    assert.equal((await response).status(),200);
    await page.waitForLoadState('networkidle');
  };
  await action('Favorito');
  await button('Favoritos').click();
  await row.waitFor();
  await action('Duplicar');
  await page.locator('.rx-entry').filter({hasText:'Cópia · '+name}).getByRole('button',{name:'Arquivar'}).click();
  await page.locator('.rx-entry').filter({hasText:'Cópia · '+name}).waitFor({state:'hidden'});
  await button('Histórico').click();
  await page.getByText('Arquivado',{exact:false}).first().waitFor();
  console.log('OK cadastro mínimo, validação, favoritos, arquivo, duplicação e histórico.');
  const visit=path+'?tipo=prescription&atendimento='+lineage;
  await page.goto(visit);
  await card.waitFor();
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  await alignment(card);
  await photo(card,'04-prescricao');
  await widthCheck(card);
  const search=card.getByPlaceholder('Buscar na minha biblioteca...');
  await search.fill(name);
  await page.getByRole('option',{name:new RegExp(stamp)}).first().waitFor();
  await search.fill(active);
  await search.press('Enter');
  assert.equal(await field(card,'Princípio ativo (DCB)').inputValue(),active);
  await field(card,'Concentração').fill('Editado apenas no rascunho');
  await page.getByLabel('Orientações complementares (opcional)').fill('Rascunho de teste');
  await button('Adicionar medicamento').click();
  await button('+ Novo').last().click();
  await essential('Segundo item '+stamp,'Outra substância '+stamp);
  await dlg.locator('summary').click();
  await alignment(dlg);
  await photo(dlg,'05-padrao');
  await picker(field(dlg,'Unidade'),'06-unidades');
  for(const [i,choices] of [
    ['Comprimido','Cápsula','Solução','Suspensão','Gel','Pomada','Creme','Spray','Outra'],
    ['simple','antimicrobial','controlled'],['Comprimidos','Cápsulas','mL','Gotas','Frascos','Tubos','Outra'],
    ['Oral','Tópica','Sublingual','Outra'],['Horas','Dias','Semanas','Outra']
  ].entries()){
    const select=dlg.locator('select').nth(i);
    assert.deepEqual(await select.evaluate(el=>Array.from(el.options,o=>o.value)),['',...choices]);
    for(const value of choices){
      await select.selectOption(value);
      assert.equal(await select.inputValue(),value);
    }
    await select.selectOption(choices[0]);
  }
  for(const [i,value] of [[0,'Forma de teste'],[2,'Unidade de teste'],[3,'Via de teste'],[4,'Período de teste']]){
    await dlg.locator('select').nth(i).selectOption('Outra');
    await dlg.getByPlaceholder('Especifique').last().fill(value);
  }
  await field(dlg,'Quantidade habitual').fill('1');
  await field(dlg,'Duração').fill('1');
  await field(dlg,'Posologia habitual').fill('Somente teste. Não administrar.');
  await save();
  assert.equal(await field(card,'Concentração').inputValue(),'Editado apenas no rascunho');
  assert.equal(await page.getByLabel('Orientações complementares (opcional)').inputValue(),'Rascunho de teste');
  const next=page.locator('.rx-cards .rx-card').last();
  assert.equal(await next.getByPlaceholder('Especifique').count(),4);
  assert.equal(await field(next,'Posologia').inputValue(),'Somente teste. Não administrar.');
  await button('Salvar e visualizar rascunho').click();
  await page.getByText('Informe a posologia.',{exact:true}).waitFor();
  assert.equal(await field(card,'Concentração').inputValue(),'Editado apenas no rascunho');
  await field(card,'Quantidade').fill('2');
  await field(card,'Unidade').selectOption('Comprimidos');
  await field(card,'Via de administração').selectOption('Oral');
  await field(card,'Duração').fill('1');
  await field(card,'Período').selectOption('Dias');
  await field(card,'Posologia').fill('Teste sem uso clínico');
  await page.getByLabel('Endereço residencial',{exact:true}).fill('Endereço de teste 00');
  await page.getByLabel('Idade (anos)',{exact:true}).fill('31');
  await page.getByLabel('Sexo',{exact:true}).selectOption('F');
  assert.equal(await page.getByLabel('CRO (UF-número)').inputValue(),'SP-99999999');
  await button('Ativar tema escuro').click();
  await card.evaluate(el=>el.scrollIntoView({block:'center'}));
  await photo(card,'07-prescricao-escura');
  await button('Ativar tema claro').click();
  await page.locator('summary').filter({hasText:'Salvar na biblioteca'}).click();
  await button('Salvar como novo').click();
  await page.getByText('Informe o nome do modelo.').waitFor();
  await page.getByLabel('Nome do modelo ou medicamento').fill('Dupla '+stamp);
  await button('Salvar como novo').click();
  await page.getByText('Versão salva na sua biblioteca.').waitFor();
  await page.getByLabel(/Revisei a identificação/).check();
  await button('Salvar e visualizar rascunho').click();
  await button('Revisar rascunho').waitFor();
  await page.goto(path);
  await button('Medicamentos e modelos').click();
  await button('Meus medicamentos').click();
  await row.getByRole('button',{name:'Editar'}).click();
  assert.equal(await dlg.getByPlaceholder('Ex.: ___ mg').inputValue(),'Valor fictício');
  await button('Cancelar').click();
  await button('Modelos de prescrição').click();
  await page.locator('.rx-entry').filter({hasText:'Dupla '+stamp}).getByRole('button',{name:'Editar'}).click();
  await button('Atualizar modelo v1').click();
  await page.getByText('Versão salva na sua biblioteca.').waitFor();
  console.log('OK seletores, personalização, preenchimento, rascunho, original, dados profissionais, modelo múltiplo, temas e larguras.');
}
