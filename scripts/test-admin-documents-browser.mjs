import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { container, profA, sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v\d+-homologacao$/);
const root='/admin/documentos-clinicos';
const api='/api/admin/documentos';
const patient=randomUUID(), appointment=randomUUID(), record=randomUUID();
const name='Pessoa Fictícia Documentos '+patient.slice(0,6);
const working=mkdtempSync(join(tmpdir(),'icon-doc-pdf-'));
const users=[];
const button=(page,text)=>page.getByRole('button',{name:text,exact:true});
const field=(page,text)=>page.getByLabel(text);
async function enter(role, grants, clinicalActor=false) {
  const context=await browser.newContext({viewport:{width:1440,height:980},locale:'pt-BR',reducedMotion:'reduce'});
  context.setDefaultTimeout(16000);
  const page=await context.newPage();
  watch(page);
  const account=await fixture(role);
  users.push(account);
  if (grants.length) sql(`update booking.admin_users set permissions=permissions||array[${grants.map((value)=>"'"+value+"'").join(',')}]
    where user_id='${account.id}';`);
  if (clinicalActor) seed(account.id);
  await page.goto(origin+'/admin/login');
  await showMfa(page,account,true);
  await verify(page,(await enroll(page)).secret);
  return {context,page};
}
function seed(author) {
  sql(`begin;
    insert into booking.patients(id,full_name,phone) values('${patient}','${name}','+5510000000730');
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
      select '${appointment}','${patient}','${profA}','20000000-0000-4000-8000-000000000001',start_at,start_at+interval '30 minutes',
      tstzrange(start_at,start_at+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v151','solicitado'
      from (select now()-interval '1 hour' - make_interval(secs=>floor(random()*600000)) as start_at) t;
    update booking.appointments set status='confirmado' where id='${appointment}';
    insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at,left_at)
      select id,professional_id,starts_at-interval '9 minutes',starts_at,starts_at+interval '14 minutes',starts_at+interval '21 minutes'
      from booking.appointments where id='${appointment}';
    insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
      values('${record}','${patient}','${profA}','${appointment}','${author}','final',
      '{"complaint":"Queixa fictícia","history":"","assessment":"","diagnoses":"","procedures":"","evolution":"","observations":""}');
    insert into booking.clinical_record_versions(record_id,version,operation,author_id,content)
      select id,1,'finalize',author_id,jsonb_build_object('fields',content,'appointment',appointment_id,'state',state)
      from booking.clinical_records where id='${record}';
    commit;`);
}
async function begin(page,kind) {
  const location=root+(kind==='attendance' ? '?atendimento='+appointment : '');
  await page.goto(origin+location);
  await page.getByRole('heading',{name:'Documentos Clínicos',exact:true}).waitFor();
  if (kind!=='attendance') await button(page,'Novo documento').click();
  await field(page,'Tipo de documento').selectOption(kind);
  if (kind!=='attendance') await field(page,'Nome do paciente').fill(name);
  await button(page,'Buscar atendimentos').click();
  await field(page,'Atendimento').waitFor();
}
async function write(page,label) {
  const pending=page.waitForResponse((response)=>response.url()===origin+api);
  await button(page,label).click();
  const response=await pending;
  assert.equal(response.status(),200,label);
  assert.match(response.headers()['cache-control'],/no-store/);
}
async function pdf(context,id,token,minimumPages=1,version='') {
  const response=await context.request.get(origin+api+'/'+id+'/pdf'+version);
  assert.equal(response.status(),200);
  assert.match(response.headers()['content-type'],/application\/pdf/);
  assert.match(response.headers()['cache-control'],/no-store/);
  assert.match(response.headers()['content-disposition'],/^attachment/);
  const data=await response.body();
  assert.equal(data.subarray(0,5).toString(),'%PDF-');
  const path=join(working,id+'.pdf');
  writeFileSync(path,data,{mode:0o600});
  const info=execFileSync('pdfinfo',[path],{encoding:'utf8'});
  assert.match(info,/Page size:\s+595\.[0-9]+ x 841\.[0-9]+ pts \(A4\)/);
  const number=Number(info.match(/^Pages:\s+(\d+)/m)?.[1]);
  assert.ok(number>=minimumPages);
  const text=execFileSync('pdftotext',['-layout',path,'-'],{encoding:'utf8'});
  assert.ok(text.includes(token), 'O PDF não contém o texto fictício esperado.');
  assert.equal(text.match(/MODELO FICTÍCIO — SEM VALIDADE/g)?.length,number);
  return text;
}
async function capture(page,name) {
  await page.evaluate(()=>window.scrollTo(0,0));
  await snapshot(page,name,[page.locator('.adm-profile')]);
}

try {
  const rxGrant=['clinical.read','documents.clinical','documents.write','documents.finalize','documents.cancel'];
  const {context,page}=await enter('dentista',rxGrant,true);
  await begin(page,'prescription');
  const contents=['Medicamento informado','Concentração','Apresentação','Posologia','Via de administração','Duração','Quantidade'];
  await button(page,'Adicionar medicamento').click();
  for (const [index,label] of contents.entries()) {
    for (let item=0; item<2; item++) {
      await field(page,label).nth(item).fill(index===0 ? 'Medicamento Fictício '+(item+1) : ('Registro fictício de '+label+'. ').repeat(8));
    }
  }
  await field(page,'Orientações complementares').fill('Texto fictício longo para testar o fluxo de paginação. '.repeat(34));
  await write(page,'Salvar e visualizar rascunho');
  await page.waitForURL(/documentos-clinicos\/[a-f\d-]{36}$/);
  const prescriptionId=new URL(page.url()).pathname.split('/').at(-1);
  await page.getByRole('article',{name:'Prévia de impressão'}).waitFor();
  const prescription=await pdf(context,prescriptionId,'Medicamento Fictício 2',2);
  for (const label of ['CRO e UF','Concentração','Apresentação','Via de administração','Duração','Quantidade','Assinatura profissional']) {
    assert.ok(prescription.includes(label),label);
  }
  if (process.env.ADMIN_CAPTURE_ONLY==='01-receituario-pdf' && process.env.ADMIN_SCREENSHOTS_DIR) {
    execFileSync('pdftoppm',['-f','1','-l','1','-r','135','-singlefile','-png',join(working,prescriptionId+'.pdf'),
      join(process.env.ADMIN_SCREENSHOTS_DIR,'01-receituario-pdf')]);
  } else await capture(page,'01-receituario-previa');
  await button(page,'Finalizar para teste').click();
  await write(page,'Confirmar finalização');
  await page.getByRole('button',{name:'Cancelar documento'}).waitFor();
  await button(page,'Cancelar documento').click();
  await field(page,'Motivo do cancelamento').fill('Revisão fictícia do receituário.');
  await write(page,'Confirmar cancelamento');
  await page.getByText('Documento cancelado. O histórico continua disponível.').waitFor();
  assert.match(await pdf(context,prescriptionId,'Medicamento Fictício 2',2,'?versao=2'),/CANCELADO/);

  await begin(page,'certificate');
  await field(page,'Período de afastamento determinado pelo profissional').fill('Período determinado em atendimento fictício.');
  await field(page,'Observações autorizadas').fill('Observação fictícia autorizada.');
  await write(page,'Salvar e visualizar rascunho');
  await page.waitForURL(/documentos-clinicos\/[a-f\d-]{36}$/);
  const certificateId=new URL(page.url()).pathname.split('/').at(-1);
  await pdf(context,certificateId,'Observação fictícia autorizada.');
  const inline=await context.request.get(origin+api+'/'+certificateId+'/pdf?modo=imprimir');
  assert.equal(inline.status(),200);
  assert.match(inline.headers()['content-disposition'],/^inline/);
  const anonymous=await browser.newContext();
  assert.equal((await anonymous.request.get(origin+api+'/'+certificateId+'/pdf')).status(),403);
  await anonymous.close();
  await capture(page,'02-atestado-previa');

  const receptionGrant=['documents.attendance','documents.write','documents.finalize'];
  const receptionist=await enter('recepcao',receptionGrant);
  await begin(receptionist.page,'attendance');
  await write(receptionist.page,'Salvar e visualizar rascunho');
  await receptionist.page.waitForURL(/documentos-clinicos\/[a-f\d-]{36}$/);
  const attendanceId=new URL(receptionist.page.url()).pathname.split('/').at(-1);
  await button(receptionist.page,'Finalizar para teste').click();
  await write(receptionist.page,'Confirmar finalização');
  await receptionist.page.getByText('Finalizado para teste · Versão 2',{exact:true}).waitFor();
  const attendancePdf=await pdf(receptionist.context,attendanceId,'Permanência efetiva');
  assert.match(attendancePdf,/30 minutos/);
  assert.doesNotMatch(attendancePdf,/0 h|0 s(?!egundos)/);
  assert.equal((await receptionist.context.request.get(origin+api+'/'+prescriptionId+'/pdf')).status(),404);
  assert.equal((await receptionist.context.request.get(origin+api+'/'+certificateId+'/pdf')).status(),404);
  await capture(receptionist.page,'03-declaracao-previa');
  await receptionist.page.goto(origin+root);
  await receptionist.page.getByRole('heading',{name:'Histórico de documentos'}).waitFor();
  const history=receptionist.page.getByRole('table',{name:'Histórico de documentos'});
  assert.equal(await history.getByRole('cell',{name:'Receituário odontológico',exact:true}).count(),0);
  await history.getByRole('cell',{name:'Declaração de comparecimento e horas',exact:true}).first().waitFor();

  await receptionist.page.setViewportSize({width:390,height:860});
  assert.ok(await receptionist.page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.deepEqual(observed,[]);
  console.log('✓ Chromium e MFA com os três documentos, PDF A4 paginado, marca por página, impressão, histórico e recusa de PDF indevido.');
} catch (error) {
  process.exitCode=1;
  console.error(redact(error.stack ?? error.message));
  if (observed.length) console.error(observed);
} finally {
  await browser.close();
  for (const user of users) sql(`update booking.admin_users set active=false where user_id='${user.id}';`);
  rmSync(working,{recursive:true,force:true});
}
