import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { auth,browser,enroll,fixture,observed,origin,showMfa,verify,watch } from './admin-browser-fixtures.mjs';
import { container,profA,profB,removeAccount,sql } from './admin-local-fixtures.mjs';

assert.match(container,/^supabase_db_icon-v251[12]-homologacao$/);
assert.equal(sql('select count(*) from supabase_migrations.schema_migrations'), '25');
const users=[];
const labels={consultations:'Consultas de hoje',pending:'Solicitações pendentes',
  reception:'Na recepção hoje',inProgress:'Em atendimento hoje'};
const day=sql("select (now() at time zone 'America/Sao_Paulo')::date;");
assert.match(day,/^\d{4}-\d{2}-\d{2}$/);

function seed(staff,offset,stage) {
  const patient=randomUUID(),appointment=randomUUID();
  sql(`begin;
    insert into booking.patients(id,full_name,phone) values('${patient}','Pessoa Fictícia KPI','+5510000000999');
    with slot as (
      select dt from generate_series(('${day}'::date+${offset})::timestamp at time zone 'America/Sao_Paulo',
        ('${day}'::date+${offset})::timestamp at time zone 'America/Sao_Paulo' + interval '23 hours',
        interval '15 minutes') s(dt)
      where not exists(select 1 from booking.appointments where professional_id='${staff}' and
        occupied && tstzrange(dt,dt+interval '15 minutes','[)')) order by dt limit 1
    ) insert into booking.appointments(id,patient_id,professional_id,service_id,starts_at,ends_at,occupied,protocol,source,privacy_notice_version)
      select '${appointment}','${patient}','${staff}','20000000-0000-4000-8000-000000000001',dt,dt+interval '15 minutes',
        tstzrange(dt,dt+interval '15 minutes','[)'),booking.test_protocol(),'admin-teste','v12-teste-1' from slot;
    ${stage==='pending' ? '' : `update booking.appointments set status='confirmado' where id='${appointment}';`}
    ${stage==='pending' ? '' : `insert into booking.reception_journeys(appointment_id,professional_id,arrived_at,started_at)
      values('${appointment}','${staff}',now()-interval '2 minutes',${stage==='progress' ? "now()-interval '1 minute'" : 'null'});`}
    commit;`);
}

function official(staff,mayRead) {
  const scope= staff ? `and a.professional_id='${staff}'` : '';
  return JSON.parse(sql(`
    select jsonb_build_object(
      'consultations',count(*) filter(where a.status in ('solicitado','confirmado','concluido') and day='${day}'),
      'pending',count(*) filter(where a.status='solicitado' and day between '${day}'::date and '${day}'::date+35),
      'reception',case when ${mayRead} then count(*) filter(where day='${day}' and j.arrived_at is not null and j.started_at is null and j.left_at is null) end,
      'inProgress',case when ${mayRead} then count(*) filter(where day='${day}' and j.started_at is not null and j.finished_at is null) end)
    from booking.appointments a left join booking.reception_journeys j on j.appointment_id=a.id
    cross join lateral (select (a.starts_at at time zone 'America/Sao_Paulo')::date) d(day)
    where true ${scope};`));
}
async function login(role,withoutReception=false) {
  const user=await fixture(role);
  users.push(user);
  if (withoutReception) sql(`update booking.admin_users set permissions=array_remove(permissions,'reception.read') where user_id='${user.id}';`);
  const page=await browser.newPage({viewport:{width:1460,height:980}});
  page.setDefaultTimeout(16000);
  watch(page);
  await page.goto(origin+'/admin/login');
  await showMfa(page,user,true);
  await verify(page,(await enroll(page)).secret);
  return page;
}
async function verifyMetrics(page,params,expected) {
  const request=page.waitForResponse(r=> new URL(r.url()).pathname==='/api/admin/agenda'
    && (new URL(r.url()).searchParams.get('profissional') ?? '')===(params.professional ?? ''));
  await params.change();
  const response=await request;
  assert.equal(response.status(),200);
  assert.deepEqual((await response.json()).metrics,expected);
  const dom=page.locator('.adm-agenda-page .adm-metrics');
  for (const [key,label] of Object.entries(labels)) {
    const value=dom.locator('div').filter({has:page.getByText(label,{exact:true})}).locator('dd');
    await value.getByText(expected[key]===null ? '—' : String(expected[key]),{exact:true}).waitFor();
  }
}
try {
  seed(profA,0,'waiting');
  seed(profB,0,'progress');
  seed(profA,7,'pending');
  seed(profB,36,'pending');
  const owner=await login('administrador');
  await verifyMetrics(owner,{change:()=>owner.goto(origin+'/admin/agenda')},official(null,true));
  await verifyMetrics(owner,{professional:profA,change:()=>owner.getByLabel('Profissional',{exact:true}).selectOption(profA)},official(profA,true));
  const dentist=await login('dentista',true);
  const expected=official(profA,false);
  assert.ok(expected.consultations>=1 && expected.pending>=1);
  const seen=dentist.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/agenda' && r.ok());
  await dentist.goto(origin+'/admin/agenda');
  assert.deepEqual((await (await seen).json()).metrics,expected);
  for (const key of ['reception','inProgress']) {
    await dentist.locator('.adm-agenda-page .adm-metrics div').filter({has:dentist.getByText(labels[key],{exact:true})})
      .locator('dd').getByText('—',{exact:true}).waitFor();
  }
  assert.deepEqual(observed,[]);
  console.log('OK 25.1-06: quatro KPIs no Chromium e no JSON, comparados a consultas independentes; escopo geral, profissional e sem reception.read.');
} finally {
  await browser.close();
  for (const user of users) await removeAccount(auth,user);
  // Fixtures remain in the disposable instance as evidence of the comparator.
}
