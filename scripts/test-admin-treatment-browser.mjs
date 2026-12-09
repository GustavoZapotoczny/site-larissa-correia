import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync,mkdtempSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser,fixture,enroll,observed,origin,redact,showMfa,snapshot,verify,watch } from './admin-browser-fixtures.mjs';
import { container,profA,sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v\d+-homologacao$/);
const patient=randomUUID(), appointment=randomUUID(), record=randomUUID();
const unique=patient.slice(0,6).toUpperCase();
const name='Pessoa Fictícia Plano '+unique;
const procedureName='Procedimento fictício '+unique;
const secondName='Segundo procedimento fictício '+unique;
const root='/admin/orcamentos';
const api='/api/admin/orcamentos';
const temp=mkdtempSync(join(tmpdir(),'icon-v16-pdf-'));
const users=[];
const button=(page,text)=>page.getByRole('button',{name:text,exact:true});
const field=(page,text,options)=>page.getByLabel(text,options);
const heading=(page,text)=>page.getByRole('heading',{name:text,exact:true});
const moneyField=(page,text,value)=>field(page,text).fill(value);

async function enter(role,grants,seedClinical=false) {
  const context=await browser.newContext({viewport:{width:1440,height:980},locale:'pt-BR',reducedMotion:'reduce'});
  context.setDefaultTimeout(16000);
  const page=await context.newPage();
  watch(page);
  const user=await fixture(role);
  users.push(user);
  sql(`update booking.admin_users set permissions=permissions||array[${grants.map((grant)=>"'"+grant+"'").join(',')}]
      where user_id='${user.id}';`);
  if (seedClinical) seed(user.id);
  await page.goto(origin+'/admin/login');
  await showMfa(page,user,true);
  await verify(page,(await enroll(page)).secret);
  return {context,page};
}

function seed(actor) {
  sql(`begin;
    insert into booking.patients(id,full_name,phone) values('${patient}','${name}','+5510000000760');
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
      select '${appointment}','${patient}','${profA}','20000000-0000-4000-8000-000000000001',t,t+interval '30 minutes',
      tstzrange(t,t+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v16','solicitado'
      from generate_series(now()-interval '100 days',now()-interval '80 days',interval '1 day') t
      where not exists(select 1 from booking.appointments where professional_id='${profA}' and occupied &&
        tstzrange(t,t+interval '30 minutes','[)')) limit 1;
    update booking.appointments set status='confirmado' where id='${appointment}';
    insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
      values('${record}','${patient}','${profA}','${appointment}','${actor}','draft',
      '{"complaint":"Queixa exclusivamente fictícia","history":"","assessment":"","diagnoses":"","procedures":"","evolution":"","observations":""}');
    insert into booking.clinical_record_versions(record_id,version,operation,author_id,content)
      select id,1,'create',author_id,jsonb_build_object('fields',content,'appointment',appointment_id,'state',state)
      from booking.clinical_records where id='${record}';
    insert into booking.clinical_tooth_events(record_id,author_id,tooth,surfaces,stage,condition,notes)
      values('${record}','${actor}',16,array['O'],'planned','restoration','Observação FDI fictícia');
    commit;`);
}

async function invoke(page,label) {
  const pending=page.waitForResponse((response)=>response.url()===origin+api);
  await button(page,label).click();
  const response=await pending;
  assert.equal(response.status(),200,label);
  assert.match(response.headers()['cache-control'],/no-store/);
}
async function addProcedure(page,name,code) {
  await button(page,'Novo procedimento').click();
  await field(page,'Código interno').fill(code);
  await field(page,'Nome',{exact:true}).fill(name);
  await field(page,'Categoria').fill('Categoria de teste');
  await field(page,'Descrição').fill('Referência sintética');
  await field(page,'Valor de referência em reais').fill('100,01');
  await field(page,'Duração estimada em minutos').fill('30');
  await invoke(page,'Salvar procedimento');
  await page.getByRole('cell',{name,exact:true}).waitFor();
}
async function capture(page,label) {
  await page.evaluate(()=>window.scrollTo(0,0));
  await snapshot(page,label);
}

try {
  const admin=await enter('administrador',['procedures.write']);
  await admin.page.goto(origin+'/admin/procedimentos');
  await heading(admin.page,'Catálogo de procedimentos').waitFor();
  await addProcedure(admin.page,procedureName,'V16-A-'+unique);
  await addProcedure(admin.page,secondName,'V16-B-'+unique);
  const first=sql(`select id from booking.treatment_procedures where code='V16-A-${unique}';`);
  const second=sql(`select id from booking.treatment_procedures where code='V16-B-${unique}';`);

  const clinician=await enter('dentista',['clinical.read','plans.read','plans.write','budgets.read','budgets.write','budgets.decide','budgets.cancel'],true);
  const {page,context}=clinician;
  await page.goto(origin+'/admin/prontuarios/'+patient);
  await page.getByRole('link',{name:'Planejar tratamento',exact:true}).click();
  await heading(page,'Novo plano de tratamento').waitFor();
  await field(page,'Título do plano').fill('Plano fictício de continuidade');
  await invoke(page,'Salvar plano de tratamento');
  await heading(page,'Plano fictício de continuidade').waitFor();
  const plan=new URL(page.url()).pathname.split('/').at(-1);
  await button(page,'Importar do odontograma').click();
  await field(page,'Registro planejado no odontograma').selectOption({index:1});
  await field(page,'Procedimento do catálogo').selectOption(first);
  await field(page,'Quantidade').fill('2');
  await field(page,'Confirmo a importação deste planejamento').check();
  await invoke(page,'Salvar item do plano');
  await heading(page,procedureName).waitFor();
  await page.getByText('Dente 16 · Oclusal',{exact:true}).waitFor();
  await button(page,'Adicionar procedimento').click();
  await field(page,'Procedimento do catálogo').selectOption(second);
  await field(page,'Etapa').fill('2');
  await field(page,'Quantidade').fill('2');
  await field(page,'Observações clínicas do item').fill('Anotação fictícia restrita à equipe clínica.');
  await invoke(page,'Salvar item do plano');
  await heading(page,secondName).waitFor();
  await capture(page,'01-plano-tratamento');

  await page.getByRole('link',{name:'Criar orçamento deste plano',exact:true}).click();
  await heading(page,'Novo orçamento').waitFor();
  await moneyField(page,'Desconto geral em reais','0,03');
  await moneyField(page,'Entrada em reais','1,01');
  await field(page,'Quantidade de parcelas do saldo').fill('3');
  const until=sql("select ((now() at time zone 'America/Sao_Paulo')::date+15)::text;");
  await field(page,'Validade da proposta').fill(until);
  await invoke(page,'Salvar orçamento');
  await heading(page,'Proposta comercial').first().waitFor();
  await page.waitForURL(/orcamentos\/[a-f\d-]{36}$/);
  const budget=new URL(page.url()).pathname.split('/').at(-1);

  await invoke(page,'Apresentar proposta');
  await button(page,'Registrar aceitação').click();
  await page.getByRole('checkbox',{name:new RegExp('^'+secondName)}).uncheck();
  await field(page,'Manifestação de aceitação fictícia').fill('Aceitação parcial registrada durante o teste.');
  await invoke(page,'Confirmar aceitação fictícia');
  await page.getByText('Manifestação registrada',{exact:true}).waitFor();
  await page.getByText('Aprovado parcialmente · Versão 3',{exact:false}).waitFor();
  assert.equal(sql(`select count(*) from booking.treatment_plan_items where plan_id='${plan}' and performed_at is not null;`),'0');
  await capture(page,'02-orcamento');

  const endpoint=origin+api+'/'+budget+'/pdf';
  const document=await context.request.get(endpoint);
  assert.equal(document.status(),200);
  assert.match(document.headers()['content-type'],/application\/pdf/);
  assert.match(document.headers()['cache-control'],/no-store/);
  assert.match(document.headers()['content-disposition'],/^attachment/);
  const path=join(temp,'proposta.pdf');
  writeFileSync(path,await document.body(),{mode:0o600});
  const pdfInfo=execFileSync('pdfinfo',[path],{encoding:'utf8'});
  assert.match(pdfInfo,/Page size:\s+595\.[0-9]+ x 841\.[0-9]+ pts \(A4\)/);
  const pages=Number(pdfInfo.match(/^Pages:\s+(\d+)/m)?.[1]);
  assert.ok(pages>=2);
  const text=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
  assert.equal(text.match(/MODELO FICTÍCIO — SEM VALIDADE/g)?.length,pages);
  assert.match(text,/Aceitação comercial fictícia/);
  assert.match(text,/R\$\s*200,00/);
  assert.doesNotMatch(text,/Anotação fictícia restrita à equipe clínica/);
  if (process.env.ADMIN_SKIP_CAPTURES!=='1') {
    const target=process.env.ADMIN_SCREENSHOTS_DIR;
    assert.ok(target);
    mkdirSync(target,{recursive:true});
    execFileSync('pdftoppm',['-f','1','-l','1','-png','-singlefile','-scale-to','1500',path,join(target,'03-proposta-comercial')]);
  }
  assert.equal((await admin.context.request.get(endpoint)).status(),403);
  await page.goto(origin+root);
  await heading(page,'Orçamentos').waitFor();
  await page.getByRole('textbox',{name:'Paciente',exact:true}).fill(name);
  await field(page,'Situação').selectOption('partial');
  await invoke(page,'Buscar orçamentos');
  const filtered=page.getByRole('row').filter({hasText:name});
  await filtered.getByRole('cell',{name:'Aprovado parcialmente',exact:true}).waitFor();
  await page.setViewportSize({width:390,height:880});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.deepEqual(observed,[]);
  console.log('✓ Chromium com MFA: catálogo, importação FDI, orçamento, aprovação parcial, PDF A4 paginado, bloqueio de download e mobile.');
} catch (error) {
  process.exitCode=1;
  console.error(redact(error.stack ?? error.message));
  if (observed.length) console.error(observed);
} finally {
  await browser.close();
  for (const user of users) sql(`update booking.admin_users set active=false where user_id='${user.id}';`);
  rmSync(temp,{recursive:true,force:true});
}
