import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function testClinicalDocuments({
  sql,session,json,write,race,profA,identities,patientFixture,patient,appointment,otherAppointment,record,create,
}) {
  const grant="array['documents.clinical','documents.attendance','documents.write','documents.finalize','documents.cancel']";
  sql(`update booking.admin_users set permissions=permissions||${grant}
    where user_id in (${Object.values(identities).map(({id})=>"'"+id+"'").join(',')});`);
  sql(`update booking.admin_users set permissions=array_remove(permissions,'documents.write') where user_id='${identities.readOnly.id}';`);
  const future=randomUUID();
  const futurePatient=patientFixture('Paciente Fictício Futuro',[{id:future,prof:profA,hours:260,confirmed:true}]);
  const futureDraft=sql(write({...create,appointment:future},undefined,'dentist',futurePatient));
  const futureEvent={op:'tooth',record:futureDraft,tooth:11,surfaces:['I'],stage:'performed',condition:'restoration',notes:''};
  sql(write(futureEvent,undefined,'dentist',futurePatient),'BK008');
  sql(write({...futureEvent,stage:'planned'},undefined,'dentist',futurePatient));
  sql(write({op:'finalize',record:futureDraft,version:1},undefined,'dentist',futurePatient),'BK008');
  const change=(payload,key=randomUUID(),actor='dentist')=>
    session(actor)+`select booking_api.admin_document_write('${key}',${json(payload)});`;
  const read=(id,actor='dentist',version=null,aal='aal2')=>
    session(actor,aal)+`select booking_api.admin_document_read('${id}',${version},true);`;
  const attendance={op:'create',kind:'attendance',appointment,record:null,content:{}};
  sql(change(attendance,undefined,'reception'),'BK008');
  sql(change({...attendance,appointment:future},undefined,'reception'),'BK008');
  sql(`insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at,finished_at,left_at)
    select id,professional_id,starts_at-interval '12 minutes',starts_at,starts_at+interval '22 minutes',starts_at+interval '29 minutes'
    from booking.appointments where id='${appointment}';`);
  for (const role of ['anon','authenticated','service_role']) {
    sql(`set role ${role};select * from booking.clinical_documents;`,'42501');
    sql(`set role ${role};select * from booking.clinical_document_versions;`,'42501');
  }
  const attendanceId=sql(change(attendance,undefined,'reception'));
  const attendanceDraft=JSON.parse(sql(read(attendanceId,'reception'))).document;
  assert.equal(attendanceDraft.facts.seconds,2460);
  assert.equal(attendanceDraft.facts.arrival,sql(`select to_jsonb(arrived_at)#>>'{}' from booking.reception_journeys where appointment_id='${appointment}';`));
  const correction={op:'journey-correct',id:appointment,
    version:sql(`select to_jsonb(updated_at)#>>'{}' from booking.appointments where id='${appointment}';`),
    milestone:'departure',localTime:sql(`select to_char((left_at + interval '5 minutes') at time zone 'America/Sao_Paulo','YYYY-MM-DD"T"HH24:MI') from booking.reception_journeys where appointment_id='${appointment}';`),
    reason:'erro-de-registro'};
  sql(`update booking.admin_users set permissions=permissions||array['reception.correct','reception.read']
    where user_id='${identities.owner.id}';`);
  const correctCommand=session('owner')+`select booking_api.admin_agenda_command('${randomUUID()}',${json(correction)});`;
  sql(correctCommand);
  sql(change({op:'finalize',id:attendanceId,version:1},undefined,'reception'),'BK010');
  sql(change({op:'revise',id:attendanceId,version:1,content:{}},undefined,'reception'));
  sql(change({op:'finalize',id:attendanceId,version:2},undefined,'reception'));
  const finalDeclaration=JSON.parse(sql(read(attendanceId,'reception'))).document;
  assert.equal(finalDeclaration.facts.seconds,2760);
  assert.equal(JSON.parse(sql(read(attendanceId,'reception',1))).document.facts.seconds,2460);

  const drug={name:'Medicamento Fictício A',strength:'Concentração fictícia',presentation:'Apresentação fictícia',
    instructions:'Posologia informada pelo dentista fictício',route:'Via de teste',duration:'Duração fictícia',quantity:'Quantidade fictícia'};
  const prescription={op:'create',kind:'prescription',appointment,record,content:{medications:[drug,{...drug,name:'Medicamento Fictício B'}],notes:'Marcador clínico confidencial'}};
  sql(change(prescription,undefined,'reception'),'42501');
  sql(change(prescription,undefined,'owner'),'42501');
  sql(change(prescription,undefined,'readOnly'),'42501');
  sql(change({...prescription,appointment:otherAppointment}),'42501');
  sql(change({...prescription,content:{...prescription.content,medications:[]}}),'BK005');
  const key=randomUUID();
  const rx=sql(change(prescription,key));
  assert.equal(sql(change(prescription,key)),rx);
  sql(change({...prescription,content:{...prescription.content,notes:'Outro'}},key),'BK004');
  const certificate={op:'create',kind:'certificate',appointment,record,content:{leave:'Período fictício definido pelo profissional',notes:'Observação autorizada fictícia'}};
  const cert=sql(change(certificate));
  assert.notEqual(cert,rx);
  for (const role of ['other','reception']) sql(read(rx,role),'BK009');
  for (const role of ['owner','finance']) sql(read(rx,role),'42501');
  sql(read(rx,'dentist',null,'aal1'),'42501');
  const receptionRows=JSON.parse(sql(session('reception')+"select booking_api.admin_documents_list('{}');")).rows;
  assert.deepEqual(receptionRows.map(({id})=>id),[attendanceId]);
  const matches=JSON.parse(sql(session()+"select booking_api.admin_documents_list('{\"kind\":\"certificate\"}');")).rows;
  assert.equal(matches[0].id,cert);
  assert.equal(JSON.parse(sql(session()+`select booking_api.admin_documents_encounters('prescription','','${appointment}');`))[0].records[0].id,record);

  const revisions=await Promise.all(['Revisão A','Revisão B'].map((notes)=>race(change({op:'revise',id:rx,version:1,content:{...prescription.content,notes}}))));
  assert.equal(revisions.filter((result)=>!result.error).length,1);
  assert.match(revisions.find((result)=>result.error).stderr,/BK010/);
  sql(change({op:'finalize',id:rx,version:2}));
  sql(change({op:'revise',id:rx,version:3,content:prescription.content}),'BK022');
  sql(`update booking.clinical_documents set content='{}' where id='${rx}';`,'BK022');
  sql(change({op:'cancel',id:rx,version:3,reason:'   '}),'BK005');
  sql(change({op:'cancel',id:rx,version:3,reason:'Correção fictícia do documento'}));
  const original=JSON.parse(sql(read(rx,'dentist',3)));
  assert.equal(original.document.state,'final');
  assert.equal(original.current,'cancelled');
  assert.equal(original.document.content.medications.length,2);
  const replacement={op:'replace',id:rx,version:4,reason:'Versão corrigida fictícia',content:prescription.content};
  const replacementKey=randomUUID();
  const newId=sql(change(replacement,replacementKey));
  assert.equal(sql(change(replacement,replacementKey)),newId);
  sql(change(replacement),'BK010');
  assert.equal(JSON.parse(sql(read(newId))).document.replaces,rx);
  sql(`update booking.clinical_document_versions set reason='mudança' where document_id='${rx}';`,'BK022');
  const audit=sql(`select jsonb_agg(agenda_details) from booking.audit_logs
    where subject_id in ('${rx}','${newId}','${attendanceId}') and action='clinical.document';`);
  assert.match(audit,/cancel/);
  assert.match(audit,/pdf/);
  assert.doesNotMatch(audit,/Marcador clínico confidencial|Posologia informada|Correção fictícia/);
  assert.equal(JSON.parse(sql(read(attendanceId,'reception'))).document.facts.patient,
    sql(`select full_name from booking.patients where id='${patient}';`));
  console.log('✓ Documentos, permissões, horários auditados, futuro e odontograma protegido, concorrência, revisões e cancelamento.');
}
