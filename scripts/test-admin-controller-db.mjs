import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { container } from './booking-db-test-target.mjs';

const database=process.env.BOOKING_DB_TEST_DATABASE;
assert.match(database??'',/^icon_booking_test_[a-f0-9]{12}$/);
const args=['exec','-i',container,'psql','-U','postgres','-d',database,'-XqAt','-v','ON_ERROR_STOP=1'];
const quote=(text)=>"'"+String(text).replaceAll("'","''")+"'";
const json=(value)=>quote(JSON.stringify(value))+'::jsonb';
const source=(statement)=>'\\set VERBOSITY verbose\n'+statement+'\n';
function sql(statement,expected) {
  const result=spawnSync('docker',args,{input:source(statement),encoding:'utf8',timeout:15000});
  if (expected) {assert.notEqual(result.status,0);assert.match(result.stderr,new RegExp('ERROR:\\s+'+expected));}
  else assert.equal(result.status,0,result.stderr);
  return result.stdout.trim();
}
function concurrently(statement) {
  return new Promise((resolve,reject)=>{
    const child=execFile('docker',args,{timeout:15000},(error,stdout,stderr)=>resolve({error,stdout,stderr}));
    child.stdin.on('error',reject);
    child.stdin.end(source(statement));
  });
}
assert.equal(sql("select test_environment from booking.clinic_settings"),'t');
assert.equal(sql("select exists(select 1 from supabase_migrations.schema_migrations where version='20261209000200')"),'t');
const grants=['controller.read','controller.classify','controller.reconcile','controller.close','controller.reopen','controller.export',
  'finance.read','finance.receivables','finance.receive','finance.pay','finance.manage','finance.create','finance.reverse'];
function user(role,permissions,professional=null) {
  const id=randomUUID(),sessionId=randomUUID();
  sql(`insert into auth.users(id) values('${id}');
    insert into auth.sessions(id,user_id) values('${sessionId}','${id}');
    insert into booking.admin_users(user_id,role,professional_id,permissions,active)
      values('${id}',${quote(role)},${professional ? quote(professional) : 'null'},array[${['admin.access','admin.finance',...permissions].map(quote)}],true);`);
  return {id,sessionId};
}
const owner=user('proprietario',grants), finance=user('operador',grants), plain=user('operador',['controller.read']);
const dentist=user('profissional',grants,'10000000-0000-4000-8000-000000000001');
const session=(actor,aal='aal2')=>`set request.jwt.claims=${quote(JSON.stringify({sub:actor.id,session_id:actor.sessionId,aal}))};set role authenticated;`;
const write=(command,key=randomUUID(),actor=owner)=>session(actor)+`select booking_api.admin_controller_write('${key}',${json(command)});`;
const save=(command,key,actor)=>JSON.parse(sql(write(command,key,actor)));
const query=(data,actor=owner,aal='aal2')=>session(actor,aal)+`select booking_api.admin_controller_query(${json(data)});`;
const read=(data,actor)=>JSON.parse(sql(query(data,actor)));
const financeCommand=(payload,key=randomUUID())=>session(owner)+`select booking_api.admin_finance_write('${key}',${json(payload)});`;
const requireStatus=(op,expected,actor=owner)=>sql(write(op,undefined,actor),expected);

const [month,day,previous,current,currentDay]=JSON.parse(sql(`select jsonb_build_array(
  (date_trunc('month',now() at time zone 'America/Sao_Paulo')-interval '1 month')::date,
  (date_trunc('month',now() at time zone 'America/Sao_Paulo')-interval '1 month' + interval '5 days')::date,
  (date_trunc('month',now() at time zone 'America/Sao_Paulo')-interval '2 months' + interval '5 days')::date,
  date_trunc('month',now() at time zone 'America/Sao_Paulo')::date,
  (now() at time zone 'America/Sao_Paulo')::date);`));
for (const role of ['anon','authenticated','service_role']) {
  for (const table of ['controller_dimensions','controller_activity','controller_statement','controller_matches','controller_periods']) {
    sql(`set role ${role};select * from booking.${table};`,'42501');
  }
}
sql(query({op:'options'},owner,'aal1'),'42501');
sql(query({op:'options'},dentist),'42501');
sql(query({op:'export',date:month},plain),'42501');
sql(session(finance)+"select booking_api.admin_clinical_list('');",'42501');
const {dimensions,banks}=read({op:'options'},finance);
const bank=banks[0].id;
const dim=(code)=>dimensions.find((item)=>item.code===code).id;
const financeId=(code)=>sql(`select id from booking.finance_catalog where code=${quote(code)};`);
const pix=financeId('pix'),credit=financeId('credit-card'),cash=financeId('cash');
const {id:center}=save({op:'dimension',kind:'center',code:'TESTE',name:'Centro fictício',reason:'Cadastro de teste'});
const supplier=sql(financeCommand({op:'catalog',kind:'supplier',name:'Fornecedor fictício V18'}));
const category=sql(financeCommand({op:'catalog',kind:'category',name:'Categoria fictícia V18'}));
const expense=sql(financeCommand({op:'payable',amount:3300,parts:1,due:day,competency:day,
  description:'Custo direto fictício',supplier,category}));
const income=randomUUID(),patient=randomUUID(),appointment=randomUUID(),record=randomUUID(),plan=randomUUID(),budget=randomUUID();
const professional='10000000-0000-4000-8000-000000000001';
sql(`insert into booking.patients(id,full_name,phone) values('${patient}','Pessoa Fictícia V18','+5510000000818');
insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version,status)
  select '${appointment}','${patient}','${professional}','20000000-0000-4000-8000-000000000001',
    t,t+interval '30 minutes',tstzrange(t,t+interval '30 minutes','[)'),'TST-'||upper(replace('${appointment}','-','')),'seed-teste','qa-v18','solicitado'
    from (select now()-interval '130 days' t) q;
insert into booking.clinical_records(id,patient_id,professional_id,appointment_id,author_id,state,content)
  values('${record}','${patient}','${professional}','${appointment}','${owner.id}','draft','{}');
insert into booking.treatment_plans(id,patient_id,professional_id,record_id,title,author_id)
  values('${plan}','${patient}','${professional}','${record}','Plano fictício V18','${owner.id}');
insert into booking.treatment_budgets(id,plan_id,author_id,status) values('${budget}','${plan}','${owner.id}','approved');
insert into booking.treatment_budget_versions(budget_id,version,status,terms,author_id,operation)
  values('${budget}',1,'approved','{}','${owner.id}','accept');
insert into booking.finance_titles(id,kind,description,patient_id,budget_id,budget_version,approved_items,original,discount,surcharge,entry,competency,author_id)
  values('${income}','receivable','Receita fictícia', '${patient}','${budget}',1,array[gen_random_uuid()],10001,101,0,0,'${day}','${owner.id}');
insert into booking.finance_installments(title_id,number,due_on,amount) values('${income}',1,'${day}',9900);`);
const installment=(title)=>sql(`select id from booking.finance_installments where title_id='${title}';`);
const receipt=sql(financeCommand({op:'receive',id:installment(income),date:day,due:day,parts:1,account:bank,method:credit,amount:9900,fee:200}));
const settlement=sql(financeCommand({op:'settle',id:receipt,date:day}));
const payment=sql(financeCommand({op:'pay',id:installment(expense),date:day,account:bank,method:pix,amount:3300}));
sql(financeCommand({op:'opening',date:day,account:bank,amount:500,reason:'Saldo inicial fictício'}));
const report=(regime,date=month,selectCenter)=>read({op:'report',date,regime,center:selectCenter});
assert.equal(report('cash').unclassified_count,2);
assert.equal(report('accrual').gross,0);
assert.equal(report('accrual').without_competence,2);
requireStatus({op:'classify',id:income,account:dim('1'),center,reason:'Classificação fictícia'},'42501',plain);
save({op:'classify',id:income,account:dim('1'),center,reason:'Classificação fictícia'});
save({op:'classify',id:expense,account:dim('3.1'),center,reason:'Custo de materiais fictício'});
const revenue={op:'recognize',id:income,date:day,reason:'Serviço fictício prestado'};
const recognitionKey=randomUUID();
const recognize=save(revenue,recognitionKey);
assert.deepEqual(save(revenue,recognitionKey),recognize);
assert.deepEqual(read({op:'recover',id:recognitionKey}),recognize);
requireStatus(revenue,'BK008');
assert.deepEqual(save({op:'recognize',id:expense,date:day,reason:'Insumo fictício consumido'}).id.length,36);
save({op:'goal',date:month,revenue:10000,result:6500,reason:'Meta fictícia'});
const reference=(r)=>[r.gross,r.deductions,r.net,r.direct,r.financial,r.result,r.margin];
assert.deepEqual(reference(report('cash',month,center)),[9900,0,9900,-3300,-200,6400,64.65]);
assert.deepEqual(reference(report('accrual')),[10001,-101,9900,-3300,-200,6400,64.65]);
assert.deepEqual(report('cash').monthly[0].goal,{revenue:10000,result:6500});
assert.equal(report('accrual').without_competence,0);
assert.equal(read({op:'history',id:income}).classifications.length,1);
save({op:'dimension',id:center,active:false,reason:'Inativação fictícia'});
assert.equal(report('cash',month,center).result,6400);
requireStatus({op:'classify',id:expense,account:dim('3.2'),center,reason:'Centro inativo'},'BK005');
save({op:'dimension',id:center,active:true,reason:'Reativação fictícia'});

const file={op:'import',account:bank,rows:[
  {date:day,amount:7000,reference:'V18-CARD-A'},{date:day,amount:2700,reference:'V18-CARD-B'},
  {date:day,amount:-3300,reference:payment},
]};
const importKey=randomUUID();
const imported=save(file,importKey);
assert.deepEqual(save(file,importKey),imported);
requireStatus({...file,rows:[...file.rows].reverse()},'BK010');
requireStatus({...file,rows:[{date:day,amount:7001,reference:'V18-CARD-A'}]},'BK010');
const statement=()=>read({op:'bank',account:bank,date:month});
const rows=statement().statements;
assert.equal(rows.find(({reference})=>reference===payment).suggested,payment);
assert.equal(sql('select count(*) from booking.finance_events;'),'4');
const negative=rows.find(({reference})=>reference===payment).id;
const grouped=rows.filter(({reference})=>reference!==payment).map(({id})=>id);
requireStatus({op:'match',account:bank,statements:[grouped[0]],movements:[settlement]},'BK008');
const diverged=save({op:'match',account:bank,statements:[grouped[0]],movements:[settlement],reason:'Divergência fictícia'});
assert.equal(statement().history[0].difference,rows.find(({id})=>id===grouped[0]).amount-9700);
save({op:'unmatch',id:diverged.id,reason:'Retorno para conferência'});
assert.ok(statement().history.find(({id})=>id===diverged.id).undone_at);
save({op:'match',account:bank,statements:[negative],movements:[payment]});
const combined={op:'match',account:bank,statements:grouped,movements:[settlement]};
const simultaneous=await Promise.all([concurrently(write(combined,undefined,owner)),concurrently(write(combined,undefined,finance))]);
assert.equal(simultaneous.filter(({error})=>!error).length,1);
assert.match(simultaneous.find(({error})=>error).stderr,/BK010/);
assert.equal(statement().statements.length,0);
assert.equal(statement().movements.length,0);
assert.equal(read({op:'month',date:month}).banks[0].internal,6900);
const close={op:'close',date:month,reason:'Fechamento fictício conferido'};
requireStatus(close,'BK008');
save({op:'balance',account:bank,date:month,amount:6900,reason:'Saldo fictício de extrato'});
save(close);
assert.equal(read({op:'month',date:month}).closed,true);
requireStatus({op:'goal',date:month,revenue:1,result:0,reason:'Período fechado'},'BK018');
requireStatus({op:'classify',id:expense,account:dim('3.2'),center,reason:'Período fechado'},'BK018');
sql(financeCommand({op:'transfer',date:day,account:bank,destination:cash,amount:100,reason:'Período fechado'}),'BK018');
sql(financeCommand({op:'transfer',date:previous,account:bank,destination:cash,amount:100,reason:'Saldo posterior fechado'}),'BK018');
requireStatus({op:'reopen',date:month,reason:'Reabertura fictícia'},'42501',finance);
save({op:'reopen',date:month,reason:'Reabertura fictícia'});
assert.deepEqual(read({op:'month',date:month}).history.map(({closed})=>closed),[false,true]);
sql(financeCommand({op:'transfer',date:currentDay,account:bank,destination:cash,amount:100,reason:'Transferência interna fictícia'}));
assert.equal(report('cash',current).result,0);
sql(financeCommand({op:'reverse',id:receipt,date:currentDay,reason:'Estorno fictício após liquidação'}));
assert.deepEqual(reference(report('cash',current)),[-9900,0,-9900,0,200,-9700,97.98]);
save({op:'recognize-reverse',id:recognize.id,date:currentDay,reason:'Estorno fictício de competência'});
assert.equal(report('accrual',current).result,-9700);
assert.equal(report('cash').result,6400);
assert.equal(read({op:'history',id:income}).recognitions.length,2);
sql(`insert into booking.finance_events(kind,installment_id,amount,effective_on,reason,actor_id)
  values('adjust','${installment(income)}',-50,'${currentDay}','Desconto fictício posterior','${owner.id}');`);
const adjusted=save({...revenue,date:currentDay,reason:'Competência revisada com desconto autorizado'});
assert.equal(report('accrual',current).deductions,-50);
save({op:'recognize-reverse',id:adjusted.id,date:currentDay,reason:'Estorno do valor ajustado'});
assert.equal(report('accrual',current).result,-9700);
console.log('✓ V18: DRE independente, caixa/competência, taxas, estornos, importação, conciliação, metas, fechamento, AAL2, RLS e concorrência.');
