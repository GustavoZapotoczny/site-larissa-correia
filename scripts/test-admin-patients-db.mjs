import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database=process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database ?? '',/^icon_booking_test_[a-f0-9]{12}$/);
const args=['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const quote=(value)=>"'"+value.replaceAll("'","''")+"'";
const json=(value)=>quote(JSON.stringify(value))+'::jsonb';
const statement=(text)=>'\\set VERBOSITY sqlstate\n'+text;
function sql(text,code) {
  const result=spawnSync('docker',args,{input:statement(text),encoding:'utf8',timeout:15000});
  if (code) { assert.notEqual(result.status,0); assert.match(result.stderr,new RegExp('ERROR:\\s+'+code)); }
  else assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
function concurrent(text) {
  return new Promise((resolve,reject)=>{
    const db=spawn('docker',args,{stdio:['pipe','pipe','pipe']});
    let stdout='';
    let stderr='';
    db.stdout.on('data',(chunk)=>stdout+=chunk);
    db.stderr.on('data',(chunk)=>stderr+=chunk);
    db.on('error',reject);
    db.on('close',(status)=>resolve({status,stdout,stderr}));
    db.stdin.end(statement(text));
  });
}
assert.equal(sql("select current_database() || ':' || test_environment from booking.clinic_settings;"),database+':true');
const profA='10000000-0000-4000-8000-000000000001', profB='10000000-0000-4000-8000-000000000002';
const service='20000000-0000-4000-8000-000000000001';
const grants=['admin.access','agenda.read','agenda.create','admin.audit','reception.read','waiting.read','waiting.create',
  'patients.read','patients.write','patients.link','patients.history'];
const accounts = [['owner','proprietario',null],['other','proprietario',null],['dentist','profissional',profA],['finance','operador',null]]
  .map(([name,role,professional])=>{
    const id=randomUUID();
    const session=randomUUID();
    sql(`insert into auth.users(id) values('${id}'); insert into auth.sessions(id,user_id) values('${session}','${id}');
      insert into booking.admin_users(user_id,role,professional_id,active,permissions)
      values('${id}','${role}',${professional ? quote(professional) : 'null'},true,array[${grants.map(quote)}]);`);
    return [name,{id,session}];
  });
const identities=Object.fromEntries(accounts);
function as(name='owner',aal='aal2'){
  const {id,session}=identities[name];
  return `set request.jwt.claims=${quote(JSON.stringify({sub:id,session_id:session,aal}))};set role authenticated;`;
}
function save(data,key=randomUUID(),user='owner',aal='aal2'){
  return as(user,aal)+`select booking_api.admin_patient_save('${key}',${json(data)});`;
}
function read(id,user='owner'){
  return JSON.parse(sql(as(user)+`select booking_api.admin_patient_profile('${id}');`));
}
function booking(data,user='owner',key=randomUUID()){
  return as(user)+`select booking_api.admin_agenda_command('${key}',${json(data)});`;
}
for(const role of ['anon','authenticated','service_role']){
  sql(`set role ${role};select * from booking.patients;`,'42501');
  sql(`set role ${role};select * from booking.patient_registration_commands;`,'42501');
}
const registration={
  name:'Pessoa Sintética Registro',socialName:'Nome Social Sintético',birthDate:'1988-02-01',cpf:'',
  phone:'+5510000000199',email:'pessoa-v14@example.invalid',address:'Via Fictícia 14',postalCode:'00000000',
  guardianName:'',guardianPhone:'',contactPreference:'email',administrativeNotes:'Preferência de retorno fictícia',active:true,
};
sql(save(registration,undefined,'owner','aal1'),'42501');
sql(save(registration,undefined,'finance'),'42501');
sql(save(registration,undefined,'dentist'),'42501');
sql(save({...registration,cpf:'11111111111'}),'BK005');
sql(save({...registration,birthDate:'2999-01-01'}),'BK005');

const historical=sql("select patient_id from booking.appointments where source='web-teste' order by created_at desc limit 1;");
assert.match(historical,/^[a-f0-9-]{36}$/);
const before=sql(`select md5(string_agg(md5(to_jsonb(a)::text),',' order by a.id)) from booking.appointments a where a.patient_id='${historical}';`);
const minimal=read(historical);
assert.equal(minimal.complete,false);
const historicalSave=JSON.parse(sql(save({...registration,id:historical,version:minimal.updatedAt,phone:minimal.details.phone,
  name:minimal.name,email:minimal.details.email ?? '',contactPreference:'none',allowDuplicate:true})));
assert.equal(historicalSave.id,historical);
assert.equal(read(historical).complete,true);
assert.equal(sql(`select md5(string_agg(md5(to_jsonb(a)::text),',' order by a.id)) from booking.appointments a where a.patient_id='${historical}';`),before);

const key=randomUUID();
const created=JSON.parse(sql(save(registration,key)));
assert.equal(created.state,'saved');
assert.deepEqual(JSON.parse(sql(save(registration,key))),created);
sql(save({...registration,socialName:'Alteração'},key),'BK004');
const duplicate=JSON.parse(sql(save({...registration,name:'Outro Cadastro Sintético'})));
assert.equal(duplicate.state,'duplicates');
assert.ok(duplicate.rows.some(({id})=>id===created.id));
const cpfFixture={...registration,name:'Pessoa Sintética CPF',phone:'+5510000000198',email:'',
  contactPreference:'none',cpf:'00000000191'};
const withCpf=JSON.parse(sql(save(cpfFixture)));
assert.equal(withCpf.state,'saved');
const sameCpf=JSON.parse(sql(save({...cpfFixture,name:'Outra Pessoa Sintética',phone:'+5510000000197'})));
assert.ok(sameCpf.rows.some(({id,sameCpf})=>id===withCpf.id && sameCpf));
sql(save({...cpfFixture,allowDuplicate:true}),'BK023');

const original=read(created.id);
assert.equal(original.details.address,registration.address);
sql(as('dentist')+`select booking_api.admin_patient_profile('${created.id}');`,'BK009');
const edits=await Promise.all(['Primeiro Nome Social','Segundo Nome Social'].map((socialName,index)=>
  concurrent(save({...registration,id:created.id,version:original.updatedAt,socialName},undefined,index ? 'other' : 'owner'))));
assert.equal(edits.filter((entry)=>entry.status===0).length,1);
assert.match(edits.find((entry)=>entry.status!==0).stderr,/BK010/);

const slots=JSON.parse(sql(`select jsonb_agg(jsonb_build_object('date',day,'time',to_char(starts_at at time zone 'America/Sao_Paulo','HH24:MI')))
  from (select * from booking.available_slots(booking.online_service('avaliacao-geral'), booking.test_clinic(), current_date+1,current_date+15,now(),'${profA}') order by starts_at limit 2)s;`));
assert.ok(slots.length>=2);
const {date,time}=slots[0];
const event=JSON.parse(sql(booking({op:'create',professionalId:profA,date,time,serviceId:service,patientId:created.id})));
assert.equal(sql(`select patient_id from booking.appointments where id='${event.id}';`),created.id);
const scoped=read(created.id,'dentist');
assert.equal(scoped.details,undefined);
assert.equal(scoped.audit,undefined);
assert.equal(scoped.waiting,undefined);
assert.ok(scoped.appointments.some(({id})=>id===event.id));
assert.match(sql(as('dentist')+"select booking_api.admin_patient_list('pessoa-v14@example.invalid','','0');"),/"rows": \[\]/);

const waiting=JSON.parse(sql(booking({op:'wait-create',patientId:created.id,serviceId:service,professionalId:profA,flexible:false,
  from:date,through:date,weekdays:[0,1,2,3,4,5,6],timeFrom:'09:00',timeThrough:'17:00',priority:0})));
assert.equal(sql(`select patient_id from booking.waiting_list where id='${waiting.id}';`),created.id);
const profile=read(created.id);
assert.ok(profile.waiting.some(({id})=>id===waiting.id));
assert.ok(profile.audit.some(({operation})=>operation==='patient-edit'));
assert.ok(profile.audit.some(({operation})=>operation==='create'));
assert.equal(sql(`select count(*) from booking.audit_logs where action='patient.registration' and subject_id='${created.id}';`),'2');
assert.equal(sql(`select count(*) from booking.audit_logs where action='patient.registration' and agenda_details::text like '%example.invalid%';`),'0');
sql(save({...registration,id:created.id,version:profile.updatedAt,active:false}));
assert.ok(JSON.parse(sql(as()+`select booking_api.admin_patient_list('${registration.name}','inactive',0);`))
  .rows.some(({id})=>id===created.id));
sql("insert into booking.patients(full_name,phone) select 'Pessoa Sintética Paginação '||i,'+5510000000000' from generate_series(1,22)i;");
const firstPage=JSON.parse(sql(as()+"select booking_api.admin_patient_list('Paginação','incomplete',0);"));
const nextPage=JSON.parse(sql(as()+"select booking_api.admin_patient_list('Paginação','incomplete',1);"));
assert.equal(firstPage.rows.length,20);
assert.equal(firstPage.more,true);
assert.equal(nextPage.rows.length,2);
assert.equal(nextPage.more,false);
const freeAfterBooking=JSON.parse(sql(`select jsonb_build_object('date',day,'time',to_char(starts_at at time zone 'America/Sao_Paulo','HH24:MI'))
  from booking.available_slots(booking.online_service('avaliacao-geral'), booking.test_clinic(), current_date+1,current_date+15,now(),'${profA}')
  order by starts_at limit 1;`));
assert.ok(freeAfterBooking);
sql(booking({op:'create',professionalId:profA,date:freeAfterBooking.date,time:freeAfterBooking.time,serviceId:service,patientId:created.id}),'BK009');
sql(booking({op:'create',professionalId:profB,date,time,serviceId:service,patientId:created.id},'dentist'),'42501');
sql(`update booking.patients set full_name=null,phone=null,email=null,anonymized_at=clock_timestamp() where id='${created.id}';`);
assert.equal(sql(`select num_nonnulls(birth_date,address,cpf,administrative_notes,registration_completed_at) from booking.patients where id='${created.id}';`),'0');
assert.equal(sql(`select patient_id from booking.appointments where id='${event.id}';`),created.id);
console.log('OK cadastro, edição, duplicidade, anonimização, versões concorrentes, auditoria, RLS, AAL2, perfil limitado e vínculos com Agenda e Lista.');
