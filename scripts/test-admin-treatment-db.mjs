import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function testTreatment({sql,session,json,race,identities,patient,record,chartRecord}) {
  const commercial=['budgets.read','budgets.write','budgets.decide','budgets.cancel'];
  for (const [role,grants] of Object.entries({
    dentist:['plans.read','plans.write',...commercial],other:['plans.read','plans.write',...commercial],
    owner:['procedures.write',...commercial],reception:commercial,finance:['budgets.read'],
  })) sql(`update booking.admin_users set permissions=permissions||array[${grants.map((grant)=>"'"+grant+"'").join(',')}]
      where user_id='${identities[role].id}';`);
  function command(payload,actor='dentist',key=randomUUID(),aal='aal2') {
    return session(actor,aal)+`select booking_api.admin_treatment_write('${key}',${json(payload)});`;
  }
  function query(payload,actor='dentist',aal='aal2') {
    return session(actor,aal)+`select booking_api.admin_treatment_query(${json(payload)});`;
  }
  const read=(payload,actor)=>JSON.parse(sql(query(payload,actor)));
  for (const role of ['anon','authenticated','service_role']) {
    for (const table of ['treatment_procedures','treatment_plans','treatment_plan_items','treatment_budgets','treatment_budget_versions']) {
      sql(`set role ${role};select * from booking.${table};`,'42501');
    }
  }
  const procedure={op:'procedure',code:'ICON-016-A',name:'Procedimento fictício de teste',category:'Teste',description:'Referência fictícia',
    minutes:30,price:10001,active:true};
  sql(command(procedure,'reception'),'42501');
  const catalogKey=randomUUID();
  const first=sql(command(procedure,'owner',catalogKey));
  assert.equal(sql(command(procedure,'owner',catalogKey)),first);
  sql(command({...procedure,price:-1},'owner'),'BK005');
  sql(command(procedure,'owner'),'BK010');
  const second=sql(command({...procedure,code:'ICON-016-B',name:'Segundo procedimento fictício'},'owner'));
  sql(query({op:'catalog'},'finance'),'42501');
  assert.equal(read({op:'catalog'},'dentist').length,2);

  const planInput={op:'plan-create',record:chartRecord,title:'Plano fictício com fases'};
  sql(command(planInput,'reception'),'42501');
  sql(command(planInput,'other'),'42501');
  sql(command(planInput,'dentist',undefined,'aal1'),'42501');
  const plan=sql(command(planInput));
  assert.equal(read({op:'sources'}).some(({id})=>id===chartRecord),true);
  assert.equal(sql(`select patient_id from booking.treatment_plans where id='${plan}';`),patient);
  sql(query({op:'plan',id:plan},'finance'),'42501');
  sql(query({op:'plan',id:plan},'other'),'42501');

  const event=read({op:'plan',id:plan}).events[0];
  const item={op:'plan-item',id:plan,version:1,procedure:first,event:event.id,confirmImport:false,
    tooth:null,surfaces:[],stage:2,priority:'priority',quantity:2,notes:'Observação clínica fictícia reservada'};
  sql(command(item),'BK005');
  sql(command({...item,confirmImport:true}));
  sql(command({...item,version:2,confirmImport:true}),'BK010');
  const plainItem={op:'plan-item',id:plan,version:2,procedure:second,tooth:11,surfaces:['O'],stage:1,priority:'routine',
    quantity:2,notes:'Nota clínica fora da proposta'};
  sql(command(plainItem),'BK005');
  sql(command({...plainItem,surfaces:['I']}));
  const details=read({op:'plan',id:plan});
  const imported=details.items.find((line)=>line.procedure===first);
  const custom=details.items.find((line)=>line.procedure===second);
  assert.equal(imported.tooth,event.tooth);
  assert.deepEqual(imported.surfaces,event.surfaces);
  assert.equal(details.events.length,0);
  assert.equal(details.items[0].stage,1);
  const publicPlan=read({op:'budget-options',id:plan},'reception');
  assert.doesNotMatch(JSON.stringify(publicPlan),/Observação clínica|Nota clínica|"surfaces"|"tooth"|"procedure"/);

  const until=sql("select ((now() at time zone 'America/Sao_Paulo')::date+20)::text;");
  const terms={items:[imported,custom].map(({id})=>({item:id,quantity:2,unit:null,discount:1})),
    discount:3,entry:101,installments:3,validUntil:until,paymentNotes:'Condições fictícias'};
  const create={op:'budget-create',id:plan,terms};
  const createKey=randomUUID();
  const id=sql(command(create,'reception',createKey));
  const get=(version,actor='reception')=>read({op:'budget',id,...(version ? {version} : {})},actor);
  assert.equal(sql(command(create,'reception',createKey)),id);
  sql(command({...create,terms:{...terms,entry:100}},'reception',createKey),'BK004');
  sql(command({...create,terms:{...terms,discount:50000}},'reception'),'BK005');
  sql(command({...create,terms:{...terms,entry:100000}},'reception'),'BK005');
  sql(command({...create,terms:{...terms,installments:0}},'reception'),'BK005');
  const paidInFull=sql(command({...create,terms:{...terms,entry:39999,installments:0}},'reception'));
  assert.deepEqual(read({op:'budget',id:paidInFull},'reception').terms.installments,[]);
  sql(query({op:'pdf',id},'other'),'42501');
  sql(query({op:'pdf',id},'reception','aal1'),'42501');
  assert.equal(read({op:'pdf',id},'finance').terms.total,39999);
  assert.equal(get().terms.subtotal,40004);
  assert.deepEqual(get().terms.installments,[13300,13299,13299]);
  sql(command({...procedure,id:first,version:1,price:25000,name:'Nome fictício atualizado'},'owner'));
  assert.equal(get().terms.items[0].unit,10001);
  assert.equal(get().terms.items[0].name,procedure.name);

  const revisions=await Promise.all(['Revisão A','Revisão B'].map((paymentNotes)=>
    race(command({op:'revise',id,version:1,terms:{...terms,paymentNotes}},'reception'))));
  assert.equal(revisions.filter((result)=>!result.error).length,1);
  assert.match(revisions.find((result)=>result.error).stderr,/BK010/);
  assert.equal(get().terms.items[0].unit,10001);
  assert.equal(get(1).terms.paymentNotes,terms.paymentNotes);
  sql(command({op:'present',id,version:2},'reception'));
  const approval={op:'accept',id,version:3,items:[imported.id],reason:'Aceitação fictícia parcial'};
  sql(command({...approval,items:[imported.id,imported.id]},'reception'),'BK005');
  sql(command(approval,'finance'),'42501');
  const decisionKey=randomUUID();
  assert.equal(sql(command(approval,'reception',decisionKey)),id);
  assert.equal(sql(command(approval,'reception',decisionKey)),id);
  const settled=get();
  assert.equal(settled.status,'partial');
  assert.equal(settled.acceptance.discount,2);
  assert.equal(settled.acceptance.total,19999);
  assert.equal(settled.acceptance.entry,101);
  assert.deepEqual(settled.acceptance.installments,[6633,6633,6632]);
  assert.deepEqual(settled.acceptance.items.map((line)=>line.item),[imported.id]);
  assert.equal(get(3).status,'presented');
  sql(command({op:'revise',id,version:4,terms},'reception'),'BK008');
  sql(`update booking.treatment_budget_versions set terms='{}' where budget_id='${id}';`,'BK022');

  const updatedPlan=read({op:'plan',id:plan});
  assert.equal(updatedPlan.items.find((line)=>line.id===imported.id).approvedQuantity,2);
  assert.equal(updatedPlan.items.find((line)=>line.id===imported.id).performedAt,null);
  sql(command({op:'plan-perform',id:plan,version:3,item:imported.id,record:chartRecord}),'BK008');
  sql(command({op:'plan-perform',id:plan,version:3,item:imported.id,record}));
  assert.ok(read({op:'plan',id:plan}).items.find((line)=>line.id===imported.id).performedAt);

  const duplicate=sql(command(create,'reception'));
  sql(command({op:'present',id:duplicate,version:1},'reception'));
  sql(command({...approval,id:duplicate,version:2},'reception'),'BK010');
  sql(command({op:'decline',id:duplicate,version:2,reason:'Recusa fictícia'},'reception'));

  const abandoned=sql(command({op:'replace',id,version:4,terms,reason:'Nova proposta fictícia'},'reception'));
  sql(command({op:'cancel',id:abandoned,version:1,reason:'Rascunho substituto cancelado'},'reception'));
  const approveFull = () => {
    const replacement=sql(command({op:'replace',id:abandoned,version:2,terms,reason:'Proposta corrigida'},'reception'));
    sql(command({op:'present',id:replacement,version:1},'reception'));
    sql(command({...approval,id:replacement,version:2,items:[imported.id,custom.id]},'reception'));
    return replacement;
  };
  const replacement = process.env.ICON_TEST_FINANCE === 'true'
    ? await (await import('./test-admin-finance-db.mjs')).testFinance({sql,session,json,race,identities,partial:id,partialVersion:4,approveFull})
    : approveFull();
  assert.equal(get().supersededBy,replacement);
  assert.equal(read({op:'budget',id:abandoned},'reception').supersededBy,replacement);
  const superseding=read({op:'budget',id:replacement},'reception');
  assert.equal(superseding.status,'approved');
  assert.equal(superseding.acceptance.total,39999);
  sql(command({op:'cancel',id:replacement,version:3,reason:'Cancelamento fictício'},'reception'));
  assert.equal(read({op:'budget',id:replacement},'reception').status,'cancelled');
  assert.equal(read({op:'budget',id:replacement,version:3},'reception').acceptance.total,39999);

  const expired=randomUUID();
  sql(`insert into booking.treatment_budgets(id,plan_id,author_id,status) values('${expired}','${plan}','${identities.reception.id}','presented');
    insert into booking.treatment_budget_versions(budget_id,version,status,terms,author_id,operation)
    select '${expired}',1,'presented',terms||jsonb_build_object('validUntil',(now() at time zone 'America/Sao_Paulo')::date-1),
      author_id,'present' from booking.treatment_budget_versions where budget_id='${id}' and version=3;`);
  assert.equal(read({op:'budget',id:expired},'finance').status,'expired');
  sql(command({...approval,id:expired,version:1},'reception'),'BK008');
  sql(command({op:'expire',id:expired,version:1},'reception'));
  assert.equal(read({op:'budgets',status:'expired'},'reception').rows[0].id,expired);
  assert.doesNotMatch(sql("select jsonb_agg(agenda_details) from booking.audit_logs where action like 'treatment.%';"),/Aceitação fictícia|observação clínica|Condições fictícias/i);
  console.log('✓ V16: catálogo, escopo assistencial e comercial, importação confirmada, valores históricos, centavos, parcelas, estados e auditoria.');
}
