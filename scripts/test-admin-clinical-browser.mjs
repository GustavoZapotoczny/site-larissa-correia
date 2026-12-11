import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { browser, auth, fixture, enroll, observed, origin, redact, showMfa, snapshot, verify, watch } from './admin-browser-fixtures.mjs';
import { container, profA, removeAccount, sql } from './admin-local-fixtures.mjs';

assert.match(container, /^supabase_db_icon-v\d+-homologacao$/);
const patientId = randomUUID(), appointment = randomUUID();
const name = 'Paciente Fictício Clínica V15 ' + patientId.slice(0,6);
const complaint = 'Queixa sintética para validar o fluxo clínico.';
const clinicalPath = '/admin/prontuarios';
const button = (page, name) => page.getByRole('button',{name,exact:typeof name==='string'});
const heading = (page,name) => page.getByRole('heading',{name,exact:true});
let dentist, owner;
const future = sql(`select to_char(day,'YYYY-MM-DD') from generate_series(current_date-60,current_date-40,interval '1 day') day
  where not exists(select 1 from booking.appointments where professional_id='${profA}' and occupied &&
  tstzrange((day::date+time '10:00') at time zone 'America/Sao_Paulo',(day::date+time '10:30') at time zone 'America/Sao_Paulo','[)'))
  order by day limit 1;`);
function seed() {
  sql(`begin; insert into booking.patients(id,full_name,social_name,phone)
    values ('${patientId}','${name}','Paciente Fictício Clínica','+5510000000799');
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
    select '${appointment}','${patientId}','${profA}','20000000-0000-4000-8000-000000000001',start_at,start_at+interval '30 minutes',
      tstzrange(start_at,start_at+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v15','solicitado'
      from (select '${future} 10:00:00 America/Sao_Paulo'::timestamptz as start_at) t;
    update booking.appointments set status='confirmado' where id='${appointment}'; commit;`);
}
async function enter(page, user) {
  await page.goto(origin+'/admin/login');
  await showMfa(page,user,true);
  await verify(page,(await enroll(page)).secret);
}
async function wire(page, action, expected) {
  const receiving = page.waitForResponse((response) => response.url().endsWith('/api/admin/clinico'));
  await button(page, action).click();
  const response = await receiving;
  assert.equal(response.status(),expected,action);
  assert.match(response.headers()['cache-control'],/no-store/);
}
try {
  seed();
  const context = await browser.newContext({viewport:{width:1440,height:980},locale:'pt-BR',reducedMotion:'reduce'});
  context.setDefaultTimeout(25000);
  const page = await context.newPage();
  watch(page);
  dentist = await fixture('dentista');
  sql(`update booking.admin_users set permissions=permissions||array[
    'clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum']
    where user_id='${dentist.id}' and role='profissional' and professional_id='${profA}';`);

  await page.goto(origin+'/admin/login');
  await showMfa(page,dentist,true);
  await page.goto(origin+clinicalPath);
  await page.waitForURL(origin+'/admin/mfa');
  await verify(page,(await enroll(page)).secret);
  await page.goto(origin+clinicalPath);
  await heading(page,'Prontuários').waitFor();
  await page.getByLabel('Buscar pelo nome').fill(name);
  await wire(page,'Buscar',200);
  const profileLink = page.locator('a[href="' + clinicalPath + '/' + patientId + '"]');
  await profileLink.waitFor();
  await page.goto(origin+'/admin/pacientes/'+patientId);
  await page.getByRole('link',{name:'Abrir prontuário e odontograma'}).click();
  await heading(page,'Paciente Fictício Clínica').waitFor();

  await page.goto(origin+'/admin/agenda?data='+future);
  const agendaAppointment = page.getByRole('button',{name:new RegExp('Paciente Fictício Clínica')});
  await agendaAppointment.waitFor();
  await agendaAppointment.click();
  await page.getByRole('link',{name:'Abrir prontuário',exact:true}).click();
  await page.getByText('Atendimento da Agenda Pro',{exact:false}).waitFor();
  await button(page,'Criar rascunho').click();
  assert.equal(await page.getByLabel('Atendimento vinculado').inputValue(),appointment);
  await page.getByLabel('Queixa principal').fill(complaint);
  await page.getByLabel('Avaliação clínica').fill('Avaliação fictícia para demonstração.');
  await wire(page,'Salvar rascunho',200);
  console.log('Rascunho criado pela Agenda Pro.');
  await button(page,'Editar rascunho').click();
  await page.getByRole('textbox',{name:'Evolução clínica',exact:true}).fill('Acompanhamento fictício registrado.');
  await wire(page,'Salvar rascunho',200);
  await page.locator('article > dl').getByText('Acompanhamento fictício registrado.',{exact:true}).waitFor();
  await button(page,'Finalizar registro').click();
  await wire(page,'Confirmar finalização',200);
  await page.getByText('Finalizado',{exact:true}).waitFor();
  await button(page,'Adicionar adendo').click();
  await page.getByLabel('Motivo do adendo').fill('Complementar o atendimento fictício.');
  await page.getByLabel('Correção ou complemento').fill('Adendo de homologação.');
  await wire(page,'Salvar adendo',200);
  await heading(page,'Adendo ao registro 1').waitFor();
  await snapshot(page,'01-prontuario');

  await button(page,'Anamnese').click();
  await button(page,'Preencher anamnese').click();
  await page.getByLabel('Resposta · Alergias').selectOption('sim');
  await page.getByLabel('Detalhes · Alergias').fill('Alergia fictícia informada no teste.');
  await page.getByLabel('Resposta · Gestação').selectOption('nao-aplicavel');
  await wire(page,'Salvar versão',200);
  await page.getByText('Informações destacadas da versão atual').waitFor();
  await button(page,'Revisar anamnese').click();
  await page.getByLabel('Resposta · Diabetes').selectOption('nao');
  await wire(page,'Salvar versão',200);
  await page.getByText('Versão 2',{exact:true}).waitFor();
  await page.getByText('Versão 1',{exact:true}).click();
  await snapshot(page,'02-anamnese');

  await button(page,'Evolução clínica').click();
  await button(page,'Criar rascunho').click();
  await page.getByLabel('Queixa principal').fill('Evolução fictícia vinculada ao odontograma.');
  await wire(page,'Salvar rascunho',200);
  await page.locator('article > dl').getByText('Evolução fictícia vinculada ao odontograma.',{exact:true}).waitFor();
  await button(page,'Odontograma').click();
  const tooth16 = button(page,'Dente 16');
  await tooth16.focus();
  await page.keyboard.press('Enter');
  await heading(page,'Histórico do dente 16').waitFor();
  const oclusal = page.getByRole('group',{name:'Mapa de superfícies do dente 16'}).getByRole('button',{name:'Oclusal',exact:true});
  await oclusal.focus();
  await page.keyboard.press('Space');
  assert.equal(await oclusal.getAttribute('aria-pressed'),'true');
  assert.ok(await page.getByRole('checkbox',{name:'Oclusal',exact:true}).isChecked());
  await button(page,'Mista').click();
  assert.equal(await page.locator('[data-dentition="permanent"] .adm-tooth').count(),32);
  assert.equal(await page.locator('[data-dentition="primary"] .adm-tooth').count(),20);
  await wire(page,'Salvar registro do dente',200);
  await page.getByText('Cárie · Observado',{exact:true}).waitFor();
  await page.getByRole('combobox',{name:/^Situação/}).selectOption('planned');
  await wire(page,'Salvar registro do dente',200);
  await page.getByText('Cárie · Planejado',{exact:true}).waitFor();
  await button(page,'Decídua').click();
  await button(page,'Dente 55').click();
  await page.getByRole('checkbox',{name:'Oclusal',exact:true}).check();
  await wire(page,'Salvar registro do dente',200);
  await page.getByText('Cárie · Planejado',{exact:true}).waitFor();
  await page.reload();
  await heading(page,'Paciente Fictício Clínica').waitFor();
  await button(page,'Odontograma').click();
  await button(page,/^Dente 16/).click();
  await page.getByText('Cárie · Observado',{exact:true}).waitFor();
  await page.getByLabel('Filtrar histórico por superfície').selectOption('M');
  await page.getByText('Sem registros para esta seleção.').waitFor();
  await page.getByLabel('Filtrar histórico por superfície').selectOption('O');
  await page.getByText('Cárie · Observado',{exact:true}).waitFor();
  assert.equal(sql(`select status from booking.appointments where id='${appointment}';`),'confirmado');
  assert.equal(sql(`select state||':'||version from booking.clinical_records where appointment_id='${appointment}' and state='final' and parent_id is null;`),'final:3');
  await button(page,'Mista').click();
  await page.locator('#clinical-teeth').scrollIntoViewIfNeeded();
  await snapshot(page,'03-odontograma',[page.locator('.adm-profile')]);

  await button(page,'Ativar tema escuro').click();
  await button(page,'Ativar tema claro').waitFor();
  for (const width of [360,390,768]) {
    await page.setViewportSize({width,height:850});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.equal(await page.evaluate((needle) =>
    JSON.stringify(localStorage).includes(needle) || JSON.stringify(sessionStorage).includes(needle) ||
    performance.getEntriesByType('resource').some(({name})=>name.includes(needle)),complaint),false);
  const deniedOrigin = await context.request.post(origin+'/api/admin/clinico',{headers:{Origin:'http://example.invalid'},data:{query:name}});
  assert.equal(deniedOrigin.status(),403);

  const forbidden = await browser.newContext();
  forbidden.setDefaultTimeout(25000);
  const privatePage = await forbidden.newPage();
  watch(privatePage);
  owner = await fixture('administrador');
  await enter(privatePage,owner);
  await privatePage.goto(origin+clinicalPath+'/'+patientId);
  await privatePage.waitForURL(origin+'/admin/acesso-negado');
  const denied = await forbidden.request.post(origin+'/api/admin/clinico',{headers:{Origin:origin},data:{query:name}});
  assert.equal(denied.status(),403);
  assert.deepEqual(observed,[]);
  console.log('✓ Chromium com MFA real, vínculos Perfil/Agenda, três superfícies clínicas, persistência, teclado, larguras 360/390/768 e bloqueios.');
} catch (error) {
  process.exitCode=1;
  console.error(redact(error.stack ?? error.message));
  if (observed.length) console.error(observed);
} finally {
  await browser.close();
  if (owner) await removeAccount(auth,owner);
  // O autor continua referenciado pela trilha clínica fictícia. Desativa o acesso sem apagar o histórico.
  if (dentist) sql(`update booking.admin_users set active=false where user_id='${dentist.id}';`);
}
