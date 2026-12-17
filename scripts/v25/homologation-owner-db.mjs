import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { homologationGrants } from '../../src/lib/admin/homologation-grants.mjs';
import { privateEditionGrants } from '../../src/lib/admin/private-grants.mjs';

const container = 'icon-v25102-postgres';
const baseline = process.argv.includes('--baseline');
const ownerAssurance = process.argv.includes('--owner-assurance');
const installerCompatibility = process.argv.includes('--installer-compatibility');
const patterns=process.argv.includes('--v25-12-1');
const pharma=patterns||process.argv.includes('--v25-12');
const quick=pharma||process.argv.includes('--v25-11-2');
const rx=quick||process.argv.includes("--v25-11-1");
const easy = rx || installerCompatibility || process.argv.includes('--v25-11');
const weekends = easy || process.argv.includes('--v25-10-5');
const integrated = weekends || process.argv.includes('--v25-10-4');
const fixtures = { documents:{}, budgets:{} };
const database = 'icon_preview_' + randomUUID().replaceAll('-', '').slice(0,12);
const docker = (...args) => execFileSync('docker', ['exec',container,...args], { stdio: ['ignore','ignore','pipe'] });
function sql(text, expected, expectedMessage) {
  const result = spawnSync('docker',['exec','-i','-e','PGOPTIONS=-c jit=off',container,'psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],
    { input: '\\set VERBOSITY verbose\n' + text, encoding: 'utf8', timeout: 30000 });
  if (expected) {
    assert.notEqual(result.status, 0);
    assert.match(result.stderr,new RegExp('ERROR:\\s+'+expected));
    if(expectedMessage) assert.match(result.stderr,expectedMessage);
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

function testOwnerAssurance() {
  const email = 'proprietario.fixture@example.invalid';
  sql(`update auth.users set email=${q(email)},email_confirmed_at=now() where id=${q(owner.id)};
       update auth.users set email='profissional.fixture@example.invalid',email_confirmed_at=now() where id=${q(dentist.id)};`);
  const operation = readFileSync('supabase/operations/v25-12-1-owner-assurance.sql','utf8');
  const activate = operation.replace('PREENCHA_EMAIL_DO_PROPRIETARIO',email);
  const reverse = activate.replace("modo constant text := 'ativar';","modo constant text := 'reverter';");
  const directory = 'supabase/private/';
  const installers = readdirSync(directory).filter(name=>name.endsWith('.sql')).sort().slice(1);
  for (const name of installers.slice(0,-1)) sql(readFileSync(directory+name,'utf8'));
  sql(activate,'P0001',/migration 40/);
  sql(readFileSync(directory+installers.at(-1),'utf8'));
  sql(operation,'P0001',/Informe o e-mail/);
  sql(reverse,'P0001',/ainda não foi registrada/);
  sql(activate.replace(email,'profissional.fixture@example.invalid'),'P0001',/Identidade/);
  sql('update booking.clinic_settings set booking_enabled=true');
  sql(activate,'P0001',/homologação/);
  sql('update booking.clinic_settings set booking_enabled=false,test_environment=false');
  sql(activate,'P0001',/homologação/);
  sql('update booking.clinic_settings set test_environment=true');
  sql(activate.replace('"presentation":"Forma simulada"','"presentation":""'),'P0001',/não passou pela validação/);
  assert.equal(sql("select to_regclass('booking.pharma_owner_assurance_log') is null"),'t');
  assert.equal(sql('select count(*) from booking.pharma_curators'),'0');

  const priorCurator = process.argv.includes('--prior-curator');
  sql(`insert into booking.pharma_curators values (${q(dentist.id)})${priorCurator?`,(${q(owner.id)})`:''}`);
  const pharma = actor => read('admin_pharma',json({op:'list'}),actor);
  const library = () => read('admin_rx',json({op:'list'}));
  const dump = table => sql(`select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]'::jsonb) from ${table} t`);
  const priorPermissions = dump('booking.admin_users');
  const priorMigrations = dump('supabase_migrations.schema_migrations');
  const priorForms = dump('booking.pharma_forms');
  const priorReviews = dump('booking.pharma_reviews');
  const priorOwnerGrant = dump('booking.homologation_owner_grant');
  const before = read('admin_context','',owner);
  const otherBefore = read('admin_context','',dentist);
  assert.equal(pharma(owner).curator,priorCurator);
  assert.deepEqual(library(),[]);
  assert.match(sql(activate),new RegExp(`^ativar\\|40\\|t\\|${priorCurator?'t':'f'}\\|t\\|f\\|`));
  sql(activate,'P0001',/já foi registrada/);
  assert.equal(pharma(owner).curator,true);
  assert.deepEqual(read('admin_context','',owner),before);
  assert.deepEqual(read('admin_context','',dentist),otherBefore);
  const [fixture] = library();
  assert.equal(fixture.actor,owner.id);
  assert.deepEqual(fixture.model,JSON.parse(operation.split("modelo constant jsonb := '")[1].split("';")[0]));
  assert.equal(fixture.model.name,'ICON Simulax 25121 · SOMENTE HOMOLOGAÇÃO');
  assert.equal(fixture.model.medications[0].quantity,'2');
  assert.equal(fixture.model.medications[0].instructions,'Exercício de homologação. Não administrar.');
  assert.equal(fixture.model.medications[0].origin,undefined);
  sql(call('admin_pharma',json({op:'list'}),owner,{aal:'aal1'}),'42501');
  sql(call('admin_pharma',json({op:'list'}),owner,{iss:'https://outra-clinica.example.invalid/auth/v1'}),'42501');
  sql(call('admin_rx',json({op:'list'}),dentist),'42501');
  sql(call('admin_pharma',json({op:'review',item:'ufjf-01',state:'validated'})),'BK023');
  for (const role of ['anon','authenticated','service_role']) {
    sql(`set role ${role}; select * from booking.pharma_owner_assurance_log`,'42501');
  }
  assert.equal(sql('set role service_role; select booking_api.catalog();','BK001'),'');
  assert.equal(sql(call('portal_gate')),'');
  assert.match(sql(reverse),new RegExp(`^reverter\\|40\\|t\\|${priorCurator?'t\\|t':'f\\|f'}\\|t\\|`));
  sql(reverse,'P0001',/já foi registrada/);
  assert.equal(pharma(owner).curator,priorCurator);
  assert.deepEqual(library().map(row=>[row.id,row.version,row.model.archived]),[[fixture.id,2,true],[fixture.id,1,false]]);
  assert.equal(sql(`select count(*) from booking.pharma_curators where actor=${q(dentist.id)}`),'1');
  assert.equal(sql('select count(*) from booking.pharma_owner_assurance_log'),'2');
  assert.equal(dump('booking.admin_users'),priorPermissions);
  assert.equal(dump('booking.homologation_owner_grant'),priorOwnerGrant);
  assert.equal(dump('supabase_migrations.schema_migrations'),priorMigrations);
  assert.equal(dump('booking.pharma_forms'),priorForms);
  assert.equal(dump('booking.pharma_reviews'),priorReviews);
  console.log(`OK concessão, reversão e escopos preservados. Curadoria prévia do proprietário: ${priorCurator}.`);
}

docker('createdb','-U','postgres',database);
function run() {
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
  if(ownerAssurance) return testOwnerAssurance();
  if(!baseline) {
    const installer=readFileSync('supabase/private/20261215000300_icon_homologation_clinical_journey.sql','utf8');
    sql('update booking.clinic_settings set booking_enabled=true;');
    sql(installer,'P0001');
    sql('update booking.clinic_settings set booking_enabled=false;');
    assert.match(sql(installer),/V25\.10\.3 instalada\|33\|t/);
    assert.deepEqual(read('admin_context','',dentist),before);
    assert.equal(sql('select md5(string_agg(row_to_json(u)::text,\',\' order by u.user_id)) from booking.admin_users u;'),rowsBefore);
  }
  if(integrated) {
    const publicSlots=sql("select md5(pg_get_functiondef('booking.available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)'::regprocedure))");
    sql(`do $$ begin execute regexp_replace(pg_get_functiondef('booking_api.admin_clinical_read(uuid)'::regprocedure),
      'not[[:space:]]+booking[.]clinical_encounter_is_future\\(a[.]id\\)[[:space:]]+as[[:space:]]+facts_allowed',
      'not booking.clinical_encounter_is_future(a.id)'||chr(10)||' as facts_allowed'); end $$;`);
    const installer=readFileSync('supabase/private/20261215000400_icon_admin_workspaces.sql','utf8');
    assert.match(sql(installer),/V25\.10\.4 instalada\|34\|t/);
    assert.equal(sql("select md5(pg_get_functiondef('booking.available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)'::regprocedure))"),publicSlots);
    assert.deepEqual(read('admin_context','',dentist),before);
    assert.equal(read('admin_inventory_query',json({op:'options'})).integrated,true);
    sql(call('admin_inventory_write',q(randomUUID())+','+json({op:'quick-purchase',reason:'Teste'}),dentist),'42501');
  }

  if(weekends) runAgendaHours(before,rowsBefore);
  if(weekends&&!easy) return;
  if(easy) {
    runCpfSearch();
    runAdjustedDuration();
    if(installerCompatibility) return;
  }

  if(rx){
    const installer=readFileSync('supabase/private/20261216000100_icon_prescription.sql','utf8');
    sql(installer.replace('if not (select relrowsecurity','if true or not (select relrowsecurity'),'P0001');
    assert.equal(sql("select to_regclass('booking.rx_library') is null"),'t');
    assert.match(sql(installer),/instalada\|37\|t/);
    sql(installer,'P0001');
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
  const addendum=integrated?clinical({op:'addendum',record,content:{
    reason:'Complemento fictício',text:'Adendo de homologação',
  }}):null;
  const chart=read('admin_clinical_read',q(patient));
  fixtures.clinical=chart;
  assert.ok(chart.records.some(({id,author_id})=>id===record && author_id===owner.id));
  assert.ok(chart.teeth.some(({id})=>id===tooth));
  if(addendum) assert.ok(chart.records.some((item)=>item.id===addendum&&item.state==='addendum'&&item.parent_id===record));
  reception('finish');
  reception('depart');
  const drug={category:'antimicrobial',name:'Produto sintético',dcb:'Substância fictícia',strength:'Simulada',presentation:'Forma fictícia',quantity:'1',unit:'unidade',route:'Simulada',instructions:'Não administrar',duration:'Teste',guidance:''};
  const prescription={category:drug.category,medications:[drug],notes:'Somente teste',address:'Endereço residencial fictício',office:'Consultório fictício',cro:'SP-99999999',phone:'00000000000',age:'31',sex:'F',reviewed:true};
  if(rx){
    fixtures.appointment=appointment;
    const model={name:'Item de demonstração',medications:[drug],category:drug.category,favorite:true,archived:false};
    const save={op:'save',id:randomUUID(),key:randomUUID(),version:0,model};
    const invoke=(cmd)=>read('admin_rx',json(cmd));
    const result=invoke(save);
    if(quick){
      const upgrade=readFileSync('supabase/private/20261216000200_icon_rx_easy.sql','utf8');
      sql(upgrade.replace(')<>38',')<>39'),'P0001');
      assert.equal(sql("select to_regclass('booking.rx_profiles') is null"),'t');
      assert.match(sql(upgrade),/instalada\|38\|t/);
      assert.deepEqual(invoke({op:'list'}),result);
      sql(token()+'select * from booking.rx_profiles','42501');
    }
    assert.equal(result.length,1);
    assert.deepEqual(invoke(save),result);
    sql(call('admin_rx',json({...save,key:randomUUID()})),'BK010');
    sql(call('admin_rx',json({...save,model:{...model,name:'Outro'}})),'BK004');
    sql(call('admin_rx',json({op:'list'}),owner,{aal:'aal1'}),'42501');
    sql(call('admin_rx',json({op:'list'}),dentist),'42501');
    sql(token()+'select * from booking.rx_library','42501');
    // Reatribuição temporária e exclusiva da concessão no banco descartável.
    const other={id:randomUUID(),sid:randomUUID()};
    const isolated=sql(`begin;
      insert into auth.users(id) values('${other.id}');
      insert into auth.sessions(id,user_id) values('${other.sid}','${other.id}');
      insert into booking.admin_users(user_id,role,active,permissions)
        values('${other.id}','proprietario',true,${grantsSql(privateEditionGrants.owner)});
      update booking.homologation_owner_grant set owner_id='${other.id}';
      ${call('admin_rx',json({op:'list'}),other)}
      ${call('admin_rx',json({...save,model:{...model,name:'Modelo independente'}}),other)}
      rollback;`);
    const [empty,own]=isolated.split('\n').map(line=>JSON.parse(line));
    assert.deepEqual(empty,[]);
    assert.equal(own.length,1);
    assert.equal(own[0].actor,other.id);
    assert.deepEqual(invoke({op:'list'}),result);
    const versions=invoke({...save,key:randomUUID(),version:1,model:{...model,name:'Versão editada'}});
    assert.deepEqual(versions[1],result[0]);
    assert.equal(invoke({op:'appointment',id:appointment}).patient,'Pessoa Fictícia da Homologação');
    for(const change of [{category:'simple'},{category:'controlled'},{reviewed:false},{office:''},{sex:'NI'},{medications:[{...drug,quantity:'zero'}]}]){
      sql(call('admin_document_write',q(randomUUID())+','+json({op:'create',kind:'prescription',appointment,record,content:{...prescription,...change}})),'BK005');
    }
    const multiple={...model,name:'Modelo de teste com dois itens',medications:[drug,{...drug,name:'Segundo produto sintético',dcb:'Outro item fictício'}]};
    const second={...save,id:randomUUID(),key:randomUUID(),model:multiple};
    assert.equal(invoke(second)[0].model.medications.length,2);
    const archived=invoke({...second,version:1,key:randomUUID(),model:{...multiple,archived:true}});
    assert.ok(archived[0].model.archived);
    assert.equal(archived[1].model.archived,false);
    sql(call('admin_rx',json({...second,model:{...model,patient:'proibido'}})),'BK005');
    if(quick){
      const minimal={...drug,quantity:'',unit:'',duration:'',instructions:'',route:''};
      const put=(item)=>({...save,key:randomUUID(),id:randomUUID(),model:{...model,category:item.category,medications:[item]}});
      assert.equal(invoke(put(minimal))[0].model.medications[0].duration,'');
      sql(call('admin_rx',json(put({...minimal,dcb:''}))),'BK005');
      const controlled={...minimal,category:'controlled',name:'Exemplo restrito'};
      assert.equal(invoke(put(controlled))[0].model.category,'controlled');
      const complete={...prescription,category:'simple',medications:[{...drug,category:'simple'}]};
      const draft={op:'draft',key:randomUUID(),command:{op:'create',kind:'prescription',record,appointment,content:complete,
        preferences:{profileVersion:0,items:['favorite']}}};
      for(const item of [minimal,{...drug,category:'controlled'}]){
        sql(call('admin_rx',json({...draft,command:{...draft.command,content:{...complete,category:item.category,medications:[item]}}})),'BK005');
      }
      sql(call('admin_rx',json(draft),dentist),'42501');
      sql(call('admin_rx',json(draft),owner,{aal:'aal1'}),'42501');
      const count=invoke({op:'list'}).length;
      const saved=invoke(draft);
      assert.equal(invoke(draft),saved);
      assert.equal(invoke({op:'list'}).length,count+1);
      const settings=invoke({op:'appointment',id:appointment}).profile;
      assert.equal(settings.version,1);
      assert.equal(settings.cro,complete.cro);
      const docs=()=>sql('select count(*) from booking.clinical_documents');
      const before=docs();
      sql(call('admin_rx',json({...draft,key:randomUUID()})),'BK010');
      assert.equal(docs(),before);
      write('admin_document_write',{op:'finalize',id:saved,version:1});
      assert.equal(read('admin_document_read',q(saved)).current,'final');
      if(pharma){
        const install=readFileSync('supabase/private/20261217000100_icon_pharma.sql','utf8');
        sql(install.replace(')<>39',')<>40'),'P0001');
        assert.equal(sql("select to_regclass('booking.pharma_reviews') is null"),'t');
        const old=invoke({op:'list'});
        const prior=read('admin_document_read',q(saved));
        assert.match(sql(install),/instalada\|39\|t/);
        sql(install,'P0001');
        assert.deepEqual(invoke({op:'list'}),old);
        for(const table of ['rx_receipts','pharma_curators','pharma_reviews','pharma_stars'])sql(token()+'select * from booking.'+table,'42501');
        const rpc=data=>read('admin_pharma',json(data));
        const reject=(data,code)=>sql(call('admin_pharma',json(data)),code);
        const list={op:'list'};
        assert.equal(rpc(list).curator,false);
        sql(call('admin_pharma',json(list),owner,{aal:'aal1'}),'42501');
        const ctx={op:'appointment',id:appointment};
        sql(call('admin_pharma',json(ctx),dentist),'42501');
        assert.equal(rpc(ctx).anamnesis,null);
        const content=Object.fromEntries(['health','allergies','medications','cardiovascular','diabetes','hypertension','coagulation',
          'surgeries','dental','habits','pregnancy','notes'].map(k=>[k,{answer:'nao-informado',detail:''}]));
        content.allergies={answer:'nao',detail:''};
        content.medications={answer:'sim',detail:'Exemplo fictício em uso'};
        clinical({op:'anamnesis',version:0,content});
        assert.equal(rpc(ctx).anamnesis.content.medications.detail,content.medications.detail);
        assert.equal(rpc(ctx).anamnesis.content.pregnancy.answer,'nao-informado');
        assert.equal(rpc(ctx).allergies.answer,'nao');
        const item='ufjf-01';
        const star={op:'star',item,favorite:true};
        assert.deepEqual(rpc(star).favorites,[item]);
        assert.deepEqual(rpc({...star,favorite:false}).favorites,[]);
        const review={op:'review',item,state:'review',key:randomUUID(),version:0,note:'Conferência fictícia'};
        const reviewing=rpc(review);
        assert.deepEqual(rpc(review),reviewing);
        reject({...review,key:randomUUID()},'BK010');
        const accept={...review,state:'validated',version:1,key:randomUUID(),approved:{
          source:'https://www.gov.br/exemplo-ficticio',until:'2099-01-01',classes:[1,6],
          forms:[{name:'Teste',dcb:'Teste',route:'Exemplo',presentation:'Teste',strength:'Simulada',category:'simple'}]}};
        reject(accept,'42501');
        sql('insert into booking.pharma_curators values('+q(owner.id)+')');
        reject({...accept,approved:{...accept.approved,forms:[{...accept.approved.forms[0],instructions:'Proibido'}]}},'BK005');
        assert.equal(rpc(accept).history[0].state,'validated');
        assert.equal(rpc({...review,state:'required',version:2,key:randomUUID()}).history[0].approved,null);
        assert.equal(rpc({...review,state:'archived',version:3,key:randomUUID()}).history.length,4);
        assert.equal(rpc({...review,state:'required',version:4,key:randomUUID()}).history[0].state,'required');
        sql('delete from booking.pharma_curators where actor='+q(owner.id));
        assert.equal(rpc(list).curator,false);
        const archive={op:'archive',id:saved,version:prior.document.version};
        reject({...archive,version:1},'BK022');
        sql(call('admin_pharma',json(archive),dentist),'42501');
        const proof=rpc(archive);
        assert.ok(proof.archived);
        assert.deepEqual(rpc(archive),proof);
        assert.deepEqual(read('admin_document_read',q(saved)),prior);
        const unsafe={...complete,medications:[{...complete.medications[0],dcb:'Diazepam'}]};
        sql(call('admin_document_write',q(randomUUID())+','+json({op:'create',kind:'prescription',appointment,record,content:unsafe})),'BK023');
        if(patterns){
          const patch=readFileSync('supabase/private/20261217000200_icon_personal_patterns.sql','utf8');
          const before=invoke({op:'list'});
          sql(patch.replace(')<>40',')<>41'),'P0001');
          assert.equal(sql("select to_regclass('booking.pharma_forms') is null"),'t');
          assert.match(sql(patch),/instalada\|40\|t/);
          sql(patch,'P0001');
          assert.deepEqual(invoke({op:'list'}),before);
          assert.deepEqual(read('admin_document_read',q(saved)),prior);
          sql(token()+'select * from booking.pharma_forms','42501');
          sql(call('admin_pharma',json(list),owner,{aal:'aal1'}),'42501');
          reject(review,'42501');
          const form={name:'Produto de teste',dcb:'Componente de teste',brand:'',ingredients:'Componente de teste',
            presentation:'Comprimido',strength:'Teste',unit:'Comprimidos',route:'Oral',category:'simple',
            registration:'',source:'https://www.gov.br/fixture',until:'2099-01-01',issue:'',hash:'a'.repeat(64),row:'2'};
          const cmd={op:'form',id:randomUUID(),key:randomUUID(),version:0,item,state:'draft',note:'Exclusivamente fictício',form,confirmed:false};
          reject(cmd,'42501');
          const grant=()=>sql('insert into booking.pharma_curators values('+q(owner.id)+')');
          const revoke=()=>sql('delete from booking.pharma_curators where actor='+q(owner.id));
          grant();
          reject(accept,'BK023');
          reject({...cmd,state:'approved',confirmed:true},'BK023');
          const r=rpc(cmd);
          assert.equal(r.forms.length,1);
          assert.deepEqual(rpc(cmd),r);
          reject({...cmd,note:'outra nota'},'BK004');
          const change=(version,state,extra={})=>({...cmd,version,state,key:randomUUID(),...extra});
          reject(change(0,'draft'),'BK010');
          reject(change(0,'draft',{id:randomUUID()}),'BK010');
          reject(change(1,'checked',{form:{...form,issue:'Divergência'}}),'BK005');
          reject(change(1,'checked',{form:{...form,until:'2001-01-01'}}),'BK005');
          reject(change(1,'checked',{form:{...form,instructions:'Recusar'}}),'BK005');
          const checked=change(1,'checked');
          rpc(checked);
          reject(change(2,'approved'),'BK023');
          reject(change(2,'approved',{confirmed:true,form:{...form,unit:'Outra'}}),'BK023');
          const risk=change(0,'checked',{id:randomUUID(),form:{...form,hash:'',row:'',dcb:'Diazepam'}});
          rpc(risk);
          reject({...risk,version:1,key:randomUUID(),state:'approved',confirmed:true},'BK023');
          const linked={...drug,name:form.name,dcb:form.dcb,presentation:form.presentation,unit:form.unit,route:form.route,
            strength:form.strength,category:form.category,origin:{item,id:cmd.id,version:3}};
          const create=m=>({op:'create',kind:'prescription',record,appointment,content:{...complete,medications:[m]}});
          const blocked=m=>sql(call('admin_document_write',q(randomUUID())+','+json(create(m))),'BK023');
          const pending={...linked,origin:{item}};
          invoke(put(pending));
          blocked(pending);
          blocked(linked);
          const approved=change(2,'approved',{confirmed:true});
          rpc(approved);
          reject({...review,key:randomUUID(),version:5,state:'archived'},'BK023');
          revoke();
          assert.equal(rpc(list).forms.length,1);
          reject(change(3,'revoked'),'42501');
          blocked({...linked,route:'Outra'});
          const unlinked={...linked};delete unlinked.origin;
          blocked(unlinked);
          blocked({...unlinked,dcb:'Substância teste + Paracetamol'});
          blocked({...unlinked,name:'Paracetamol',dcb:'Paracetamol'});
          const prescriptionId=write('admin_document_write',create(linked));
          const pattern=put(linked);
          assert.deepEqual(invoke(pattern)[0].model.medications[0],linked);
          const another=put({...linked,quantity:'2',instructions:'Variação fictícia'});
          assert.deepEqual(invoke(another)[0].model.medications[0].quantity,'2');
          const finish=write('admin_document_write',create(linked));
          write('admin_document_write',{op:'finalize',id:finish,version:1});
          grant();
          rpc(change(3,'revoked'));
          blocked(linked);
          sql(call('admin_document_write',q(randomUUID())+','+json({op:'finalize',id:prescriptionId,version:1})),'BK023');
          assert.equal(read('admin_document_read',q(finish)).current,'final');
          assert.equal(read('admin_document_read',q(prescriptionId)).current,'draft');
          revoke();
          if(process.env.ICON_BROWSER_DB)grant(); // Apenas nesta base descartável de interface.
          console.log('OK 40, rollback, curadoria explícita, duplicidade, conflito, aprovação, padrões, controles e revogação antes de finalizar.');
        }
        console.log('OK 39, rollback, escopo, histórico, favoritos, revisão, bloqueio e comprovante por versão.');
      }
      console.log('OK 38, legado, cadastro mínimo, controle bloqueado, RLS, configurações, revisão, repetição e rollback.');
    }
    console.log('OK 37, rollback, biblioteca, versões, escopo, AAL2, conflito e categoria.');
  }
  const cases=[
    ['certificate',{leave:'Período fictício',notes:''}],
    ['prescription',rx?prescription:{notes:'Somente teste',medications:[{name:'Item fictício',strength:'Exemplo',presentation:'Exemplo',instructions:'Exemplo',route:'Exemplo',duration:'Exemplo',quantity:'Exemplo'}]}],
    ['attendance',{}],
  ];
  for(const [kind,content] of cases) {
    const id=write('admin_document_write',{op:'create',kind,appointment,content,...(kind==='attendance'?{}:{record})});
    write('admin_document_write',{op:'finalize',id,version:1});
    assert.equal(read('admin_document_read',q(id)).current,'final');
    fixtures.documents[kind]={id,data:read('admin_document_read',q(id)+',null,true')};
    if(pharma&&kind==='prescription')assert.equal(fixtures.documents[kind].data.document.facts.rxLayout,2);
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
  const tomorrow=sql(`select ${q(day)}::date + 1`);
  if(integrated) {
    const scheduleDay=sql("select ((now() at time zone 'America/Sao_Paulo')+interval '2 hours')::date");
    const scheduleEnd=sql(`select ${q(scheduleDay)}::date + 1`);
    sql(`update booking.clinic_settings set minimum_notice_minutes=1440;
      insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
      values('${professional}',extract(dow from '${scheduleDay}'::date),'00:00','23:59',
        daterange('${scheduleDay}'::date,'${scheduleEnd}'::date,'[)'),true);`);
    const schedule=read('admin_agenda_read',q(scheduleDay)+','+q(scheduleDay));
    const svc=schedule.services.find(({id})=>id===procedure);
    assert.ok(svc);
    const result=read('admin_agenda_availability',q(procedure)+','+q(professional)+','+q(scheduleDay));
    assert.ok(result.length>=3,'slots administrativos próximos mesmo com antecedência pública de um dia');
    const initial=result[0], moved=result[2];
    assert.equal(sql(`select ((${q(scheduleDay)}::date+${q(initial)}::time) at time zone 'America/Sao_Paulo')<now()+interval '1 day'`),'t');
    const command=(data,key=randomUUID())=>JSON.parse(sql(call('admin_agenda_command',q(key)+','+json(data))));
    const slot=(time)=>({date:scheduleDay,time,professionalId:professional});
    const create={op:'create',...slot(initial),serviceId:procedure,patientId:patient};
    const key=randomUUID();
    const event=command(create,key);
    assert.deepEqual(command(create,key),event);
    sql(call('admin_agenda_command',q(randomUUID())+','+json(create)),'BK003');
    const version=sql(`select to_jsonb(updated_at)#>>'{}' from booking.appointments where lineage_id='${event.id}' and status<>'remarcado'`);
    command({op:'move',id:event.id,version,via:'arraste',...slot(moved)});
    const waiting=command({op:'wait-create',patientId:patient,serviceId:procedure,professionalId:professional,flexible:false,
      from:scheduleDay,through:scheduleDay,weekdays:[0,1,2,3,4,5,6],timeFrom:'00:00',timeThrough:'23:59',priority:1});
    const suggestions=read('admin_operational_read',q('suggestions')+','+json({from:scheduleDay,through:scheduleDay}));
    const fit=suggestions.rows.find(({id,time})=>id===waiting.id&&time===initial);
    assert.ok(fit,'encaixe imediato reaproveita o horário liberado');
    command({op:'wait-match',id:waiting.id,version:fit.version,...slot(initial)});
    const past=JSON.parse(sql(`select json_build_object('date',t::date,'time',to_char(t,'HH24:MI'),
      'sameDay',t::date=(now() at time zone 'America/Sao_Paulo')::date)
      from (select (now() at time zone 'America/Sao_Paulo')-interval '1 hour' t) x`));
    if(past.sameDay && past.date!==scheduleDay) {
      sql(`insert into booking.working_hours(professional_id,weekday,opens_at,closes_at,effective_dates,active)
        values('${professional}',extract(dow from ${q(past.date)}::date),'00:00','23:59',
          daterange(${q(past.date)}::date,${q(scheduleDay)}::date,'[)'),true)`);
    }
    sql(call('admin_agenda_command',q(randomUUID())+','+json({...create,date:past.date,time:past.time})),past.sameDay?'BK017':'BK005');
    fixtures.agenda=read('admin_agenda_read',q(scheduleDay)+','+q(scheduleDay));
    fixtures.slots=result;
    fixtures.reception=read('admin_operational_read',q('reception')+','+json({from:scheduleDay}));
    fixtures.patient=read('admin_patient_profile',q(patient));
    console.log('OK Agenda: disponibilidade em menos de 24 horas, criação, arraste, encaixe, conflito e recusa de retroação.');
  }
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
  if(integrated) {
    fixtures.payables=read('admin_finance_query',json({op:'titles',kind:'payable'}));
    fixtures.financeOptions=read('admin_finance_query',json({op:'options'}));
    fixtures.financeOverview=read('admin_finance_query',json({op:'overview',kind:'payable'}));
    assert.equal(fixtures.financeOverview.dueToday,8000);
    assert.equal(read('admin_finance_query',json({op:'titles',kind:'payable',supplier:randomUUID()})).length,0);
    assert.ok(read('admin_finance_query',json({op:'titles',kind:'receivable',subject:patient})).length>=2);
    assert.equal(read('admin_finance_query',json({op:'titles',kind:'receivable',subject:randomUUID()})).length,0);
    assert.equal(read('admin_treatment_query',json({op:'budgets',subject:patient})).rows.length,2);
    assert.equal(read('admin_treatment_query',json({op:'budgets',subject:randomUUID()})).rows.length,0);
  }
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
  if(integrated) {
    const opening=stock({op:'material',code:'V25104-ABERTURA',name:'Material de abertura fictício',category:'Teste',
      manufacturer:'Fabricante fictício',location:'Bancada',purchaseUnit:'Unidade',consumptionUnit:'Unidade',conversion:1000,
      minimum:0,maximum:200000,tracksLot:false,tracksExpiry:false,supplier,reason:'Teste'});
    stock({op:'move',id:opening,kind:'purchase',quantity:100000,date:day,amount:7800,reason:'Saldo inicial com custo'});
    const opened=read('admin_inventory_query',json({op:'materials',id:opening}))[0];
    assert.equal(opened.balance,100000);
    assert.equal(opened.inventory_value,7800);
    const move= {op:'quick-purchase',id:material,quantity:1000,date:day,price:3000,supplier,categoryId:category,
      due:tomorrow,lotCode:'COMPRA-RAPIDA',expiry:tomorrow,reason:'Compra integrada fictícia'};
    sql(call('admin_inventory_write',q(randomUUID())+','+json({...move,categoryId:randomUUID(),lotCode:'LOTE-INVALIDO'})),'BK005');
    assert.equal(sql("select count(*) from booking.inventory_lots where code='LOTE-INVALIDO'"),'0');
    const key=randomUUID();
    const queued=sql(call('admin_inventory_write',q(key)+','+json(move)));
    assert.equal(sql(call('admin_inventory_write',q(key)+','+json(move))),queued);
    sql(call('admin_inventory_write',q(key)+','+json({...move,quantity:2000})),'BK004');
    assert.equal(sql("select count(*) from booking.inventory_payables where title_id='"+JSON.parse(queued).id+"'"),'1');
    const materialRow=read('admin_inventory_query',json({op:'materials',id:material}))[0];
    assert.equal(materialRow.balance,398000);
    assert.equal(materialRow.last_purchase_value,3000);
    stock({op:'material',id:material,name:'Luvas fictícias',category:'Teste',manufacturer:'Fabricante fictício',
      location:'Bancada',minimum:0,maximum:400000,supplier,referencePrice:32,reason:'Preço de referência fictício'});
    const updated=read('admin_inventory_query',json({op:'materials',id:material}))[0];
    assert.equal(updated.reference_price,32);
    assert.equal(updated.inventory_value,materialRow.inventory_value);
    sql(call('admin_inventory_query',json({op:'materials',id:material}),dentist),'42501');
    fixtures.inventory={
      options:read('admin_inventory_query',json({op:'options'})),summary:read('admin_inventory_query',json({op:'summary'})),
      materials:read('admin_inventory_query',json({op:'materials'})),orders:read('admin_inventory_query',json({op:'orders'})),
      movements:read('admin_inventory_query',json({op:'movements',material})),lots:read('admin_inventory_query',json({op:'lots',id:material})),
      counts:read('admin_inventory_query',json({op:'counts',id:material})),material,
    };
  }
  console.log('OK Estoque: unidades, compra, recebimento idempotente, lote, consumo, contagem e ajuste.');
  assert.ok(JSON.parse(write('admin_lab_write',{op:'partner',supplier,version:0,specialties:'Prótese fictícia',
    contact:'Contato fictício',days:7,active:true})).id);
  assert.ok(JSON.parse(write('admin_crm_write',{op:'create',name:'Lead fictício',email:'lead@example.invalid',origin:'referral',
    channel:'phone',priority:'normal',interest:'Teste',owner:owner.id})).id);
  const ai=read('intelligence_start',q(randomUUID())+','+json({section:'operations',metric:'availability',period:'month',regime:'accrual'}));
  assert.ok(Array.isArray(ai.facts.availability));
  sql("update booking.clinic_settings set booking_enabled=true;");
  assert.equal(read('admin_context').homologacao,undefined);
  if(easy) sql("update booking.clinic_settings set booking_enabled=false;");
  if(process.env.ICON_FIXTURE_REPORT) writeFileSync(process.env.ICON_FIXTURE_REPORT,JSON.stringify(fixtures));
  console.log('OK escrita clínica em outro profissional fictício, autoria, FDI, três documentos, plano, Financeiro, Controladoria, Estoque, Laboratório, CRM e Copilot.');
}

function functionDefinition(signature) {
  return sql("select pg_get_functiondef("+q(signature)+"::regprocedure)");
}

function reformatDefinition(signature, fragments) {
  let definition=functionDefinition(signature);
  for(const [before,after] of fragments) {
    assert.equal(definition.split(before).length,2,signature+' · '+before);
    definition=definition.replace(before,()=>after);
  }
  sql(definition);
}

function reproduceRemoteAgendaSlot(installer) {
  const signature='booking.agenda_slot(booking.services,booking.clinic_settings,date,timestamptz,uuid,uuid)';
  const remote=[
    '  if not exists(select 1 from booking.working_hours w where w.professional_id=professional',
    '      and w.active and w.weekday=extract(dow from day) and w.effective_dates @> day',
    "      and tstzrange((day+w.opens_at) at time zone clinic.timezone,(day+w.closes_at) at time zone clinic.timezone,'[)') @> reserved) then",
    "    raise exception using errcode='BK013',message='outside_working_hours';",
    '  end if;',
  ].join('\n');
  const definition=functionDefinition(signature);
  assert.equal(definition.split(remote).length,2);
  const transactionEnd=installer.indexOf('\ncommit;\n');
  assert.ok(transactionEnd>0);
  sql(installer.slice(0,transactionEnd)+'\nrollback;');
  for(const mismatch of [remote.replace("'BK013'","'BK014'"),remote+'\n'+remote]) {
    const incompatible=definition.replace(remote,()=>mismatch);
    sql(incompatible);
    sql(installer,'P0001',/definição incompatível em booking\.agenda_slot/);
    assert.equal(sql("select count(*) from supabase_migrations.schema_migrations"),'34');
    assert.equal(sql("select to_regclass('booking.admin_agenda_hours') is null"),'t');
    assert.equal(functionDefinition(signature),incompatible);
  }
  sql(definition.replace(remote,()=>remote.replaceAll('\n','\r\n')
    .replaceAll('      ','\t')
    .replace('w.professional_id=professional','w.professional_id = professional')
    .replace('extract(dow from day)','extract (\r\n  dow from day )')
    .replace("errcode='BK013',message=", "errcode = 'BK013',\r\n\tmessage = ")));
  console.log('OK trecho informado e variações de formatação, com rollback para zero ou duas correspondências na migration 35.');
}

function reformatForEasyInstaller(installer) {
  const patient='booking_api.admin_patient_list(text,text,integer)';
  reformatDefinition(patient,[
    ["or staff is null and (strpos(coalesce(lower(p.email),''),term)>0",
      "or staff is null and (\n\tstrpos (coalesce(lower(p.email), ''), term) > 0"],
  ]);
  reformatDefinition('booking.agenda_command_v134(uuid,jsonb)',[
    ['select * into slot from booking.agenda_slot(service,clinic,requested_date,starts,professional)',
      'select  * into slot\n\tfrom booking.agenda_slot (service, clinic, requested_date, starts, professional)'],
    ['insert into booking.appointments(patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)',
      'insert into booking.appointments (\n\tpatient_id, professional_id, service_id, starts_at, ends_at, occupied, protocol, source, privacy_notice_version)'],
    ['service.duration_minutes*60<>extract(epoch from current_item.ends_at-current_item.starts_at)',
      'service.duration_minutes * 60 <> extract (epoch from current_item.ends_at - current_item.starts_at)'],
  ]);
  reformatDefinition('booking.reschedule(uuid,uuid,date,timestamptz)',[
    ['select * into slot\n  from booking.admin_available_slots(service, clinic,',
      'select * into slot\r\n\tfrom booking.admin_available_slots (service , clinic ,'],
    ['rescheduled_from\n  ) values (','rescheduled_from\r\n\t) values\r\n\t('],
    ["'remarcacao-teste', original.privacy_notice_version, original.id",
      "'remarcacao-teste',\r\n\toriginal.privacy_notice_version, original.id"],
  ]);
  reformatDefinition('booking_api.admin_agenda_availability(uuid,uuid,date,uuid)',[
    ['return coalesce((select jsonb_agg(to_char(s.starts_at','return coalesce (\n\t(select jsonb_agg (to_char ( s.starts_at'],
  ]);
  const readAgenda='booking.agenda_read_v1341(date,date,uuid,text,text)';
  const definition=functionDefinition(readAgenda);
  reformatDefinition(readAgenda,[["'events',items,'hoursThrough',","'events',\n\titems, 'differentKey',"]]);
  const before=functionDefinition(patient);
  sql(installer,'P0001',/definição administrativa incompatível em booking\.agenda_read_v1341/);
  assert.equal(sql("select count(*) from supabase_migrations.schema_migrations"),'35');
  assert.equal(sql("select to_regprocedure('booking_api.admin_agenda_adjusted_availability(uuid,uuid,date,integer)') is null"),'t');
  assert.equal(functionDefinition(patient),before);
  sql(definition);
  reformatDefinition(readAgenda,[["'events',items,'hoursThrough',","'events',\n\titems, 'hoursThrough' ,"]]);
  console.log('OK variações de formatação nas nove âncoras da migration 36 e rollback ao divergir na última.');
}

function runCpfSearch(){
  const installer=readFileSync('supabase/private/20261215000600_icon_admin_easy_experience.sql','utf8');
  if(installerCompatibility) reformatForEasyInstaller(installer);
  assert.match(sql(installer),/V25\.11 instalada\|36\|t/);
  sql(installer,'P0001');
  const id=sql("select id from booking.patients where full_name='Pessoa Fictícia'");
  sql(`update booking.patients set cpf='52998224725' where id='${id}'`);
  const search=(term,actor=owner)=>read('admin_patient_list',q(term)+",'',0",actor).rows;
  assert.deepEqual(search('529.982.247-25').map(({id})=>id),[id]);
  assert.deepEqual(search('52998224725').map(({id})=>id),[id]);
  assert.equal(search('529.982').length,0);
  assert.ok(search('Pessoa Fictícia').some((row)=>row.id===id));
  assert.ok(search('(10) 0000-0000').some((row)=>row.id===id));
  assert.deepEqual(search('529.982.247-25',dentist),[]);
  assert.ok(!('cpf' in search('529.982.247-25')[0]));
  sql(call('admin_patient_list',"'529.982.247-25','',0",owner,{aal:'aal1'}),'42501');
  console.log('OK pesquisa por nome, telefone e CPF exato, autorização AAL2 e proteção dos campos cadastrais.');
}

function runAdjustedDuration(){
  const {nextSun}=fixtures.dates;
  const resource=[q(procedure),q(professional),q(nextSun)].join(',');
  const patient=sql("select id from booking.patients where full_name='Pessoa Fictícia'");
  const create={op:'create',professionalId:professional,serviceId:procedure,patientId:patient,date:nextSun,time:'09:00',duration:55};
  const api=(body,key=randomUUID())=>call('admin_agenda_command',q(key)+','+json(body));
  sql(api({...create,duration:9}),'BK005');
  assert.ok(read('admin_agenda_adjusted_availability',resource+',55').includes('09:00'));
  sql(call('admin_agenda_adjusted_availability',resource+',55',owner,{aal:'aal1'}),'42501');
  const key=randomUUID();
  const result=JSON.parse(sql(api(create,key)));
  assert.deepEqual(JSON.parse(sql(api(create,key))),result);
  assert.equal(sql(`select admin_duration_minutes from booking.appointments where id='${result.id}'`),'55');
  assert.equal(sql(`select duration_minutes from booking.services where id='${procedure}'`),'30');
  sql(api({...create,time:'09:45',duration:30}),'BK003');
  const event=read('admin_agenda_read',q(nextSun)+','+q(nextSun)).events.find(({id})=>id===result.id);
  assert.ok(event);
  assert.ok(read('admin_agenda_availability',resource+','+q(result.id)).includes('14:00'));
  const moved=JSON.parse(sql(api({op:'move',id:result.id,version:event.version,professionalId:professional,
    date:nextSun,time:'14:00',via:'arraste'})));
  const movedEvent=read('admin_agenda_read',q(nextSun)+','+q(nextSun)).events.find(({id})=>id===moved.id);
  assert.equal((Date.parse(movedEvent.endsAt)-Date.parse(movedEvent.startsAt))/60000,55);
  sql(`update booking.appointments set admin_duration_minutes=null where lineage_id='${result.id}' and status='confirmado'`,'BK008');
  console.log('OK duração ajustada, manutenção no arraste, imutabilidade, conflito e catálogo público preservado.');
}

function runAgendaHours(dentistBefore,usersBefore) {
  const source="select md5(pg_get_functiondef('booking.available_slots(booking.services,booking.clinic_settings,date,date,timestamptz,uuid,uuid)'::regprocedure))";
  const publicBefore=sql(source);
  const originalHours=sql("select md5(jsonb_agg(to_jsonb(w) order by w.id)::text) from booking.working_hours w");
  const installer=readFileSync('supabase/private/20261215000500_icon_admin_agenda_hours.sql','utf8');
  sql('update booking.clinic_settings set booking_enabled=true');
  sql(installer,'P0001');
  assert.equal(sql("select to_regclass('booking.admin_agenda_hours') is null"),'t');
  sql('update booking.clinic_settings set booking_enabled=false');
  if(installerCompatibility) reproduceRemoteAgendaSlot(installer);
  assert.match(sql(installer),/V25\.10\.5 instalada\|35\|t/);
  sql(installer,'P0001');
  assert.equal(sql(source),publicBefore);
  assert.equal(sql("select md5(string_agg(row_to_json(u)::text,',' order by u.user_id)) from booking.admin_users u"),usersBefore);
  assert.deepEqual(read('admin_context','',dentist),dentistBefore);
  for(const role of ['anon','authenticated','service_role']) sql(`set role ${role}; select * from booking.admin_agenda_hours;`,'42501');
  const dates=JSON.parse(sql(`with w as (select date_trunc('week',now() at time zone 'America/Sao_Paulo')::date+7 as d)
    select json_build_object('mon',d,'fri',d+4,'sat',d+5,'sun',d+6,'nextSun',d+13,'holiday',d+8) from w`));
  const hours=(target,actor=owner)=>read('admin_agenda_hours',q(professional)+','+json(target),actor);
  const command=(body,key=randomUUID(),actor=owner,opts={})=>call('admin_agenda_command',q(key)+','+json(body),actor,opts);
  const execute=(body)=>JSON.parse(sql(command(body)));
  const rule=(target,windows,version=null)=>({op:'hours-save',professionalId:professional,target,windows,version});
  const availability=(day,ignore)=>read('admin_agenda_availability',
    [q(procedure),q(professional),q(day),...(ignore?[q(ignore)]:[])].join(','));
  const readWeek=()=>read('admin_agenda_read',[q(dates.mon),q(dates.sun),q(professional)].join(','));
  const event=(id)=>readWeek().events.find((row)=>row.id===id);
  const patient=sql("select id from booking.patients where full_name='Pessoa Fictícia'");
  const create=(date,time)=>({op:'create',professionalId:professional,serviceId:procedure,patientId:patient,date,time});

  assert.deepEqual(availability(dates.sat),[]);
  assert.deepEqual(availability(dates.sun),[]);
  sql(command(create(dates.sun,'09:00')),'BK013');
  fixtures.closed=readWeek();

  const saturday=rule({date:dates.sat},[{start:540,end:720}]);
  const key=randomUUID();
  const body=command(saturday,key);
  sql(command(saturday,randomUUID(),dentist),'42501');
  sql(command(saturday,randomUUID(),owner,{aal:'aal1'}),'42501');
  sql(call('admin_agenda_hours',q(professional)+','+json(saturday.target),dentist),'42501');
  const sat=JSON.parse(sql(body));
  assert.deepEqual(JSON.parse(sql(body)),sat);
  sql(command({...saturday,windows:[{start:600,end:720}]},key),'BK004');
  assert.deepEqual(read('admin_agenda_recover',q(key)+",'hours-save',clock_timestamp()"),{state:'committed',result:sat});
  assert.equal(sql(`select count(*) from booking.audit_logs where agenda_details->>'operacao'='hours-save' and subject_id='${sat.id}'`),'1');
  const saturdayState=hours(saturday.target);
  assert.equal(saturdayState.windows[0].start,540);
  sql(command({...saturday,windows:[{start:500,end:750}]}),'BK010');
  assert.ok(availability(dates.sat).includes('09:00'));
  // O minuto atual continua válido para a Agenda mesmo com antecedência pública de 120 minutos.
  const sameMinute=(engine)=>sql(`select exists(select 1 from booking.services s cross join booking.clinic_settings c
    cross join lateral booking.${engine}(s,c,'${dates.fri}','${dates.fri}','${dates.fri}T09:00:42-03:00','${professional}') a
    where s.id='${procedure}' and a.starts_at='${dates.fri}T09:00:00-03:00')`);
  assert.equal(sameMinute('admin_available_slots'),'t');
  assert.equal(sameMinute('available_slots'),'f');
  assert.deepEqual(hours({weekday:0}),{version:null,windows:[]});
  sql(command(rule({weekday:0},[{start:540,end:720},{start:700,end:800}])),'BK005');
  execute(rule({weekday:0},[{start:540,end:720},{start:840,end:1020}]));
  assert.ok(availability(dates.sun).includes('14:00'));
  assert.ok(availability(dates.nextSun).includes('14:00'));
  assert.ok(!availability(dates.sun).includes('12:00'));
  execute(rule({date:dates.nextSun},[{start:900,end:1020}]));
  assert.ok(availability(dates.nextSun).includes('15:00'));
  assert.ok(!availability(dates.nextSun).includes('09:00'));
  execute(rule({date:dates.nextSun},null,hours({date:dates.nextSun}).version));
  assert.ok(availability(dates.nextSun).includes('09:00'));
  sql(`insert into booking.schedule_blocks(starts_at,ends_at,kind) values
    (('${dates.sat}'::date+time '10:30') at time zone 'America/Sao_Paulo',
     ('${dates.sat}'::date+time '11:15') at time zone 'America/Sao_Paulo','feriado')`);
  assert.ok(!availability(dates.sat).includes('10:15'));
  sql(command(create(dates.sat,'10:15')),'BK012');
  // A abertura não remove o feriado integral já registrado pelo seed.
  execute(rule({date:dates.holiday},[{start:540,end:720}]));
  assert.deepEqual(availability(dates.holiday),[]);
  sql(command(create(dates.holiday,'09:00')),'BK012');
  // O motor público continua sem enxergar a abertura administrativa do sábado.
  assert.equal(sql(`select count(*) from booking.services s cross join booking.clinic_settings c
    cross join lateral booking.available_slots(s,c,'${dates.sat}','${dates.sat}',now(),'${professional}') a
    where s.id='${procedure}'`),'0');
  assert.equal(sql("select not booking_enabled from booking.clinic_settings"),'t');
  sql('set role service_role; select booking_api.catalog();','BK001');
  assert.equal(sql("select md5(jsonb_agg(to_jsonb(w) order by w.id)::text) from booking.working_hours w"),originalHours);
  assert.equal(sql(source),publicBefore);

  const friday=execute(create(dates.fri,'09:00'));
  const satEvent=execute(create(dates.sat,'09:00'));
  sql(command(create(dates.sat,'09:15')),'BK003');
  const sunday=execute(create(dates.sun,'14:00'));
  fixtures.open=readWeek();
  assert.ok(fixtures.open.windows.some((window)=>window.date===dates.sat&&window.start===540));
  assert.ok(fixtures.open.windows.some((window)=>window.date===dates.sun&&window.start===840));
  const moved=execute({op:'move',id:friday.id,version:event(friday.id).version,professionalId:professional,
    via:'arraste',date:dates.sat,time:'09:30'});
  assert.equal(event(moved.id).startsAt.slice(0,10),dates.sat);
  const back=execute({op:'move',id:satEvent.id,version:event(satEvent.id).version,professionalId:professional,
    via:'arraste',date:dates.fri,time:'09:00'});
  assert.equal(event(back.id).startsAt.slice(0,10),dates.fri);
  const toSunday=execute({op:'move',id:moved.id,version:event(moved.id).version,professionalId:professional,
    via:'arraste',date:dates.sun,time:'09:00'});
  assert.equal(event(toSunday.id).startsAt.slice(0,10),dates.sun);
  assert.equal(event(sunday.id).startsAt.slice(0,10),dates.sun);
  assert.equal(sql(`select count(*) from booking.audit_logs where agenda_details->>'via'='arraste'`),'3');
  sql(command(rule({weekday:0},[],hours({weekday:0}).version)),'BK023');
  assert.ok(availability(dates.sun).includes('09:30'));
  const waitFor=(date,time,weekday)=> {
    const w=execute({op:'wait-create',patientId:patient,serviceId:procedure,professionalId:professional,flexible:false,
      from:date,through:date,weekdays:[weekday],timeFrom:time,timeThrough:'12:00',priority:0});
    const entry=read('admin_operational_read',q('waiting')+','+json({entry:w.id})).rows.find(({id})=>id===w.id);
    const suggestions=read('admin_operational_read',q('suggestions')+','+json({from:date,entry:w.id})).rows;
    assert.ok(suggestions.some((item)=>item.date===date&&item.time===time),JSON.stringify({date,time,suggestions}));
    return execute({op:'wait-match',id:w.id,version:entry.version,date,time,professionalId:professional});
  };
  for(const [day,time,weekday] of [[dates.sat,'11:15',6],[dates.sun,'10:00',0]]) {
    const match=waitFor(day,time,weekday);
    assert.equal(sql(`select (starts_at at time zone 'America/Sao_Paulo')::date from booking.appointments where id='${match.appointmentId}'`),day);
  }
  fixtures.dates=dates;
  fixtures.professional=professional;
  fixtures.closedSlots=[];
  fixtures.openSlots=['09:00','09:15','09:30','10:00','11:15'];
  fixtures.saturday=saturdayState;
  fixtures.move=friday;
  fixtures.agenda=readWeek();
  if(process.env.ICON_FIXTURE_REPORT) writeFileSync(process.env.ICON_FIXTURE_REPORT,JSON.stringify(fixtures));
  console.log('OK abertura excepcional e jornada semanal, sábado e domingo, precedência, feriado explícito, consulta, arraste, encaixe e persistência.');
  console.log('OK AAL2, escopo, RLS, auditoria, idempotência, recuperação, rollback, conflito e agendamento público independente.');
}

let keep=false;
try {
  run();
  if(easy&&process.env.ICON_BROWSER_DB){
    const clinic=sql('select id from booking.clinic_settings');
    writeFileSync(process.env.ICON_BROWSER_DB,JSON.stringify({database,owner,dentist,clinic,professional,dates:fixtures.dates}),
      {mode:0o600,flag:'wx'});
    keep=true;
  }
} finally {
  if(!keep) docker('dropdb','-U','postgres','--if-exists',database);
}
