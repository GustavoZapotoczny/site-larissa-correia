import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { accounts, auth, browser, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { profA, removeAccount, sql } from './admin-local-fixtures.mjs';
import { agendaRead, available, exactButton as button, futureDay, safeAdminMask, services } from './agenda-browser-actions.mjs';

const stem='Pessoa Fictícia Cadastro '+randomUUID().slice(0,6).replace(/[0-9]/g,(digit)=>String.fromCharCode(107+Number(digit)));
const label=(page,name)=>page.getByLabel(name,{exact:true});
const heading=(page,name)=>page.getByRole('heading',{name,exact:true});
const patientUrl='/admin/pacientes';
const mask=(page)=>[...safeAdminMask(page),page.locator('[data-private-patient]')];

async function enter(page,role) {
  await page.goto(origin+'/admin/login');
  await showMfa(page,await fixture(role),true);
  await verify(page,(await enroll(page)).secret);
}

async function picker(page, name) {
  const dialog=page.getByRole('dialog');
  await button(dialog,'Selecionar paciente cadastrado').click();
  await label(dialog,'Buscar no cadastro').fill(name);
  await button(dialog,'Buscar no cadastro').click();
  await button(dialog,'Selecionar '+name+' · Nome Social Revisado').click();
}

try {
  const context=await browser.newContext({viewport:{width:1440,height:980},locale:'pt-BR',reducedMotion:'reduce'});
  const page=await context.newPage();
  watch(page);
  await enter(page,'administrador');
  await page.goto(origin+patientUrl);
  await heading(page,'ICON Patients').waitFor();
  await page.getByRole('link',{name:'Novo paciente',exact:true}).click();
  await heading(page,'Novo paciente').waitFor();
  await snapshot(page,'02-formulario',mask(page));
  const fakePhone='10000'+String(Math.floor(Math.random()*900000)+100000);
  await label(page,'Nome completo').fill(stem);
  await label(page,'Nome social').fill('Nome Social Sintético');
  await label(page,'Data de nascimento').fill('1990-05-04');
  await label(page,'CPF (opcional)').fill('11111111111');
  await label(page,'Telefone com DDD').fill(fakePhone);
  await label(page,'Endereço').fill('Via Fictícia de Teste');
  await label(page,'CEP').fill('00000000');
  await button(page,'Salvar paciente').click();
  await page.getByRole('alert').getByText('Confira os dígitos do CPF.').waitFor();
  await label(page,'CPF (opcional)').clear();
  await button(page,'Salvar paciente').click();
  await heading(page,'Nome Social Sintético').waitFor();
  const id=new URL(page.url()).pathname.split('/').at(-1);
  assert.match(id,/^[a-f0-9-]{36}$/);
  assert.equal(sql(`select registration_completed_at is not null from booking.patients where id='${id}';`),'t');

  await button(page,'Editar cadastro').click();
  await label(page,'Nome social').fill('Nome Social Revisado');
  await button(page,'Salvar paciente').click();
  await heading(page,'Nome Social Revisado').waitFor();
  await page.reload();
  await heading(page,'Nome Social Revisado').waitFor();
  await page.getByText('Cadastro atualizado',{exact:true}).waitFor();
  await page.goto(origin+patientUrl+'/novo');
  await label(page,'Nome completo').fill('Pessoa Fictícia Possível Duplicidade');
  await label(page,'Data de nascimento').fill('1990-05-04');
  await label(page,'Telefone com DDD').fill(fakePhone);
  await button(page,'Salvar paciente').click();
  await page.getByRole('alert').getByText('Possíveis cadastros duplicados').waitFor();
  await page.getByRole('alert').getByRole('link',{name:stem,exact:true}).click();
  await heading(page,'Nome Social Revisado').waitFor();

  const day=await futureDay(page,async(date)=>(await available(page,date,services.short,profA)).includes('09:00'));
  await page.goto(origin+'/admin/agenda?data='+day+'&nova=1');
  const agenda=page.getByRole('dialog');
  await agenda.getByRole('heading',{name:'Nova consulta',exact:true}).waitFor();
  await picker(page,stem);
  await label(agenda,'Profissional').selectOption(profA);
  await label(agenda,'Serviço').selectOption(services.short);
  await label(agenda,'Horário inicial').fill('09:00');
  await button(agenda,'Criar consulta').click();
  await agenda.waitFor({state:'hidden'});
  const linked=sql(`select count(*) from booking.appointments where patient_id='${id}';`);
  assert.equal(linked,'1');
  assert.ok((await agendaRead(page,day)).events.some(({title})=>title===stem));

  await page.goto(origin+'/admin/lista-de-espera');
  await button(page,'Adicionar à lista de espera').click();
  const waiting=page.getByRole('dialog');
  await picker(page,stem);
  await label(waiting,'Serviço desejado').selectOption(services.short);
  await label(waiting,'Profissional preferencial').selectOption(profA);
  await button(waiting,'Salvar entrada').click();
  await waiting.waitFor({state:'hidden'});
  assert.equal(sql(`select count(*) from booking.waiting_list where patient_id='${id}';`),'1');

  await page.goto(origin+patientUrl+'/'+id);
  await heading(page,'Nome Social Revisado').waitFor();
  assert.ok(await page.getByRole('region',{name:'Próximas consultas',exact:true}).isVisible());
  assert.ok(await page.getByRole('region',{name:'Lista de espera',exact:true}).isVisible());
  await snapshot(page,'03-perfil',mask(page));

  await page.goto(origin+patientUrl);
  await label(page,'Buscar paciente').fill(stem);
  await button(page,'Buscar').click();
  await page.getByRole('row').filter({hasText:stem}).waitFor();
  await snapshot(page,'01-central',mask(page));
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
  await page.getByRole('button',{name:'Ativar tema escuro'}).click();
  assert.equal(await page.locator('.adm-shell').getAttribute('data-theme'),'escuro');

  const finance=await browser.newPage();
  await enter(finance,'financeiro');
  await finance.goto(origin+patientUrl+'/'+id);
  await heading(finance,'Acesso negado').waitFor();
  assert.deepEqual(observed,[]);
  console.log('OK UI real de cadastro, edição, duplicidade, seleção na Agenda e lista, perfil, tema e barreira do Financeiro.');
} catch(error) {
  console.error(redact(error?.stack ?? error));
  process.exitCode=1;
} finally {
  await browser.close();
  for(const account of accounts.reverse()) await removeAccount(auth,account);
}
