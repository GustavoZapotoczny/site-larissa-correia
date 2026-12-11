import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { auth,browser,fixture,origin,otp } from './admin-browser-fixtures.mjs';
import { assertDisposableBrowserTarget,sql } from './admin-local-fixtures.mjs';

assertDisposableBrowserTarget(2511);
const serial=randomUUID().slice(0,8);
const name='Paciente Fictício Jornada '+serial.replace(/\d/g,(digit)=>String.fromCharCode(107+Number(digit)));
const reason='Homologação fictícia V25.3';
const journeyProfessional=randomUUID();
const db=(token)=>createClient(auth.url,auth.publishable,{db:{schema:'booking_api'},
  auth:{persistSession:false,autoRefreshToken:false}, ...(token ? {global:{headers:{Authorization:'Bearer '+token}}}: {})});
const stage=(n,value)=>console.log(n+' '+value);
async function rpc(client,name,args={}) {
  const result=await client.rpc(name,args);
  if (result.error) throw Error(name+' '+result.error.code+' '+result.error.message);
  return result.data;
}
const query=(client,name,p_data)=>rpc(client,'admin_'+name+'_query',{p_data});
const write=(client,name,p_data)=>rpc(client,'admin_'+name+'_write',{p_key:randomUUID(),p_data});
const id=(result)=>typeof result==='string' ? result : result.id;
async function staff(role,grants) {
  const account=await fixture(role);
  if (grants.length) sql(`update booking.admin_users set permissions=permissions||array[${grants.map((grant)=>"'"+grant+"'").join(',')}] where user_id='${account.id}';`);
  if (role==='dentista') sql(`update booking.admin_users set professional_id='${journeyProfessional}' where user_id='${account.id}';`);
  const client=db();
  assert.equal((await client.auth.signInWithPassword({email:account.email,password:account.password})).error,null);
  const enrollment=await client.auth.mfa.enroll({factorType:'totp'});
  assert.equal(enrollment.error,null);
  const result=await client.auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:otp(enrollment.data.totp.secret)});
  assert.equal(result.error,null);
  const {access_token,refresh_token}=result.data;
  const claims=JSON.parse(Buffer.from(access_token.split('.')[1],'base64url').toString('utf8'));
  assert.equal(claims.aal,'aal2');
  const page=await browser.newPage();
  await page.context().addCookies(Object.entries({icon_admin_access:access_token,icon_admin_refresh:refresh_token})
    .map(([name,value])=>({name,value,url:origin,httpOnly:true,sameSite:'Lax'})));
  return {account,page,client:db(access_token)};
}
async function publicBooking(day) {
  const window=randomUUID();
  sql(`insert into booking.professional_services(professional_id,service_id)
      values('${journeyProfessional}',(booking.online_service('avaliacao-geral')).id);
    insert into booking.working_hours(id,professional_id,weekday,opens_at,closes_at,effective_dates,active)
      values('${window}','${journeyProfessional}',extract(dow from '${day}'::date),time '00:00',time '23:59',
        daterange('${day}'::date,'${day}'::date,'[]'),true);`);
  try {
    const res=await fetch(origin+`/api/agendamento/disponibilidade?data=${day}`,{headers:{'X-Booking-Service':'avaliacao-geral'}});
    assert.equal(res.status,200);
    const slots=await res.json();
    const eligible=sql(`select to_char(starts_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
      from booking.available_slots(booking.online_service('avaliacao-geral'),booking.test_clinic(),'${day}','${day}',now(),null)
      group by starts_at having bool_and(professional_id='${journeyProfessional}');`).split('\n');
    const slot=slots.find(({id})=>eligible.includes(id.replace('.000Z','Z')));
    if (!slot) return null;
    const request=await fetch(origin+'/api/agendamento/solicitacoes',{method:'POST',
      headers:{Origin:origin,'Content-Type':'application/json','Idempotency-Key':randomUUID()},
      body:JSON.stringify({motivoId:'avaliacao-geral',data:day,horarioId:slot.id,avisoVersao:'v12-teste-1',
        contato:{nome:name,telefone:'(10) 00000-0041',email:'',ciente:true}})});
    assert.equal(request.status,200);
    return (await request.json()).protocolo;
  } finally {
    sql(`delete from booking.working_hours where id='${window}';
      delete from booking.professional_services where professional_id='${journeyProfessional}';`);
  }
}
function simulateVisitDay(protocol, day) {
  // A late-day run may only be able to create a future public booking.
  // Advance this synthetic visit through a new version of its lineage.
  assert.equal(process.env.ICON_QA_DB_CONTAINER,'supabase_db_icon-v2551-homologacao');
  assert.match(protocol,/^TST-[A-F0-9]{32}$/);
  assert.match(day,/^\d{4}-\d{2}-\d{2}$/);
  const moved=sql(`with original as (
    update booking.appointments set status='remarcado'
    where protocol='${protocol}' and status='solicitado' and professional_id='${journeyProfessional}'
      and (starts_at at time zone 'America/Sao_Paulo')::date>'${day}'
    returning *
  )
  insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,rescheduled_from)
  select patient_id,professional_id,service_id,t,t+(ends_at-starts_at),
    tstzrange(t-(starts_at-lower(occupied)),t+(upper(occupied)-starts_at),'[)'),
    booking.test_protocol(),'remarcacao-teste',privacy_notice_version,id
  from original cross join (select '${day} 12:00:00 America/Sao_Paulo'::timestamptz t) d
  returning lineage_id;`);
  assert.match(moved,/^[a-f0-9-]{36}$/);
}
try {
  sql(`insert into booking.professionals(id,display_name,active) values('${journeyProfessional}','Dentista fictício da jornada ${serial}',true);`);
  const owner=await staff('administrador',['crm.read','crm.write','procedures.write','budgets.read','budgets.write','budgets.decide',
    'portal.identity','portal.publish','bi.read','bi.operations','bi.financial','intelligence.read']);
  const dentist=await staff('dentista',['clinical.read','clinical.create','clinical.finalize','plans.read','plans.write',
    'documents.clinical','documents.write','documents.finalize','portal.publish']);
  const finance=await staff('financeiro',[]);
  const reception=await staff('recepcao',[]);
  const day=sql("select (now() at time zone 'America/Sao_Paulo')::date;");
  const {client:o,page}=owner,{client:d}=dentist,{client:f}=finance,{client:r}=reception;
  const site=await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  assert.equal(site.status(),200);
  await page.locator('h1').waitFor();
  stage('01','Home real no Chromium');
  const forceFuture=process.env.ICON_JOURNEY_FUTURE==='1';
  let protocol=forceFuture ? null : await publicBooking(day);
  if (!protocol) {
    const future=sql(`select ('${day}'::date+1)::text;`);
    protocol=await publicBooking(future);
    assert.ok(protocol,'Sem horário elegível para o profissional fictício.');
    simulateVisitDay(protocol,day);
    stage('02a','janela futura pública e avanço do calendário pela fixture de remarcação');
  }
  const appointmentInfo=JSON.parse(sql(`select jsonb_build_object('appointment',a.id,'lineage',a.lineage_id,'patient',a.patient_id,'professional',a.professional_id)
    from booking.appointments root join booking.appointments a on a.lineage_id=root.id and a.status<>'remarcado'
    where root.protocol='${protocol}';`));
  const {appointment,lineage,patient,professional}=appointmentInfo;
  assert.equal(professional,journeyProfessional);
  stage('02','solicitação HTTP criou paciente e consulta');
  const requests=await rpc(o,'admin_operational_read',{p_module:'requests',p_filters:{protocol}});
  assert.ok(requests.rows.some((item)=>item.id===lineage));
  const inbox=await query(o,'crm',{op:'inbox',search:name});
  assert.ok(inbox.some((item)=>item.id===lineage));
  const lead=id(await write(o,'crm',{op:'create',appointment:lineage,origin:'website',channel:'website',interest:'Avaliação fictícia',priority:'normal'}));
  stage('03','Solicitações e CRM compartilharam a origem');
  async function agenda(client,op) {
    const version=sql(`select to_jsonb(updated_at)#>>'{}' from booking.appointments where id='${appointment}';`);
    return rpc(client,'admin_agenda_command',{p_key:randomUUID(),p_payload:{op,id:lineage,version}});
  }
  await agenda(o,'confirm');
  stage('04','Agenda confirmou a mesma linhagem');
  const profile=await rpc(o,'admin_patient_profile',{p_id:patient});
  assert.equal(profile.id,patient);
  stage('05','cadastro existente vinculado');
  await agenda(r,'arrive');
  stage('06','check-in persistido');
  await agenda(d,'start');
  stage('07','início persistido');
  const clinical=(p_data)=>rpc(d,'admin_clinical_write',{p_patient:patient,p_key:randomUUID(),p_data});
  const questions=['health','allergies','medications','cardiovascular','diabetes','hypertension','coagulation',
    'surgeries','dental','habits','pregnancy','notes'];
  const content=Object.fromEntries(questions.map(question=>[question,{answer:'nao-informado',detail:''}]));
  await clinical({op:'anamnesis',version:0,content});
  const record=await clinical({op:'create',appointment,content:{complaint:reason,history:'',assessment:'',diagnoses:'',procedures:'',evolution:'',observations:''}});
  stage('08','anamnese e evolução no paciente original');
  const tooth=await clinical({op:'tooth',record,tooth:16,surfaces:['O'],stage:'planned',condition:'restoration',notes:''});
  const procedure=await write(o,'treatment',{op:'procedure',code:'V253-'+serial.toUpperCase(),name:'Procedimento fictício',category:'Homologação',description:reason,price:15000,minutes:30,active:true});
  const plan=await write(d,'treatment',{op:'plan-create',record,title:'Plano fictício integrado'});
  await write(d,'treatment',{op:'plan-item',id:plan,version:1,procedure,event:tooth,confirmImport:true,stage:1,quantity:1,priority:'routine',notes:''});
  const [item]= (await query(d,'treatment',{op:'plan',id:plan})).items;
  assert.equal(item.tooth,16);
  stage('09','FDI importado para o plano, com confirmação');
  await clinical({op:'finalize',record,version:1});
  await agenda(d,'finish');
  await agenda(r,'depart');
  stage('10','evolução finalizada e jornada concluída');
  const doc=await write(d,'document',{op:'create',kind:'certificate',appointment,record,content:{leave:'Período fictício determinado pelo dentista',notes:''}});
  await write(d,'document',{op:'finalize',id:doc,version:1});
  stage('11','documento fictício com consulta e evolução originais');
  const tomorrow=new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10);
  const budget=await write(o,'treatment',{op:'budget-create',id:plan,terms:{items:[{item:item.id,quantity:1,unit:null,discount:0}],
    discount:0,entry:1000,installments:1,validUntil:tomorrow,paymentNotes:reason}});
  await write(o,'treatment',{op:'present',id:budget,version:1});
  stage('12','proposta versionada a partir do plano original');
  await write(o,'treatment',{op:'accept',id:budget,version:2,items:[item.id],reason});
  stage('13','aceite ficcional e valor aprovado');
  const title=await write(f,'finance',{op:'convert',id:budget,version:3,due:tomorrow,entryDue:day,competency:day,responsible:'Operador Fictício'});
  stage('14','título convertido da versão aceita');
  const bank=sql("select id from booking.finance_catalog where code='bank';");
  const method=sql("select id from booking.finance_catalog where code='pix';");
  const part=sql(`select id from booking.finance_installments where title_id='${title}' order by number limit 1;`);
  assert.ok(part);
  const partAmount=Number(sql(`select amount from booking.finance_installments where id='${part}';`));
  const receipt=await write(f,'finance',{op:'receive',id:part,date:day,account:bank,method,amount:partAmount});
  assert.equal(Number(sql(`select received from booking.finance_balances where id='${part}';`)),partAmount);
  stage('15','recebimento e saldo da parcela conferidos');
  const supplier=await write(f,'finance',{op:'catalog',kind:'supplier',name:'Fornecedor fictício '+serial});
  const category=await write(f,'finance',{op:'catalog',kind:'category',name:'Categoria fictícia '+serial});
  const center=(await query(o,'inventory',{op:'options'})).centers[0].id;
  const material=id(await write(o,'inventory',{op:'material',code:'V253-'+serial.toUpperCase(),name:'Insumo fictício',description:'',
    category:'Homologação',manufacturer:'Fictício',location:'Bancada',purchaseUnit:'un',consumptionUnit:'un',conversion:1000,minimum:0,maximum:5000,
    tracksLot:true,tracksExpiry:true,supplier,reason}));
  const purchase=id(await write(o,'inventory',{op:'order',supplier,expected:day,freight:0,items:[{material,quantity:3000,price:100,discount:0}],reason}));
  const [order]=await query(o,'inventory',{op:'orders',id:purchase});
  await write(r,'inventory',{op:'receive',id:order.items[0].id,quantity:3000,date:day,lotCode:'V253-'+serial,expiry:tomorrow,reason});
  const [lot]=await query(o,'inventory',{op:'lots',id:material});
  const lab=(p)=>query(o,'lab',p);
  await write(o,'lab',{op:'partner',supplier,version:0,specialties:'Prótese fictícia',contact:'Contato de teste',days:7,active:true});
  const service=id(await write(o,'lab',{op:'service',supplier,version:0,code:'V253-'+serial,name:'Trabalho fictício',price:9100,days:5,active:true}));
  const job=id(await write(d,'lab',{op:'create',plan,item:item.id,appointment,service,teeth:[16],material:'Resina fictícia',
    shade:'A2',technical:'',references:[],quantity:1,price:9100}));
  const transition=async(client,state,extra={})=>write(client,'lab',{op:'transition',id:job,version:(await lab({op:'order',id:job})).version,state,date:day,reason,...extra});
  await transition(d,'requested');
  await transition(o,'sent');
  await transition(o,'production');
  await transition(o,'proof');
  await write(d,'lab',{op:'event',id:job,version:(await lab({op:'order',id:job})).version,kind:'proof',date:day,appointment,reason});
  await transition(o,'finished');
  await transition(r,'received');
  await transition(o,'checked');
  const stock=id(await write(d,'lab',{op:'consume',id:job,version:(await lab({op:'order',id:job})).version,appointment,lot:lot.id,quantity:1000,center,date:day,confirm:true,reason}));
  assert.ok((await query(d,'lab',{op:'order',id:job})).stock.some(({id})=>id===stock));
  stage('16','compra, lote recebido e consumo ligado à ordem e ao atendimento');
  await transition(d,'installed',{appointment,confirm:true});
  assert.equal((await lab({op:'order',id:job})).state,'installed');
  stage('17','ordem com prova, recebimento e instalação no atendimento vinculado');
  const bill=id(await write(f,'lab',{op:'payable',id:job,version:(await lab({op:'order',id:job})).version,center,category,due:day,date:day,parts:1,reason}));
  const cost=id(await write(f,'lab',{op:'cost',id:job,version:(await lab({op:'order',id:job})).version,center,date:day,reason}));
  assert.equal(sql(`select c.amount=t.original from booking.lab_costs c join booking.lab_payables l on l.order_id=c.order_id
    join booking.finance_titles t on t.id=l.title_id where c.id='${cost}' and t.id='${bill}';`),'t');
  assert.ok((await query(f,'controller',{op:'report',date:day,regime:'accrual'})).direct<=-9100);
  stage('18','custo reconhecido no Controller para o título laboratorial');
  const opp=()=>query(o,'crm',{op:'opportunity',id:lead});
  await write(o,'crm',{op:'link',id:lead,version:(await opp()).version,appointment:lineage,budget});
  const task=id(await write(o,'crm',{op:'task',id:lead,kind:'contact',purpose:'relationship',name:'Follow-up fictício',priority:'normal',due:day,remind:day}));
  await write(o,'crm',{op:'contact',id:lead,purpose:'relationship',task,channel:'phone',outcome:'reached',occurred:new Date().toISOString()});
  stage('19','follow-up registrado na oportunidade que nasceu do agendamento');
  const email='v253-'+serial+'@example.invalid', password=randomBytes(24).toString('hex')+'A!';
  const {data:account,error}=await auth.privileged.auth.admin.createUser({email,password,email_confirm:true});
  assert.equal(error,null);
  const code=randomBytes(32).toString('hex');
  const portal=(client,p_data)=>rpc(client,'portal_staff_write',{p_key:randomUUID(),p_data});
  await portal(o,{op:'issue',patient,account:account.user.id,code,validated:true,reason});
  const documentRelease=id(await portal(d,{op:'publish',patient,id:doc,kind:'document',title:'Atestado fictício'}));
  const budgetRelease=id(await portal(o,{op:'publish',patient,id:budget,kind:'budget',title:'Proposta fictícia'}));
  stage('20','itens publicados usando o paciente e os documentos originais');
  const patientClient=db();
  assert.equal((await patientClient.auth.signInWithPassword({email,password})).error,null);
  const enrollment=await patientClient.auth.mfa.enroll({factorType:'totp'});
  assert.equal(enrollment.error,null);
  assert.equal((await patientClient.auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:otp(enrollment.data.totp.secret)})).error,null);
  assert.equal(await rpc(patientClient,'portal_claim',{p_code:code}),true);
  const patientRead=(p_data)=>rpc(patientClient,'portal_read',{p_data});
  assert.equal((await patientRead({op:'profile'})).name,name);
  assert.ok((await patientRead({op:'documents'})).some((item)=>item.id===documentRelease && item.state==='available'));
  const portalFinance=await patientRead({op:'financial'});
  assert.ok(portalFinance.releases.some((item)=>item.id===budgetRelease && item.state==='approved'));
  assert.ok(portalFinance.titles.some((item)=>item.id===title && item.payments.some((payment)=>payment.id===receipt)));
  stage('21','paciente com MFA consultou as mesmas publicações e o título com pagamento');
  const metrics=await query(o,'bi',{op:'report',section:'operations',period:'custom',from:day,to:day,professional});
  const visitCount=sql(`select count(*) from booking.appointments a left join booking.reception_journeys j on j.appointment_id=a.id
    where a.professional_id='${professional}' and (a.status='concluido' or (a.status='confirmado' and j.finished_at is not null))
      and (a.starts_at at time zone 'America/Sao_Paulo')::date='${day}';`);
  assert.equal(sql(`select a.status='confirmado' and j.finished_at is not null from booking.appointments a
    join booking.reception_journeys j on j.appointment_id=a.id where a.id='${appointment}';`),'t');
  assert.equal(metrics.metrics.completed.value,visitCount);
  assert.ok(Number(visitCount)>0);
  stage('22','concluídos no BI conferidos com as consultas da data e do profissional');
  const asked=await page.request.post(origin+'/api/admin/intelligence',{headers:{Origin:origin},
    data:{action:'ask',question:'Qual foi o custo deste mês?'}});
  assert.equal(asked.status(),200);
  const answer=await asked.json();
  assert.equal(answer.state,'complete');
  assert.ok(answer.decision.focus.includes('financial.cost'));
  stage('23','Copilot local consultado no período');
  assert.equal(sql(`select count(*) from booking.audit_logs where subject_id in ('${lineage}','${record}','${budget}','${title}','${receipt}');`) !== '0',true);
  console.log('OK cadeia persistente e trilha de auditoria');
} finally {
  await browser.close();
}
