import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database=process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database ?? '',/^icon_booking_test_[a-f0-9]{12}$/);
const args=['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const quoted=(value)=>"'"+value.replaceAll("'","''")+"'";
const json=(value)=>quoted(JSON.stringify(value))+'::jsonb';
const verbose=(statement)=>'\\set VERBOSITY sqlstate\n'+statement;
function query(statement, error){
  const result=spawnSync('docker',args,{input:error ? verbose(statement) : statement,encoding:'utf8',timeout:15000});
  if(error){ assert.notEqual(result.status,0);assert.match(result.stderr,new RegExp('ERROR:\\s+'+error)); }
  else assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
function concurrent(statement){
  return new Promise((resolve,reject)=>{
    const db=spawn('docker',args,{stdio:['pipe','pipe','pipe']});
    let output='';
    let error='';
    db.stdout.on('data',(data)=>output+=data);
    db.stderr.on('data',(data)=>error+=data);
    db.on('error',reject);
    db.on('close',(status)=>resolve({status,output,error}));
    db.stdin.end(verbose(statement));
  });
}
assert.equal(query('select current_database() || \':\' || test_environment from booking.clinic_settings;'),database+':true');
const profA='10000000-0000-4000-8000-000000000001';
const profB='10000000-0000-4000-8000-000000000002';
const evalId='20000000-0000-4000-8000-000000000001';
const whitening='20000000-0000-4000-8000-000000000002';
const accounts={
  admin:{id:randomUUID(),session:randomUUID(),role:'proprietario',resource:null},
  receiver:{id:randomUUID(),session:randomUUID(),role:'recepcao',resource:null},
  dentist:{id:randomUUID(),session:randomUUID(),role:'profissional',resource:profA},
  finance:{id:randomUUID(),session:randomUUID(),role:'operador',resource:null},
};
const adminPermissions=['admin.access','admin.audit','admin.finance','agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.status','agenda.reschedule','agenda.blocks','agenda.unblock',
  'reception.read','reception.arrive','reception.start','reception.finish','reception.leave','reception.absence','reception.correct',
  'requests.read','waiting.read','waiting.create','waiting.update','waiting.close','waiting.suggest','waiting.match'];
for(const {id,session,role,resource} of Object.values(accounts)){
  query(`insert into auth.users(id) values('${id}');insert into auth.sessions(id,user_id) values('${session}','${id}');
  insert into booking.admin_users(user_id,role,professional_id,active,permissions) values
    ('${id}','${role}',${resource ? quoted(resource) : 'null'},true,array[${(role==='operador' ? adminPermissions.filter((item)=>item!=='agenda.read') : adminPermissions).map(quoted)}]);`);
}
function shell(person='admin',aal='aal2'){
  const account=accounts[person];
  return 'set request.jwt.claims='+quoted(JSON.stringify({sub:account.id,session_id:account.session,aal}))+'; set role authenticated; ';
}
const write=(payload,key=randomUUID(),person='admin')=>shell(person)+`select booking_api.admin_agenda_command('${key}',${json(payload)});`;
const command=(payload,key,person)=>JSON.parse(query(write(payload,key,person)));
const recover=(key,op,startedAt=new Date().toISOString(),person='admin')=>JSON.parse(query(shell(person)+
  `select booking_api.admin_agenda_recover('${key}','${op}','${startedAt}');`));
const read=(module, filters={},person='admin')=>JSON.parse(query(shell(person)+`select booking_api.admin_operational_read('${module}',${json(filters)});`));
const today=query("select (now() at time zone 'America/Sao_Paulo')::date;");
const day=query("select ((now() at time zone 'America/Sao_Paulo')::date+i)::text from generate_series(6,12)i where extract(isodow from (now() at time zone 'America/Sao_Paulo')::date+i) between 1 and 5 limit 1;");
function appointment(offset,professional=profA,status='confirmado'){
  const id=randomUUID();
  query(`with contact as (insert into booking.patients(full_name,phone) values('Pessoa Sintética Jornada','+5510000000000') returning id),
    stamp as (select (${quoted(today)}::date + time '00:00' + make_interval(hours=>${offset})) at time zone 'America/Sao_Paulo' as a)
    insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
    select '${id}',contact.id,'${professional}','${evalId}',a,a+interval '30 minutes',tstzrange(a,a+interval '30 minutes','[)'),
       booking.test_protocol(),'admin-teste','v12-teste-1' from contact,stamp;
    update booking.appointments set status='${status}' where id='${id}';`);
  return id;
}
const row=(id)=>read('reception',{from:today}).rows.find((item)=>item.id===id);
const update=(id,op)=>({op,id,version:row(id).version});
const a=appointment(1);
const b=appointment(2);
const c=appointment(3);
const d=appointment(4,profB);
const pending=appointment(5,profA,'solicitado');
const missed=appointment(0);
query(write(update(a,'start')),'BK008');
query(write(update(a,'finish')),'BK008');
query(write(update(pending,'arrive')),'BK008');
query(write(update(a,'arrive'),undefined,'dentist'),'42501');
query(write(update(d,'start'),undefined,'dentist'),'42501');
for(const role of ['anon','authenticated','service_role']){
  query(`set role ${role};select * from booking.reception_journeys;`,'42501');
  query(`set role ${role};select * from booking.waiting_list;`,'42501');
}
query(shell('admin','aal1')+"select booking_api.admin_operational_read('reception');",'42501');
query(shell('finance')+"select booking_api.admin_operational_read('waiting');",'42501');
query(shell('dentist')+`select booking_api.admin_operational_read('reception','{"professional":"${profB}"}');`,'42501');
assert.ok(read('reception',{},'dentist').rows.every(({professionalId})=>professionalId===profA));

const arrival=update(a,'arrive');
const key=randomUUID();
const runArrival=await Promise.all([concurrent(write(arrival,key)),concurrent(write(arrival,undefined,'receiver'))]);
assert.equal(runArrival.filter(({status})=>status===0).length,1,runArrival.map(({error})=>error).join(" | "));
assert.match(runArrival.find(({status})=>status!==0).error,/BK010/);
const arrivalKey = runArrival[0].status===0 ? key : null;
if(arrivalKey){
  const committed=recover(arrivalKey,'arrive');
  assert.equal(committed.result.id,a);
  assert.equal(command(arrival,arrivalKey).status,'recepcao');
  query(write({...arrival,id:b},arrivalKey),'BK004');
}
query(write(update(a,'arrive')),'BK008');
query(write(update(a,'depart')),'BK008');
query(write(update(a,'no-show')),'BK008');
query(write(update(a,'cancel')),'BK019');
assert.ok(Math.abs(Date.now()-Date.parse(row(a).journey.arrival))<10000);
command(update(b,'arrive'));command(update(d,'arrive'));
const startRace=await Promise.all([concurrent(write(update(a,'start'))),concurrent(write(update(b,'start'),undefined,'receiver'))]);
assert.equal(startRace.filter(({status})=>status===0).length,1);
assert.match(startRace.find(({status})=>status!==0).error,/BK020/);
const active=startRace[0].status===0 ? a : b;
const other=active===a ? b : a;
assert.equal(command(update(d,'start'),undefined,'admin').status,'atendimento');
const finish=update(active,'finish');
const finishKey=randomUUID();
const endings=await Promise.all([concurrent(write(finish,finishKey)),concurrent(write(finish,undefined,'receiver'))]);
assert.equal(endings.filter(({status})=>status===0).length,1);
assert.match(endings.find(({status})=>status!==0).error,/BK010/);
if(endings[0].status===0) assert.equal(recover(finishKey,'finish').result.id,active);
assert.equal(command(update(active,'depart')).status,'concluido');
query(write(update(active,'depart')),'BK008');
query(write(update(active,'finish')),'BK008');
assert.equal(query(`select status from booking.appointments where id='${active}';`),'confirmado');
command({...update(other,'depart-early'),reason:'desistencia'});
assert.equal(row(other).status,'saiu-sem-atendimento');
assert.ok(!row(other).journey.finished);
assert.equal(command(update(missed,'no-show')).status,'nao-compareceu');
query(`update booking.reception_journeys set left_at=arrived_at-interval '1 second' where appointment_id='${active}';`,'23514');
const history=JSON.parse(query(shell()+`select booking_api.admin_operational_history('reception','${active}');`));
assert.deepEqual(history.map(({operation})=>operation),['depart','finish','start','arrive']);
const audit=JSON.parse(query(shell()+`select booking_api.admin_audit_history('recepcao','depart','${active.replaceAll('-','').slice(0,12)}',0);`));
assert.equal(audit.rows.length,1);
const localTime=(value)=>new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'})
  .format(new Date(value)).replace(' ','T');
const beforeCorrection=row(active);
const correctedTime=new Date(Date.parse(beforeCorrection.journey.arrival)-5*60000);
const correction={...update(active,'journey-correct'),milestone:'arrival',reason:'erro-de-registro',localTime:localTime(correctedTime)};
query(write(correction,undefined,'receiver'),'42501');
query(write({...correction,reason:''}),'BK005');
query(write({...correction,localTime:localTime(Date.parse(beforeCorrection.journey.started)+10*60000)}),'BK008');
query(write({...update(c,'journey-correct'),milestone:'arrival',reason:'erro-de-registro',localTime:correction.localTime}),'BK005');
const correctionKey=randomUUID();
const outcome=command(correction,correctionKey);
assert.equal(outcome.status,'concluido');
assert.deepEqual(command(correction,correctionKey),outcome);
assert.deepEqual(recover(correctionKey,'journey-correct').result,outcome);
query(write({...correction,reason:'ajuste-de-horario'},correctionKey),'BK004');
query(write(correction),'BK010');
const correctionLog=JSON.parse(query(shell()+`select booking_api.admin_operational_history('reception','${active}');`))
  .filter(({operation})=>operation==='journey-correct');
assert.equal(correctionLog.length,1);
assert.equal(correctionLog[0].milestone,'arrival');
assert.equal(correctionLog[0].reason,'erro-de-registro');
assert.equal(Date.parse(correctionLog[0].before),Date.parse(beforeCorrection.journey.arrival));
assert.equal(Date.parse(correctionLog[0].after),Date.parse(row(active).journey.arrival));
assert.equal(Date.parse(correctionLog[0].after),Math.floor(correctedTime.getTime()/60000)*60000);
assert.notEqual(row(active).version,beforeCorrection.version);
const tolerable= randomUUID();
query(`with contact as (insert into booking.patients(full_name,phone) values ('Pessoa Sintética Tolerância','+5510000000000') returning id),
    instant as (select statement_timestamp()-interval '55 minutes' as begins)
  insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
  select '${tolerable}',id,'${profB}','${evalId}',begins,begins+interval '30 minutes',
    tstzrange(begins,begins+interval '30 minutes','[)'),booking.test_protocol(),'admin-teste','v12-teste-1' from contact,instant;
  update booking.appointments set status='confirmado' where id='${tolerable}';`);
const versionTolerance=query(`select to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  from booking.appointments where id='${tolerable}';`);
const absence={op:'no-show',id:tolerable,version:versionTolerance};
query('update booking.clinic_settings set no_show_grace_minutes=121;','23514');
query('update booking.clinic_settings set no_show_grace_minutes=120;');
assert.equal(JSON.parse(query(shell()+'select booking_api.admin_context();')).noShowGraceMinutes,120);
query(write(absence),'BK008');
query('update booking.clinic_settings set no_show_grace_minutes=0, booking_enabled=false;');
assert.equal(command(absence).status,'nao-compareceu');
query('update booking.clinic_settings set no_show_grace_minutes=15;');
const closedBookingContext=JSON.parse(query(shell()+'select booking_api.admin_context();'));
assert.equal(closedBookingContext.estado,'autorizado');
assert.equal(closedBookingContext.noShowGraceMinutes,15);
console.log('OK correção de jornada por permissão específica, cronologia, versão, idempotência, auditoria e tolerância configurável.');
const absenceSealed=randomUUID();
assert.equal(recover(absenceSealed,'arrive').state,'closed');
query(write(update(c,'arrive'),absenceSealed),'BK018');
assert.equal(recover(randomUUID(),'arrive',new Date(Date.now()-30*3600000).toISOString()).state,'unknown');
console.log('OK jornada persistente, horário de servidor, saída excepcional, faltas, autorização, concorrência, rejeição de edição implícita e auditoria.');

const preferences={serviceId:whitening,professionalId:profA,flexible:false,from:day,through:day,weekdays:[0,1,2,3,4,5,6],
  timeFrom:'14:00',timeThrough:'17:00',priority:0};
const entry=(i,changes={})=>({op:'wait-create',name:'Contato Sintético '+i,phone:'+5510000000000',...preferences,...changes});
const waitRow=(id)=>read('waiting',{entry:id}).rows[0];
query(write(entry('Inválido',{professionalId:profB})),'BK002');
query(write(entry('Inválido',{timeFrom:'17:00',timeThrough:'14:00'})),'BK005');
const first=command(entry('Primeiro'));
query(write(entry('Primeiro')),'BK022');
assert.equal(query("select count(*) from booking.patients where full_name='Contato Sintético Primeiro';"),'1');
const second=command(entry('Segundo',{priority:2}));
command({...preferences,op:'wait-update',id:first.id,version:waitRow(first.id).version,priority:1});
const suggestions=read('suggestions',{from:day,professional:profA});
assert.equal(suggestions.rows[0].id,second.id);
assert.ok(suggestions.rows.every((suggestion)=>suggestion.time>='14:15' && suggestion.time<='16:00' && suggestion.before===15 && suggestion.after===15));
const option=suggestions.rows[0];
const select=(id,time=option.time)=>({op:'wait-match',id,version:waitRow(id).version,date:day,time,professionalId:profA});
const contactA=waitRow(first.id);
assert.equal(contactA.priority,1);
const matchKey=randomUUID();
const matched=command(select(second.id),matchKey);
assert.ok(matched.appointmentId);
assert.equal(recover(matchKey,'wait-match').result.appointmentId,matched.appointmentId);
query(write(select(first.id)),'BK003');
assert.equal(waitRow(first.id).status,'aguardando');
assert.equal(waitRow(second.id).status,'encaixado');
assert.equal(query(`select count(*) from booking.waiting_list w join booking.appointments a on a.id=w.appointment_id and a.patient_id=w.patient_id where w.id='${second.id}';`),'1');
const waitingHistory=JSON.parse(query(shell()+`select booking_api.admin_operational_history('waiting','${second.id}');`));
assert.deepEqual(waitingHistory.map(({operation})=>operation),['wait-match','wait-create']);
const cancelled=command(entry('Cancelado'));
command({op:'wait-cancel',id:cancelled.id,version:waitRow(cancelled.id).version,reason:'desistencia'});
query(write(select(cancelled.id)),'BK008');
const closed=command(entry('Encerrado'));
command({op:'wait-close',id:closed.id,version:waitRow(closed.id).version,reason:'solicitacao-resolvida'});
assert.equal(waitRow(closed.id).status,'encerrado');
const nextSlot=read('suggestions',{from:day,entry:first.id}).rows.at(-1);
assert.ok(nextSlot);
const contenders=Array.from({length:20},(_,index)=>command(entry('Disputa '+index)).id);
const attempts=contenders.map((id)=>select(id,nextSlot.time));
const outcomes=await Promise.all(attempts.map((attempt,index)=>concurrent(write(attempt,undefined,index%2 ? 'receiver' : 'admin'))));
assert.equal(outcomes.filter(({status})=>status===0).length,1);
assert.ok(outcomes.filter(({status})=>status!==0).every(({error})=>/BK003|23P01/.test(error)));
assert.equal(query(`select count(*) from booking.waiting_list where id in (${contenders.map(quoted)}) and status='encaixado';`),'1');
assert.equal(query("select count(*) from booking.waiting_list where status='encaixado' and appointment_id is null;"),'0');
console.log('OK lista, preferências, ordem, duração e preparo, atomicidade, histórico, recuperação e 20 conexões concorrentes.');

const arrivalWithPublicClosed=update(c,'arrive');
const closedPublicKey=randomUUID();
const newArrival=command(arrivalWithPublicClosed,closedPublicKey);
assert.equal(newArrival.status,'recepcao');
assert.deepEqual(recover(closedPublicKey,'arrive').result,newArrival);
assert.equal(row(c).status,'recepcao');
query('update booking.clinic_settings set booking_enabled=true;');

const successor=query("select ((now() at time zone 'America/Sao_Paulo')::date+i)::text from generate_series(14,24)i where extract(isodow from (now() at time zone 'America/Sao_Paulo')::date+i) in (1,4,5) limit 1;");
function freshEntry(label, requiredDay=successor){
  return command(entry(label,{from:requiredDay,through:requiredDay})).id;
}
const againstPublic=freshEntry('Disputa site');
const choices=read('suggestions',{from:successor,entry:againstPublic}).rows;
assert.ok(choices.length>=5);
const pendingSlot=choices[0];
const bookPublic=`set role service_role;
  select booking_api.request_appointment('clareamento-dental','${successor}','${pendingSlot.startsAt}',
    'Pessoa Sintética Pública','+5510000000000','','v12-teste-1',repeat('c',64),repeat('d',64));`;
const proposed={...select(againstPublic,pendingSlot.time),date:successor};
const liveRace=await Promise.all([concurrent(bookPublic),concurrent(write(proposed))]);
assert.equal(liveRace.filter(({status})=>status===0).length,1);
assert.match(liveRace.find(({status})=>status!==0).error,/BK003|BK012|23P01/);

const sameEntry=freshEntry('Disputa mesma entrada');
const free=read('suggestions',{from:successor,entry:sameEntry}).rows[0];
const commandsSame=await Promise.all([concurrent(write({...select(sameEntry,free.time),date:successor})),
  concurrent(write({...select(sameEntry,free.time),date:successor},undefined,'receiver'))]);
assert.equal(commandsSame.filter(({status})=>status===0).length,1);
assert.match(commandsSame.find(({status})=>status!==0).error,/BK010/);

const altered=freshEntry('Disputa preferência');
const proposal={...select(altered,free.time),date:successor};
command({...preferences,op:'wait-update',id:altered,version:proposal.version,from:successor,through:successor,priority:2});
query(write(proposal),'BK010');
assert.equal(waitRow(altered).status,'aguardando');
console.log('OK conflito encaixe × site, encaixe simultâneo da mesma entrada e alteração de preferências com versão antiga.');

query(`with contacts as (
  insert into booking.patients(full_name,phone) select 'Contato Sintético Volume '||i,'+5510000000000' from generate_series(1,1000)i returning id
) insert into booking.waiting_list(patient_id,service_id,professional_id,flexible,date_from,date_through,weekdays,time_from,time_through,priority,created_by)
select id,'${whitening}','${profA}',false,'${successor}','${successor}',array[1,2,3,4,5],'14:00','17:00',0,'${accounts.admin.id}' from contacts;
analyze booking.waiting_list;`);
const timings=[];
for(let round=0;round<10;round++){
  const start=performance.now();
  const rows=read('waiting');
  assert.equal(rows.rows.length,30);
  assert.ok(rows.more && rows.metrics.total>=1000);
  timings.push(performance.now()-start);
}
timings.sort((a,b)=>a-b);
console.log('Volume isolado de 1.000 entradas adicionais. Dez leituras paginadas via docker exec + psql. Mediana '+
  Math.round(timings[4])+' ms e máxima '+Math.round(timings.at(-1))+' ms. Inclui o custo do processo local.');

const further=query("select ((now() at time zone 'America/Sao_Paulo')::date+i)::text from generate_series(26,34)i where extract(isodow from (now() at time zone 'America/Sao_Paulo')::date+i) in (1,4,5) limit 1;");
const againstAdmin=freshEntry('Disputa agenda',further);
const openTime=read('suggestions',{from:further,entry:againstAdmin}).rows[0].time;
const adminRace=await Promise.all([
  concurrent(write({...select(againstAdmin,openTime),date:further})),
  concurrent(write({op:'create',professionalId:profA,date:further,time:openTime,serviceId:whitening,
    name:'Contato Sintético Disputa Agenda',phone:'+5510000000000'},undefined,'receiver')),
]);
assert.equal(adminRace.filter(({status})=>status===0).length,1);
assert.match(adminRace.find(({status})=>status!==0).error,/BK003|23P01/);

const againstClosure=freshEntry('Disputa encerramento',further);
const closer=read('suggestions',{from:further,entry:againstClosure}).rows.at(-1);
const closeMatch={...select(againstClosure,closer.time),date:further};
const closeRace=await Promise.all([
  concurrent(write(closeMatch)),
  concurrent(write({op:'wait-close',id:againstClosure,version:closeMatch.version,reason:'solicitacao-resolvida'},undefined,'receiver')),
]);
assert.equal(closeRace.filter(({status})=>status===0).length,1);
assert.match(closeRace.find(({status})=>status!==0).error,/BK010/);
assert.ok(['encaixado','encerrado'].includes(waitRow(againstClosure).status));

const inactive=freshEntry('Profissional desativado',further);
const inactivePayload={...select(inactive,openTime),date:further};
query(`update booking.professionals set active=false where id='${profA}';`);
query(write(inactivePayload),'BK016');
query(`update booking.professionals set active=true where id='${profA}';`);
assert.equal(waitRow(inactive).status,'aguardando');

const start=update(c,'start');
const cancelStart=await Promise.all([concurrent(write(start)),
  concurrent(write({op:'cancel',id:c,version:start.version},undefined,'receiver'))]);
assert.equal(cancelStart[0].status,0);
assert.match(cancelStart[1].error,/BK010|BK019/);
command(update(c,'finish'));
console.log('OK encaixe × consulta administrativa, encerramento concorrente, profissional desativado e tentativa de cancelar durante início.');
