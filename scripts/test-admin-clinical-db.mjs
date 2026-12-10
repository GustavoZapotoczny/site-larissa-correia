import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database = process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database ?? '', /^icon_booking_test_[a-f0-9]{12}$/);
const args = ['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const literal = (value) => "'" + value.replaceAll("'", "''") + "'";
const json = (value) => literal(JSON.stringify(value)) + '::jsonb';
const statement = (input) => '\\set VERBOSITY sqlstate\n' + input;
function sql(input, expected) {
  const result = spawnSync('docker', args, { encoding:'utf8', input:statement(input), timeout:15000 });
  if (expected) {
    assert.notEqual(result.status,0);
    assert.match(result.stderr, new RegExp('ERROR:\\s+' + expected));
  } else assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
function race(input) {
  return new Promise((resolve, reject) => {
    const process = execFile('docker', args, {timeout:15000}, (error, stdout, stderr) => resolve({error,stdout,stderr}));
    process.stdin.on('error',reject);
    process.stdin.end(statement(input));
  });
}
assert.equal(sql("select current_database() || ':' || test_environment from booking.clinic_settings;"),database+':true');
const withDocuments = process.env.ICON_TEST_DOCUMENTS==='true';
assert.equal(sql("select exists(select 1 from supabase_migrations.schema_migrations where version='20261208190000');"),'t');
if (process.env.ICON_TEST_FINANCE==='true') {
  assert.equal(sql("select exists(select 1 from supabase_migrations.schema_migrations where version='20261209000100');"),'t');
}
assert.equal(sql(`select count(*) from public.clinical_before b where b.data is distinct from case b.kind
  when 'patient' then (select to_jsonb(p) from booking.patients p where p.id=b.id)
  when 'appointment' then (select to_jsonb(a) from booking.appointments a where a.id=b.id)
  when 'grant' then (select to_jsonb(u) from booking.admin_users u where u.user_id=b.id) end;`),'0');
assert.ok(Number(sql('select count(*) from public.clinical_before;'))>=3);

const profA = '10000000-0000-4000-8000-000000000001';
const profB = '10000000-0000-4000-8000-000000000002';
const service = '20000000-0000-4000-8000-000000000001';
const base = ['admin.access','agenda.read','admin.finance','patients.read','admin.plan.clinical'];
const clinical = ['clinical.read','clinical.create','clinical.draft.edit','clinical.finalize','clinical.addendum'];
const identities = Object.fromEntries([
  ['dentist','profissional',profA,clinical],
  ['other','profissional',profB,clinical],
  ['readOnly','profissional',profA,['clinical.read']],
  ['owner','proprietario',null,clinical],
  ['reception','recepcao',null,clinical],
  ['finance','operador',null,clinical],
].map(([name,role,professional,grants]) => {
  const id = randomUUID(), session = randomUUID();
  sql(`insert into auth.users(id) values ('${id}');
    insert into auth.sessions(id,user_id) values ('${session}','${id}');
    insert into booking.admin_users(user_id,role,professional_id,active,permissions)
    values ('${id}','${role}',${professional ? literal(professional) : 'null'},true,array[${[...base.filter((grant) => role !== 'operador' || grant !== 'agenda.read'),...grants].map(literal)}]);`);
  return [name,{id,session}];
}));
function session(role = 'dentist', aal = 'aal2') {
  const {id,session} = identities[role];
  return `set request.jwt.claims=${literal(JSON.stringify({sub:id,session_id:session,aal}))};set role authenticated;`;
}
function patientFixture(name, appointments) {
  const id = randomUUID();
  sql(`insert into booking.patients(id,full_name,phone) values ('${id}',${literal(name)},'+5510000000720');`);
  for (const appointment of appointments) {
    sql(`insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,
      protocol,source,privacy_notice_version,status)
      select '${appointment.id}','${id}','${appointment.prof}','${service}', start_at,start_at+interval '30 minutes',
      tstzrange(start_at,start_at+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment.id}','-','')),
      'seed-teste','qa-v15','solicitado' from generate_series(0,6) candidate
      cross join lateral (select date_trunc('minute',now())+interval '${appointment.hours} hours'+candidate*interval '1 day' as start_at) fixture
      where not exists(select 1 from booking.appointments a where a.professional_id='${appointment.prof}' and a.status in ('solicitado','confirmado')
        and a.occupied && tstzrange(start_at,start_at+interval '30 minutes','[)'))
        and not exists(select 1 from booking.schedule_blocks b where b.active and (b.professional_id is null or b.professional_id='${appointment.prof}')
          and b.occupied && tstzrange(start_at,start_at+interval '30 minutes','[)'))
      order by candidate limit 1;
      update booking.appointments set status='confirmado' where id='${appointment.id}' and ${Boolean(appointment.confirmed)};`);
  }
  return id;
}
const appointment = randomUUID(), otherAppointment = randomUUID();
const patient = patientFixture('Pessoa Sintética Clínica V15', [
  {id:appointment,prof:profA,hours:-175,confirmed:true},{id:otherAppointment,prof:profB,hours:-180,confirmed:true},
]);
const outside = patientFixture('Pessoa Sintética Fora do Escopo', [
  {id:randomUUID(),prof:profB,hours:185,confirmed:true},{id:randomUUID(),prof:profA,hours:190,confirmed:false},
]);

const read = (id=patient, role='dentist', aal='aal2') => session(role,aal)+`select booking_api.admin_clinical_read('${id}');`;
const write = (payload,key=randomUUID(),role='dentist',id=patient) =>
  session(role)+`select booking_api.admin_clinical_write('${id}','${key}',${json(payload)});`;
for (const role of ['anon','authenticated','service_role']) {
  for (const table of ['clinical_records','clinical_record_versions','clinical_anamneses','clinical_tooth_events','clinical_commands']) {
    sql(`set role ${role};select * from booking.${table};`,'42501');
  }
}
for (const role of ['owner','reception','finance']) sql(read(patient,role),'42501');
sql("set role anon;select booking_api.admin_clinical_list();",'42501');
sql(read(patient,'dentist','aal1'),'42501');
sql(read(outside),'BK009');
assert.equal(sql(session()+`select booking_api.admin_clinical_access('${outside}');`),'f');
assert.equal(sql(session()+`select booking_api.admin_clinical_access('${patient}');`),'t');
assert.equal(sql(session()+`select booking_api.admin_clinical_subject('${appointment}');`),patient);
sql(session()+`select booking_api.admin_clinical_subject('${otherAppointment}');`,'BK009');
assert.deepEqual(JSON.parse(sql(session()+"select booking_api.admin_clinical_list('Sintética');")).map(({id})=>id),[patient]);
console.log('✓ Migrations, preservação, AAL2, RLS, matriz clínica e escopo da Agenda.');

const content = { complaint:'Marcador sintético sigiloso',history:'',assessment:'',diagnoses:'',procedures:'',evolution:'',observations:'' };
const create = {op:'create', content, appointment};
sql(write(create,undefined,'readOnly'),'42501');
sql(write({...create,appointment:otherAppointment}),'BK009');
sql(write(create,undefined,'dentist',outside),'BK009');
const key = randomUUID();
const record = sql(write(create,key));
assert.equal(sql(write(create,key)),record);
sql(write({...create,content:{...content,complaint:'Diferente'}},key),'BK004');
assert.equal(JSON.parse(sql(read(patient,'other'))).records.length,0);
assert.equal(JSON.parse(sql(read(patient,'readOnly'))).records[0].id,record);
const edits = ['Rascunho A','Rascunho B'].map((observations) =>
  race(write({op:'edit',record,version:1,appointment,content:{...content,observations}})));
const results = await Promise.all(edits);
assert.equal(results.filter((result)=>!result.error).length,1);
assert.match(results.find((result)=>result.error).stderr,/BK010/);

const final = {op:'finalize',record,version:2};
const finishKey = randomUUID();
assert.equal(sql(write(final,finishKey)),record);
assert.equal(sql(write(final,finishKey)),record);
sql(write({op:'edit',record,version:3,content,appointment}),'BK010');
sql(`update booking.clinical_records set content='{}' where id='${record}';`,'BK022');
sql(write({op:'addendum',record,content:{reason:' ',text:'Texto sintético'}}),'BK005');
const addendum = sql(write({op:'addendum',record,content:{reason:'Revisão sintética',text:'Complemento fictício'}}));
const evolved = JSON.parse(sql(read())).records;
assert.equal(evolved.find((entry)=>entry.id===addendum).parent_id,record);
assert.equal(evolved.find((entry)=>entry.id===record).state,'final');
assert.deepEqual(evolved.find((entry)=>entry.id===record).history.map(({version})=>version),[3,2,1]);
assert.equal(evolved.find((entry)=>entry.id===record).history[2].content.fields.observations,'');
console.log('✓ Rascunho, concorrência, finalização imutável, histórico e adendo auditado.');

const keys = ['health','allergies','medications','cardiovascular','diabetes','hypertension','coagulation','surgeries','dental','habits','pregnancy','notes'];
const questionnaire = Object.fromEntries(keys.map((field) => [field,{answer:'nao-informado',detail:''}]));
sql(write({op:'anamnesis',version:0,content:{...questionnaire,allergies:{answer:'talvez',detail:''}}}),'BK005');
const first = sql(write({op:'anamnesis',version:0,content:questionnaire}));
const update = { ...questionnaire, allergies:{answer:'sim',detail:'Resposta sintética'}, pregnancy:{answer:'nao-aplicavel',detail:''} };
const second = sql(write({op:'anamnesis',version:1,content:update}));
sql(write({op:'anamnesis',version:1,content:update}),'BK010');
sql(`delete from booking.clinical_anamneses where id='${first}';`,'BK022');
const versions = JSON.parse(sql(read())).anamneses;
assert.deepEqual(versions.map(({id})=>id),[second,first]);
assert.equal(versions[1].content.allergies.answer,'nao-informado');
assert.equal(versions[0].content.pregnancy.answer,'nao-aplicavel');
assert.equal(versions[0].author_id,identities.dentist.id);

sql(write({op:'tooth',record,tooth:16,surfaces:['O'],stage:'observed',condition:'caries',notes:''}),'BK022');
const chartRecord=sql(write(create));
const tooth = {op:'tooth',record:chartRecord,tooth:16,surfaces:['O','M'],stage:'observed',condition:'caries',notes:'Observação sintética'};
sql(write({...tooth,tooth:56}),'BK005');
sql(write({...tooth,tooth:11}),'BK005');
sql(write({...tooth,condition:'implant'}),'BK005');
sql(write({...tooth,tooth:55,record:addendum}),'BK005');
sql(write(tooth,undefined,'other'),'BK009');
const firstTooth = sql(write(tooth));
sql(write({...tooth,stage:'planned'}));
sql(write({...tooth,stage:'performed',condition:'restoration'}));
sql(write({...tooth,tooth:51,surfaces:['I']}));
sql(`update booking.clinical_tooth_events set notes='' where id='${firstTooth}';`,'BK022');
const chart = JSON.parse(sql(read())).teeth;
assert.deepEqual(chart.filter((event)=>event.tooth===16).map(({stage})=>stage),['performed','planned','observed']);
assert.equal(chart.find((event)=>event.tooth===51).record_id,chartRecord);
assert.equal(JSON.parse(sql(read(patient,'other'))).teeth.length,0);
const audit = sql(`select jsonb_agg(agenda_details) from booking.audit_logs
  where subject_id='${patient}' and action in ('clinical.change','clinical.read');`);
assert.match(audit,/finalize/);
assert.match(audit,/addendum/);
assert.doesNotMatch(audit,/Marcador sintético sigiloso|Resposta sintética|Observação sintética/);
assert.equal(sql(`select count(*) from booking.audit_logs where subject_id='${patient}' and agenda_details->>'operacao'='create';`),'2');
if (withDocuments) {
  const { testClinicalDocuments }=await import('./test-admin-documents-db.mjs');
  await testClinicalDocuments({sql,session,json,write,race,profA,profB,identities,patientFixture,patient,appointment,otherAppointment,record,create});
}
if (process.env.ICON_TEST_TREATMENT==='true') {
  const { testTreatment }=await import('./test-admin-treatment-db.mjs');
  await testTreatment({sql,session,json,race,identities,patient,record,chartRecord});
}
sql(`update booking.admin_users set permissions=array_remove(permissions,'clinical.read') where user_id='${identities.dentist.id}';`);
sql(read(),'42501');
sql(write(tooth),'42501');
console.log('✓ Anamnese versionada, FDI e superfícies, auditoria minimizada e revogação imediata.');
