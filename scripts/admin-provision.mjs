import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localSupabase, makeAccount, operationalGrants, patientGrants, removeAccount, sql } from './admin-local-fixtures.mjs';

const [command = 'administrador', ...args] = process.argv.slice(2);

if (command === '--upgrade-existing' || command === '--grant-journey-correction' || command === '--grant-patients') {
  if (args.length !== 1 || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(args[0])) {
    throw new Error('Informe exatamente um UUID de administrador fictício já provisionado.');
  }
  localSupabase();
  const administratorId = args[0];
  const correction = command === '--grant-journey-correction';
  const patients = command === '--grant-patients';
  const migration = patients ? '20261208150000' : correction ? '20261208130000' : '20261207144113';
  const grants = (patients ? patientGrants : correction ? ['reception.correct'] : operationalGrants).map((grant) => "'" + grant + "'").join(',');
  const result = JSON.parse(sql(`
    with target as materialized (
      select account.user_id, account.permissions
      from booking.admin_users account
      join auth.users identity on identity.id=account.user_id
      where account.user_id='${administratorId}'::uuid and account.active
        and account.role='proprietario' and account.professional_id is null
        and identity.email ~ '^foundation-[0-9a-f]{14}@example[.]invalid$'
        and account.permissions @> array['admin.access','admin.audit','agenda.read','agenda.create',
          'agenda.confirm','agenda.status','agenda.reschedule','agenda.cancel']
        and exists (select 1 from supabase_migrations.schema_migrations where version='${migration}')
        ${correction ? "and 'reception.read'=any(account.permissions)" : ''}
      for update of account
    ), missing as (
      select user_id, array(select grant_name from unnest(array[${grants}]) as grants(grant_name)
        where not grant_name=any(target.permissions)) as grants
      from target
    ), changed as (
      update booking.admin_users account set permissions=account.permissions || missing.grants
      from missing where account.user_id=missing.user_id and cardinality(missing.grants)>0
      returning missing.grants
    )
    select jsonb_build_object('eligible',exists(select 1 from target),'added',coalesce((select to_jsonb(grants) from changed),'[]'));
  `));
  if (!result.eligible) {
    throw new Error('O UUID não identifica um administrador fictício elegível com as migrations e concessões necessárias.');
  }
  console.log(result.added.length ? 'Concessões adicionadas à conta indicada · ' + result.added.join(', ')
    : 'A conta indicada já possui as concessões solicitadas.');
} else {
  const profile = command;
  if (args.length || !['administrador', 'recepcao', 'dentista', 'financeiro'].includes(profile)) {
    throw new Error('Escolha administrador, recepcao, dentista ou financeiro.');
  }
  const auth = localSupabase();
  const folder = mkdtempSync(join(tmpdir(), 'icon-credenciais-locais-'));
  const account = await makeAccount(auth, profile);
  try {
    writeFileSync(join(folder, 'conta.json'), JSON.stringify(account, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  } catch (error) {
    await removeAccount(auth, account);
    throw error;
  }
  console.log('A conta fictícia foi provisionada. O arquivo privado está em ' + join(folder, 'conta.json'));
}
