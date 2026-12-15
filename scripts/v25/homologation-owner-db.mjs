import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { homologationGrants } from '../../src/lib/admin/homologation-grants.mjs';
import { privateEditionGrants } from '../../src/lib/admin/private-grants.mjs';

const container = 'icon-v25102-postgres';
const baseline = process.argv.includes('--baseline');
const fixtures = { documents:{}, budgets:{} };
const database = 'icon_preview_' + randomUUID().replaceAll('-', '').slice(0,12);
const docker = (...args) => execFileSync('docker', ['exec',container,...args], { stdio: ['ignore','ignore','pipe'] });
function sql(text, expected) {
  const result = spawnSync('docker',['exec','-i',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],
    { input: '\\set VERBOSITY verbose\n' + text, encoding: 'utf8', timeout: 30000 });
  if (expected) {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr,new RegExp('ERROR:\\s+'+expected));
  } else assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}
const q = (v) => "'" + String(v).replaceAll("'", "''") + "'";
const json = (value) => q(JSON.stringify(value))+'::jsonb';
const grantsSql = (permissions) => 'array['+permissions.map(q).join(',')+']';
const issuer = 'https://iqthqceiwjhxgdhbbroi.supabase.co/auth/v1';
const owner = { id:randomUUID(), sid:randomUUID() }, dentist = { id:randomUUID(), sid:randomUUID() };
const professional = '10000000-0000-4000-8000-000000000001';
const secondary = '10000000-0000-4000-8000-000000000002';
const procedure = '20000000-0000-4000-8000-000000000001';
const token = (actor = owner, opts = {}) => `set request.jwt.claims=${q(JSON.stringify({
  sub:actor.id, session_id:actor.sid, role:'authenticated', aal:'aal2', iss:issuer, ...opts,
}))};set role authenticated; `;
const call = (name,args='',actor=owner,opts={}) => token(actor,opts)+`select booking_api.${name}(${args});`;
const read = (name,args='',actor=owner) => JSON.parse(sql(call(name,args,actor)));
const write = (name,data) => sql(call(name,q(randomUUID())+','+json(data)));

docker('createdb','-U','postgres',database);
try {
  const bootstrap = readFileSync('scripts/test-booking-db-isolated.mjs','utf8').split('const bootstrap = `')[1].split('`;')[0];
  sql(`do $$begin
    if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
    if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
    if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
  end$$;`+bootstrap+`
    alter table supabase_migrations.schema_migrations add column name text, add column statements text[];
    grant usage on schema auth to authenticated, anon, service_role;
  `);
  const migrations = readdirSync('supabase/migrations').filter((name)=>name.endsWith('.sql')).sort();
  assert.equal(migrations.length,30);
  sql(migrations.map((n)=>readFileSync('supabase/migrations/'+n,'utf8')+
    "\ninsert into supabase_migrations.schema_migrations(version) values ("+q(n.slice(0,14))+");\n").join('')
    +readFileSync('supabase/seed.sql','utf8'));
  sql(`insert into auth.users(id) values('${owner.id}'),('${dentist.id}');
    insert into auth.sessions(id,user_id) values('${owner.sid}','${owner.id}'),('${dentist.sid}','${dentist.id}');
    insert into booking.admin_users(user_id,role,active,professional_id,permissions)
    values('${owner.id}','proprietario',true,null,${grantsSql(privateEditionGrants.owner)}),
    ('${dentist.id}','profissional',true,'${professional}',${grantsSql(privateEditionGrants.dentist)});
    alter table booking.admin_users add constraint private_edition_grants check (
      (role='proprietario' and professional_id is null and permissions <@ ${grantsSql(privateEditionGrants.owner)})
      or (role='profissional' and professional_id='${professional}' and permissions <@ ${grantsSql(privateEditionGrants.dentist)}));
    alter table booking.portal_members add constraint private_edition_portal_disabled check (false);
    insert into supabase_migrations.schema_migrations(version,name) values('20261214235900','private_edition');`);
  const installation=readFileSync('supabase/private/20261215000200_icon_homologation_owner.sql','utf8');
  sql(installation,'P0001'); // Public booking enabled must block the install.
  assert.equal(sql("select to_regclass('booking.homologation_owner_grant') is null"),'t');
  sql('update booking.clinic_settings set booking_enabled=false;');
  const before=read('admin_context','',dentist);
  const rowsBefore=sql('select md5(string_agg(row_to_json(u)::text,\',\' order by u.user_id)) from booking.admin_users u;');
  assert.match(sql(installation),/V25\.10\.2 instalada\|32\|1\|t/);
  assert.equal(sql('select md5(string_agg(row_to_json(u)::text,\',\' order by u.user_id)) from booking.admin_users u;'),rowsBefore);
  assert.deepEqual(read('admin_context','',dentist),before);
  const scope=read('admin_context');
  assert.deepEqual(scope.homologacao,{clinica:sql('select id from booking.clinic_settings'),profissional:professional});
  assert.equal(scope.perfil,'administrador');
  assert.equal(scope.profissionalId,null);
  assert.ok(homologationGrants.every((permission)=>scope.permissoes.includes(permission)));
  assert.deepEqual(JSON.parse(sql(call('admin_context','',owner,{aal:'aal1'}))),{estado:'mfa'});
  assert.equal(JSON.parse(sql(call('admin_context','',owner,{iss:'https://outro.example.invalid/auth/v1'}))).homologacao,undefined);
  sql('update booking.clinic_settings set test_environment=false;');
  assert.equal(sql(call('admin_context')),'');
  sql('update booking.clinic_settings set test_environment=true;');
  for(const role of ['anon','authenticated','service_role']) {
    sql(`set role ${role}; select * from booking.homologation_owner_grant;`,'42501');
  }
  sql('set role service_role; select booking_api.catalog();','BK001');
  sql(call('admin_finance_query',json({op:'options'}),dentist),'42501');
  assert.equal(sql(call('portal_gate')), '');
  if(!baseline) {
    const installer=readFileSync('supabase/private/20261215000300_icon_homologation_clinical_journey.sql','utf8');
    sql('update booking.clinic_settings set booking_enabled=true;');
    sql(installer,'P0001');
    sql('update booking.clinic_settings set booking_enabled=false;');
    assert.match(sql(installer),/V25\.10\.3 instalada\|33\|t/);
    assert.deepEqual(read('admin_context','',dentist),before);
    assert.equal(sql('select md5(string_agg(row_to_json(u)::text,\',\' order by u.user_id)) from booking.admin_users u;'),rowsBefore);
  }

  const operations=[
    ['admin_agenda_read','current_date,current_date'], ['admin_operational_read',q('reception')],
    ['admin_operational_read',q('requests')], ['admin_operational_read',q('waiting')],
    ['admin_patient_list',''], ['admin_clinical_list',''], ['admin_documents_list',json({})],
    ['admin_treatment_query',json({op:'catalog'})], ['admin_treatment_query',json({op:'plans'})],
    ['admin_treatment_query',json({op:'budgets'})], ['admin_finance_query',json({op:'options'})],
    ['admin_finance_query',json({op:'cards'})], ['admin_finance_query',json({op:'cash'})],
    ['admin_controller_query',json({op:'options'})], ['admin_inventory_query',json({op:'options'})],
    ['admin_lab_query',json({op:'options'})], ['admin_crm_query',json({op:'owners'})],
    ['admin_bi_query',json({op:'options'})], ['intelligence_read',q('options')], ['admin_audit_history',''],
  ];
  for(const [name,args] of operations) assert.ok(read(name,args)!==null,name);
  assert.ok(read('admin_crm_query',json({op:'owners'})).some(({id})=>id===owner.id));
  console.log('OK 20 consultas de módulos, banco privado, AAL1, outro emissor, bloqueio público e perfil profissional preservado.');

  const patient=sql("insert into booking.patients(full_name,phone) values('Pessoa Fictícia da Homologação','+5510000000142') returning id;");
  const appointment=sql(`insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
    select '${patient}','${secondary}','${procedure}',t,t+interval '30 minutes',
      tstzrange(t,t+interval '30 minutes','[)'),booking.test_protocol(),'admin-teste','v12-teste-1'
    from (select now()+interval '10 minutes' t) x returning id;`);
  sql(`update booking.appointments set status='confirmado' where id='${appointment}';`);
  function reception(op) {
    const event=JSON.parse(sql(`select json_build_object('id',lineage_id,'version',updated_at)
      from booking.appointments where id='${appointment}'`));
    return JSON.parse(write('admin_agenda_command',{op,...event}));
  }
  const clinical=(body)=>sql(call('admin_clinical_write',q(patient)+','+q(randomUUID())+','+json(body)));
  assert.equal(sql(call('admin_clinical_access',q(patient),dentist)),'f');
  assert.equal(sql(call('admin_clinical_access',q(patient))),'t');
  const record=clinical({op:'create',appointment,content:{complaint:'Queixa fictícia',history:'',assessment:'',diagnoses:'',procedures:'',evolution:'',observations:''}});
  const tooth=clinical({op:'tooth',record,tooth:16,surfaces:['O'],stage:'planned',condition:'restoration',notes:''});
  const observation={op:'tooth',record,tooth:16,surfaces:['O'],stage:'observed',condition:'restoration',notes:''};
  const finalized={op:'finalize',record,version:1};
  const encounter=()=>read('admin_clinical_read',q(patient)).appointments.find(({id})=>id===appointment);
  if(!baseline) assert.equal(encounter().facts_allowed,false);
  for(const command of [observation,{...observation,stage:'performed'},finalized]) {
    sql(call('admin_clinical_write',q(patient)+','+q(randomUUID())+','+json(command)),'BK008');
  }
  reception('arrive');
  reception('start');
  assert.equal(sql(`select j.started_at<=clock_timestamp() and a.starts_at>clock_timestamp()
    from booking.reception_journeys j join booking.appointments a on a.id=j.appointment_id
    where a.id='${appointment}'`),'t');
  if(!baseline) {
    assert.equal(encounter().facts_allowed,true);
    assert.ok(encounter().started_at);
  }
  const later=sql(`insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,
    occupied,protocol,source,privacy_notice_version)
    select patient_id,professional_id,service_id,starts_at+interval '1 hour',ends_at+interval '1 hour',
      tstzrange(starts_at+interval '1 hour',ends_at+interval '1 hour','[)'),booking.test_protocol(),'admin-teste','v12-teste-1'
    from booking.appointments where id='${appointment}' returning id`);
  sql(`update booking.appointments set status='confirmado' where id='${later}'`);
  const other=clinical({op:'create',appointment:later,content:{complaint:'Retorno fictício',history:'',
    assessment:'',diagnoses:'',procedures:'',evolution:'',observations:''}});
  sql(call('admin_clinical_write',q(patient)+','+q(randomUUID())+','+json({...observation,record:other})),'BK008');
  clinical(observation);
  clinical({...observation,stage:'performed'});
  clinical({op:'finalize',record,version:1});
  const chart=read('admin_clinical_read',q(patient));
  fixtures.clinical=chart;
  assert.ok(chart.records.some(({id,author_id})=>id===record && author_id===owner.id));
  assert.ok(chart.teeth.some(({id})=>id===tooth));
  reception('finish');
  reception('depart');
  const cases=[
    ['certificate',{leave:'Período fictício',notes:''}],
    ['prescription',{notes:'Somente teste',medications:[{name:'Item fictício',strength:'Exemplo',presentation:'Exemplo',instructions:'Exemplo',route:'Exemplo',duration:'Exemplo',quantity:'Exemplo'}]}],
    ['attendance',{}],
  ];
  for(const [kind,content] of cases) {
    const id=write('admin_document_write',{op:'create',kind,appointment,content,...(kind==='attendance'?{}:{record})});
    write('admin_document_write',{op:'finalize',id,version:1});
    assert.equal(read('admin_document_read',q(id)).current,'final');
    fixtures.documents[kind]={id,data:read('admin_document_read',q(id)+',null,true')};
  }
  const plan=write('admin_treatment_write',{op:'plan-create',record,title:'Plano sintético'});
  const itemProcedure=write('admin_treatment_write',{op:'procedure',code:'V25102-TEST',name:'Procedimento sintético',category:'Teste',
    description:'Procedimento de homologação',price:10000,minutes:30,active:true});
  write('admin_treatment_write',{op:'plan-item',id:plan,version:1,procedure:itemProcedure,event:tooth,confirmImport:true,stage:1,
    quantity:1,priority:'routine',notes:''});
  const [acceptedItem]=read('admin_treatment_query',json({op:'plan',id:plan})).items;
  assert.equal(acceptedItem.tooth,16);
  const supplier=write('admin_finance_write',{op:'catalog',kind:'supplier',name:'Fornecedor fictício'});
  const category=write('admin_finance_write',{op:'catalog',kind:'category',name:'Categoria fictícia'});
  const day=sql("select (now() at time zone 'America/Sao_Paulo')::date");
  const tomorrow=sql("select (now() at time zone 'America/Sao_Paulo')::date + 1");
  for(const partial of [false,true]) {
    let items=[acceptedItem];
    if(partial){
      for(const stage of [2,3]) write('admin_treatment_write',{op:'plan-item',id:plan,version:stage,procedure:itemProcedure,
        stage,quantity:1,priority:'routine',surfaces:[],notes:'Item fictício'});
      items=read('admin_treatment_query',json({op:'plan',id:plan})).items.filter(({id})=>id!==acceptedItem.id);
    }
    const lines=items.map(({id})=>({item:id,quantity:1,unit:null,discount:0}));
    const budget=write('admin_treatment_write',{op:'budget-create',id:plan,terms:{items:lines,discount:0,
      entry:0,installments:1,validUntil:tomorrow,paymentNotes:'Condições fictícias'}});
    write('admin_treatment_write',{op:'present',id:budget,version:1});
    const lookup=(search)=>read('admin_finance_query',json({op:'budgets',search,page:0}));
    assert.ok(!lookup(budget).some(({id})=>id===budget),'proposta apresentada ainda inelegível');
    write('admin_treatment_write',{op:'accept',id:budget,version:2,items:[items[0].id],reason:'Aceite de teste'});
    const found=lookup(budget).find(({id})=>id===budget);
    assert.ok(found,'proposta elegível por referência');
    assert.ok(lookup('pessoa fictícia').some(({id})=>id===budget),'proposta elegível por paciente');
    assert.equal(found.total,10000);
    fixtures.budgets[partial?'partial':'full']={id:budget,data:read('admin_treatment_query',json({op:'pdf',id:budget})),eligible:found};
    const convert={op:'convert',id:budget,version:found.version,due:tomorrow,entryDue:day,competency:day,responsible:'Operador fictício'};
    const key=randomUUID();
    const title=sql(call('admin_finance_write',q(key)+','+json(convert)));
    assert.equal(sql(call('admin_finance_write',q(key)+','+json(convert))),title);
    sql(call('admin_finance_write',q(randomUUID())+','+json(convert)),'BK010');
    assert.ok(!lookup(budget).some(({id})=>id===budget));
    assert.equal(sql(`select count(*) from booking.finance_titles where budget_id='${budget}'`),'1');
  }
  console.log('OK jornada antecipada pela RPC, fatos clínicos, busca e conversão total e parcial sem duplicidade.');
  const payable=write('admin_finance_write',{op:'payable',amount:8000,discount:0,surcharge:0,parts:1,due:day,
    competency:day,description:'Despesa fictícia',supplier,category});
  assert.match(payable,/^[0-9a-f-]{36}$/);
  const center=JSON.parse(write('admin_controller_write',{op:'dimension',kind:'center',code:'V25102',name:'Centro fictício',reason:'Teste'})).id;
  assert.ok(center);
  const stock=(command)=>JSON.parse(write('admin_inventory_write',command)).id;
  const material=stock({op:'material',code:'V25102',name:'Luvas fictícias',category:'Teste',
    manufacturer:'Fabricante fictício',location:'Bancada',purchaseUnit:'Caixa',consumptionUnit:'Unidade',conversion:200000,
    minimum:0,maximum:400000,tracksLot:true,tracksExpiry:true,supplier,reason:'Teste'});
  const order=stock({op:'order',supplier,expected:tomorrow,freight:0,reason:'Compra fictícia',
    items:[{material,quantity:1000,price:2500,discount:0}]});
  const line=sql(`select id from booking.inventory_order_items where order_id='${order}' and quantity=200000`);
  assert.ok(line);
  const receive={op:'receive',id:line,quantity:200000,date:day,lotCode:'LOTE-FICTICIO',expiry:tomorrow,reason:'Entrada fictícia'};
  const receiptKey=randomUUID();
  const receipt=sql(call('admin_inventory_write',q(receiptKey)+','+json(receive)));
  assert.equal(sql(call('admin_inventory_write',q(receiptKey)+','+json(receive))),receipt);
  sql(call('admin_inventory_write',q(randomUUID())+','+json(receive)),'BK008');
  const lot=sql(`select id from booking.inventory_lots where material_id='${material}'`);
  stock({op:'move',id:lot,kind:'consume',quantity:1000,confirm:true,date:day,center,reason:'Consumo fictício'});
  const count=stock({op:'count',id:lot,quantity:198000,reason:'Contagem fictícia'});
  stock({op:'approve',id:count,date:day,center,reason:'Ajuste fictício'});
  assert.equal(sql(`select balance from booking.inventory_lot_balance where id='${lot}'`),'198000');
  assert.ok(read('admin_inventory_query',json({op:'movements',material})).length>=3);
  console.log('OK Estoque: unidades, compra, recebimento idempotente, lote, consumo, contagem e ajuste.');
  assert.ok(JSON.parse(write('admin_lab_write',{op:'partner',supplier,version:0,specialties:'Prótese fictícia',
    contact:'Contato fictício',days:7,active:true})).id);
  assert.ok(JSON.parse(write('admin_crm_write',{op:'create',name:'Lead fictício',email:'lead@example.invalid',origin:'referral',
    channel:'phone',priority:'normal',interest:'Teste',owner:owner.id})).id);
  const ai=read('intelligence_start',q(randomUUID())+','+json({section:'operations',metric:'availability',period:'month',regime:'accrual'}));
  assert.ok(Array.isArray(ai.facts.availability));
  sql("update booking.clinic_settings set booking_enabled=true;");
  assert.equal(read('admin_context').homologacao,undefined);
  if(process.env.ICON_FIXTURE_REPORT) writeFileSync(process.env.ICON_FIXTURE_REPORT,JSON.stringify(fixtures));
  console.log('OK escrita clínica em outro profissional fictício, autoria, FDI, três documentos, plano, Financeiro, Controladoria, Estoque, Laboratório, CRM e Copilot.');
} finally {
  docker('dropdb','-U','postgres','--if-exists',database);
}
