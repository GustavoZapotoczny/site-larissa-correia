import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawnSync, spawn } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database = process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database ?? '', /^icon_booking_test_[a-f0-9]{12}$/);
const base = ['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const literal = (value) => "'" + value.replaceAll("'", "''") + "'";
const input = (sql) => '\\set VERBOSITY sqlstate\n' + sql;
function run(sql, expected) {
  const {status,stdout,stderr,error} = spawnSync('docker',base,{ input:input(sql),encoding:'utf8',timeout:10000 });
  if (error) throw error;
  if (expected) {
    assert.notEqual(status,0);
    assert.match(stderr,new RegExp('ERROR:\\s+'+expected));
  } else assert.equal(status,0,stderr);
  return stdout.trim();
}
assert.equal(run("select current_database() || ':' || test_environment from booking.clinic_settings;"), database + ':true');
const a = '10000000-0000-4000-8000-000000000001';
const b = '10000000-0000-4000-8000-000000000002';
const proInactive = '10000000-0000-4000-8000-000000000003';
const evaluation = '20000000-0000-4000-8000-000000000001';
const whitening = '20000000-0000-4000-8000-000000000002';
const long = '20000000-0000-4000-8000-000000000090';
const owner = randomUUID();
const dentist = randomUUID();
const sessions = [randomUUID(),randomUUID()];
run(`insert into auth.users(id) values('${owner}'),('${dentist}');
insert into auth.sessions(id,user_id) values('${sessions[0]}','${owner}'),('${sessions[1]}','${dentist}');
insert into booking.admin_users(user_id,role,professional_id,active,permissions) values
('${owner}','proprietario',null,true,array['admin.access','agenda.read','agenda.create','agenda.confirm','agenda.cancel','agenda.status','agenda.reschedule','agenda.blocks','agenda.unblock','admin.audit']),
('${dentist}','profissional','${a}',true,array['admin.access','agenda.read','agenda.create']);`);
const identity = (profile=0, aal='aal2') => `set request.jwt.claims=${literal(JSON.stringify({sub:profile ? dentist : owner,session_id:sessions[profile],aal}))}; set role authenticated; `;
const command = (payload, key=randomUUID(), actor=0) => identity(actor) + `select booking_api.admin_agenda_command('${key}',${literal(JSON.stringify(payload))}::jsonb);`;
const read = (day, profile=0) => JSON.parse(run(identity(profile)+`select booking_api.admin_agenda_read('${day}','${day}');`));
const fixtureDay = run("select ((now() at time zone 'America/Sao_Paulo')::date + i)::text from generate_series(1,7) i where extract(isodow from ((now() at time zone 'America/Sao_Paulo')::date+i)) in (1,2,3,4,5) order by i offset 1 limit 1;");
const make = (time,serviceId=evaluation,professionalId=a) => ({op:'create',professionalId,date:fixtureDay,time,serviceId,name:'Pessoa de Teste',phone:'+5510000000000'});
const find = (id) => read(fixtureDay).events.find((event)=>event.id===id);
const result = (payload,key) => JSON.parse(run(command(payload,key)));

run("set role anon; select booking_api.admin_agenda_read(current_date,current_date);",'42501');
run(identity(0,'aal1')+"select booking_api.admin_agenda_read(current_date,current_date);",'42501');
run(identity(1)+`select booking_api.admin_agenda_read(current_date,current_date,'${b}');`,'42501');
run(command(make('14:00',long,b),randomUUID(),1),'42501');
run(command(make('14:00',long,proInactive)),'BK016');
run(command(make('11:00',evaluation,b)),'BK002');
run(command(make('12:00')),'BK013');
for (const role of ['anon','authenticated','service_role']) {
  run(`set role ${role}; select * from booking.admin_agenda_commands;`,'42501');
}
run(`update booking.admin_users set permissions=array_remove(permissions,'agenda.create') where user_id='${dentist}';`);
run(command(make('11:00'),randomUUID(),1),'42501');
run(`update booking.admin_users set permissions=permissions||'agenda.create'::text where user_id='${dentist}';`);
run(`update booking.admin_users set active=false where user_id='${dentist}';`);
run(identity(1)+"select booking_api.admin_agenda_read(current_date,current_date);",'42501');
run(`update booking.admin_users set active=true where user_id='${dentist}';`);

console.log('OK AAL2, grants, vínculo de profissional, retirada de concessão em sessão existente, inativação, serviço e jornada.');

const key=randomUUID();
const booked=result(make('14:00',long),key);
assert.deepEqual(result(make('14:00',long),key),booked);
run(command(make('15:30',long),key),'BK004');
run(command(make('14:00',long)),'BK003');
run(command(make('14:30')),'BK003');
const contiguous=result(make('15:30',long));
assert.equal((Date.parse(find(booked.id).endsAt)-Date.parse(find(booked.id).startsAt))/60000,90);
const fortyFive=result(make('09:15',whitening));
const fortyFiveRow=find(fortyFive.id);
assert.equal((Date.parse(fortyFiveRow.endsAt)-Date.parse(fortyFiveRow.startsAt))/60000,45);
assert.equal((Date.parse(fortyFiveRow.startsAt)-Date.parse(fortyFiveRow.reservedStart))/60000,15);
assert.equal((Date.parse(fortyFiveRow.reservedEnd)-Date.parse(fortyFiveRow.endsAt))/60000,15);
run(command(make('09:00')),'BK003');
run(command(make('10:00')),'BK003');
console.log('OK criação, 90/45 minutos, contiguidade, sobreposição, preparo e finalização.');

const initial=find(booked.id);
const move={op:'move',id:booked.id,version:initial.version,date:fixtureDay,time:'14:00',professionalId:b,via:'arraste'};
const moveKey=randomUUID();
assert.equal(result(move,moveKey).id,booked.id);
assert.deepEqual(result(move,moveKey),{id:booked.id,operation:'move',status:'confirmado'});
assert.equal(find(booked.id).professionalId,b);
assert.equal(find(booked.id).protocol,initial.protocol);
assert.equal(find(booked.id).source,initial.source);
run(command({...move,time:'15:00'}),'BK010');
const beforeConflict=find(booked.id);
run(command({...move,professionalId:a,time:'15:30',version:beforeConflict.version}),'BK003');
assert.deepEqual(find(booked.id),beforeConflict);
const cancel=result({op:'cancel',id:booked.id,version:beforeConflict.version});
assert.equal(cancel.status,'cancelado');
assert.equal(find(contiguous.id).status,'confirmado');
assert.equal(run(`select count(*) from booking.audit_logs where agenda_details->>'atendimento'='${booked.id}';`),'3');
console.log('OK remarcação estável, revisão vencida, conflito preserva a origem, cancelamento e auditoria.');

const block=result({op:'block',professionalId:b,date:fixtureDay,time:'10:00',end:'11:00',reason:'folga'});
run(command(make('10:00',long,b)),'BK012');
const blocked=find(block.id);
assert.equal(result({op:'unblock',id:block.id,version:blocked.version}).status,'liberado');
assert.ok(!find(block.id));
const publicStart=run(`select starts_at from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),'${fixtureDay}','${fixtureDay}',now(),'${a}') where to_char(starts_at at time zone 'America/Sao_Paulo','HH24:MI')='11:00';`);
const publicReceipt=JSON.parse(run(`set role service_role; select booking_api.request_appointment('avaliacao-geral','${fixtureDay}','${publicStart}','Contato Público Fictício','+5510000000000','','v12-teste-1',repeat('1',64),repeat('2',64));`));
const publicEvent=read(fixtureDay).events.find(({protocol})=>protocol===publicReceipt.protocolo);
assert.equal(publicEvent.source,'web-teste');
const contactBefore = run(`select patient_id from booking.appointments where lineage_id='${publicEvent.id}';`);
assert.equal(result({op:'confirm',id:publicEvent.id,version:publicEvent.version}).status,'confirmado');
assert.equal(run(`select patient_id from booking.appointments where lineage_id='${publicEvent.id}';`),contactBefore);
assert.equal(find(publicEvent.id).protocol,publicReceipt.protocolo);
assert.equal(find(publicEvent.id).serviceId,evaluation);
console.log('OK bloqueio, liberação e solicitação pública com protocolo e confirmação.');

const raceTime = '11:30';
const concurrently = (statements) => Promise.all(statements.map((statement) => new Promise((resolve, reject) => {
  const child=spawn('docker',base);
  let stderr='';
  child.stderr.on('data',(chunk)=>{ stderr+=chunk; });
  child.on('error',reject);
  child.on('close',(code)=>resolve({code,stderr}));
  child.stdin.end(input(statement));
})));
const rows = await concurrently(Array.from({ length: 20 }, () => command(make(raceTime))));
assert.equal(rows.filter(({code})=>code===0).length,1);
for (const row of rows.filter(({code})=>code!==0)) assert.match(row.stderr,/BK003/);
assert.equal(read(fixtureDay).events.filter(({startsAt,kind})=>kind==='appointment' && startsAt.includes('14:30:00')).length,1);
assert.equal(run('select count(*) from booking.patients p where not exists(select 1 from booking.appointments a where a.patient_id=p.id);'),'0');
console.log('OK 20 conexões independentes, uma criação, 19 recusas, sem contatos órfãos.');

const publicAt = `set role service_role;
  select booking_api.request_appointment('avaliacao-geral','${fixtureDay}',('${fixtureDay} 14:00'::timestamp at time zone 'America/Sao_Paulo'),
    'Contato Público Fictício','+5510000000000','','v12-teste-1',repeat('3',64),repeat('4',64));`;
const publicRace = await concurrently([publicAt, command(make('14:00'))]);
assert.equal(publicRace.filter(({code}) => code === 0).length, 1);
assert.match(publicRace.find(({code}) => code !== 0).stderr, /BK003/);
const shared = '20000000-0000-4000-8000-000000000003';
const independent = await concurrently([command(make('15:00', shared, a)), command(make('15:00', shared, b))]);
assert.ok(independent.every(({code}) => code === 0));
const claims = read(fixtureDay).events.filter(({startsAt, professionalId}) => startsAt.includes('18:00:00') && [a,b].includes(professionalId));
assert.equal(claims.length, 2);
const moves = await concurrently(claims.map(({id,version}) => command({
  op:'move', id, version, date:fixtureDay, time:'14:30', professionalId:a, via:'arraste'
})));
assert.equal(moves.filter(({code}) => code === 0).length, 1);
assert.match(moves.find(({code}) => code !== 0).stderr, /BK003/);
assert.equal(claims.filter(({id}) => find(id).startsAt.includes('18:00:00')).length, 1);
console.log('OK disputa site × administração, duas criações simultâneas em profissionais distintos e duas remarcações para o mesmo destino.');

const recover = (attempt, timestamp = new Date().toISOString(), actor = 0) => identity(actor) +
  `select booking_api.admin_agenda_recover('${attempt}','create',${literal(timestamp)}::timestamptz);`;
const recovered = JSON.parse(run(recover(key)));
assert.equal(recovered.state,'committed');
assert.deepEqual(recovered.result,booked);
run(identity(0,'aal1')+`select booking_api.admin_agenda_recover('${key}','create',now());`,'42501');
const separate = JSON.parse(run(recover(key, undefined, 1)));
assert.deepEqual(separate, {state:'closed'});
assert.deepEqual(JSON.parse(run(recover(key))),recovered);
const lostBefore = randomUUID();
assert.deepEqual(JSON.parse(run(recover(lostBefore))),{state:'closed'});
run(command(make('10:30',shared,b),lostBefore),'BK018');
const stale = new Date(Date.now()-72*3600000).toISOString();
assert.deepEqual(JSON.parse(run(recover(randomUUID(),stale))),{state:'unknown'});
const uncertain = randomUUID();
const simultaneous = await concurrently([command(make('10:30',shared,b), uncertain), recover(uncertain)]);
const recoveredRace = JSON.parse(run(recover(uncertain)));
assert.ok(simultaneous[1].code===0);
assert.ok(recoveredRace.state==='committed' ? simultaneous[0].code===0 : /BK018/.test(simultaneous[0].stderr));
for (const role of ['anon','authenticated','service_role']) {
  run(`set role ${role}; select * from booking.admin_closed_attempts;`,'42501');
}
run(identity(1)+"select booking_api.admin_audit_history();",'42501');
const reference = booked.id.replaceAll('-','').slice(0,12);
const audited = JSON.parse(run(identity()+`select booking_api.admin_audit_history('agenda','move','${reference}',0);`));
assert.ok(audited.rows.some(({reference: current,operation,via})=>current===reference && operation==='move' && via==='arraste'));
assert.ok(audited.rows.every((item)=>!JSON.stringify(item).includes(booked.id)));
console.log('OK recuperação confirmada, isolamento por autor, tentativa fechada, janela expirada, corrida e filtragem de auditoria.');


const capacityDay = new Date(Date.parse(fixtureDay+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
function publicCapacity() {
  const slots = JSON.parse(run(`set role service_role;
    select booking_api.availability('outros-cuidados','${capacityDay}','${capacityDay}',false);`));
  return slots.find(({inicio})=>inicio==='15:00')?.vagasRestantes ?? 0;
}
assert.equal(publicCapacity(),2);
result({ ...make('15:00',shared,a), date:capacityDay });
assert.equal(publicCapacity(),1);
result({ ...make('15:00',shared,b), date:capacityDay });
assert.equal(publicCapacity(),0);
console.log('OK capacidade pública compartilhada caiu de 2 para 1 e depois para 0 ao reservar os dois profissionais.');

run(`update booking.clinic_settings set booking_enabled=false;
  update booking.admin_users set permissions=permissions||array['patients.read','patients.link'] where user_id='${owner}';`);
run('set role service_role; select booking_api.catalog();','BK001');
run(`set role service_role; select booking_api.availability('avaliacao-geral','${capacityDay}','${capacityDay}',false);`,'BK001');
run(`set role service_role; select booking_api.request_appointment('avaliacao-geral','${capacityDay}',
  '${capacityDay} 09:00:00-03','Contato Público Fictício','+5510000000000','','v12-teste-1',repeat('5',64),repeat('6',64));`,'BK001');
for (const role of ['anon','authenticated','service_role']) {
  run(`set role ${role}; select booking.admin_test_clinic();`,'42501');
}

const previewAvailability = (event) => JSON.parse(run(identity()+`select booking_api.admin_agenda_availability(
  '${evaluation}','${a}','${capacityDay}',${event ? literal(event) : 'null'});`));
assert.ok(previewAvailability().includes('09:00'));
const previewKey = randomUUID();
const previewPayload = { op:'create', professionalId:a, date:capacityDay, time:'09:00', serviceId:evaluation, patientId:contactBefore };
const previewReceipt = result(previewPayload,previewKey);
assert.equal(run(`select count(*) from booking.appointments where lineage_id='${previewReceipt.id}' and patient_id='${contactBefore}';`),'1');
assert.deepEqual(JSON.parse(run(recover(previewKey))),{state:'committed', result:previewReceipt});
assert.deepEqual(result(previewPayload,previewKey),previewReceipt);
run(command({...previewPayload,time:'09:30'},previewKey),'BK004');
assert.ok(previewAvailability(previewReceipt.id).includes('10:00'));
const previewEvent = () => read(capacityDay).events.find(({id})=>id===previewReceipt.id);
const previewMove = result({op:'move',id:previewReceipt.id,version:previewEvent().version,date:capacityDay,time:'10:00',professionalId:a,via:'arraste'});
assert.equal(previewMove.id,previewReceipt.id);
assert.ok(previewEvent().startsAt.includes('13:00:00'));
assert.equal(result({op:'cancel',id:previewReceipt.id,version:previewEvent().version}).status,'cancelado');
assert.equal(previewEvent().status,'cancelado');
const privateBlock=result({op:'block',professionalId:a,date:capacityDay,time:'10:00',end:'11:00',reason:'folga'});
const registeredBlock=read(capacityDay).events.find(({id})=>id===privateBlock.id);
assert.equal(result({op:'unblock',id:privateBlock.id,version:registeredBlock.version}).status,'liberado');
assert.equal(run(`select booking_enabled from booking.clinic_settings`),'f');

run(`update booking.admin_agenda_commands set expires_at=now()-interval '1 second' where actor_id='${owner}' and key='${previewKey}';`);
assert.deepEqual(JSON.parse(run(recover(previewKey,stale))),{state:'committed', result:previewReceipt});
assert.deepEqual(result(previewPayload,previewKey),previewReceipt);
assert.equal(run(`select count(*) from booking.appointments where lineage_id='${previewReceipt.id}';`),'2');
assert.deepEqual(JSON.parse(run(recover(lostBefore,stale))),{state:'closed'});
assert.deepEqual(JSON.parse(run(recover(randomUUID(),stale))),{state:'unknown'});
console.log('OK configuração do Preview: agendamento público bloqueado e Agenda Pro com horários, paciente vinculado, remarcação, cancelamento e recuperação idempotente.');
