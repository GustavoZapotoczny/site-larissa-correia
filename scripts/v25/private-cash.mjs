import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { localSupabase, makeAccount, sql } from '../admin-local-fixtures.mjs';

const [folder, mode, count='5', duration='30']=process.argv.slice(2);
assert.ok(folder && ['prepare','bench','guards','parity','unavailable'].includes(mode));
const clinic=JSON.parse(readFileSync(join(folder,'clinic.json'),'utf8'));
const env=parseEnv(readFileSync(join(folder,'status.env'),'utf8'));
assert.equal(clinic.container,'supabase_db_icon-v2591-homologacao');
assert.equal(process.env.ICON_QA_DB_CONTAINER,clinic.container);
assert.equal(env.API_URL,'http://127.0.0.1:54451');
const origin=process.env.ICON_PRIVATE_CASH_URL??clinic.origin;
assert.match(origin,/^http:\/\/127\.0\.0\.1:367[123]$/);
const credentialFile=join(folder,'cash-sessions.json');

function totp(secret) {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits=[...secret.replace(/=+$/,'')].map(value=>alphabet.indexOf(value).toString(2).padStart(5,'0')).join('');
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const hash=createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(value=>parseInt(value,2)))).update(counter).digest();
  return String((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).padStart(6,'0');
}
async function provision(role) {
  const account=await makeAccount(localSupabase(),role);
  const auth=createClient(env.API_URL,env.PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).auth;
  const signed=await auth.signInWithPassword({email:account.email,password:account.password});
  assert.ok(signed.data.session,'Login fictício indisponível.');
  const enrollment=await auth.mfa.enroll({factorType:'totp'});
  assert.ok(enrollment.data?.totp?.secret,'Cadastro do MFA fictício indisponível.');
  const left=30000-Date.now()%30000;
  if(left<3000) await delay(left+200);
  const verified=await auth.mfa.challengeAndVerify({factorId:enrollment.data.id,code:totp(enrollment.data.totp.secret)});
  assert.ok(verified.data?.access_token,'MFA fictício indisponível.');
  return {aal1:signed.data.session,aal2:verified.data};
}
if(mode==='prepare') {
  assert.ok(!existsSync(credentialFile),'Reutilize as sessões do ensaio atual.');
  const workers=[];
  for(let i=0;i<5;i++) workers.push(await provision('financeiro'));
  const reception=await provision('recepcao');
  const sessions=workers.map(({aal2})=>JSON.parse(Buffer.from(aal2.access_token.split('.')[1],'base64url')).session_id);
  assert.equal(new Set(sessions).size,5);
  writeFileSync(credentialFile,JSON.stringify({workers,reception}),{mode:0o600,flag:'wx'});
  console.log('Cinco contas de Financeiro com AAL2 e uma de Recepção provisionadas.');
  process.exit(0);
}
const {workers,reception}=JSON.parse(readFileSync(credentialFile,'utf8'));
const month=sql("select date_trunc('month',now() at time zone 'America/Sao_Paulo')::date;");
const today=sql("select (now() at time zone 'America/Sao_Paulo')::date;");
const bank=sql("select id from booking.finance_catalog where code='bank';");
const query={op:'cash',from:month,to:today};

async function read(session, payload=query, requestOrigin=origin) {
  const start=performance.now();
  const headers={Origin:requestOrigin,'Content-Type':'application/json'};
  if(session) headers.Cookie='icon_admin_access='+session.access_token+'; icon_admin_refresh='+session.refresh_token;
  try {
    const response=await fetch(origin+'/api/admin/financeiro',{
      method:'POST',headers,body:JSON.stringify({action:'read',query:payload}),signal:AbortSignal.timeout(13000),
    });
    return {status:response.status,ms:performance.now()-start,body:await response.text()};
  } catch(error) {
    return {status:error.name==='TimeoutError'?'timeout':'transport',ms:performance.now()-start};
  }
}

if(mode==='guards') {
  for(const [status,session] of [[401,undefined],[403,workers[0].aal1],[403,reception.aal2],[200,workers[0].aal2]]) {
    assert.equal((await read(session)).status,status);
  }
  assert.equal((await read(workers[0].aal2,query,'http://127.0.0.1:3999')).status,403);
  console.log('401 sem sessão, 403 por AAL1, concessão ou origem, 200 com acesso autorizado.');
} else if(mode==='unavailable') {
  assert.equal((await read(workers[0].aal2)).status,503);
  console.log('Falha do Auth isolado devolve HTTP 503.');
} else if(mode==='parity') {
  const results=[];
  for(const filter of [{},{from:month,to:today},{from:month,to:today,account:bank},{from:month,to:today,page:1},
    {from:today,to:today},{from:'2025-01-01',to:'2025-01-31'}]) {
    const response=await read(workers[0].aal2,{op:'cash',...filter});
    assert.equal(response.status,200);
    results.push(createHash('sha256').update(response.body).digest('hex'));
  }
  console.log(JSON.stringify(results));
} else {
  const users=Number(count),seconds=Number(duration);
  assert.ok([1,3,5].includes(users)&&Number.isInteger(seconds)&&seconds>=15&&seconds<=240);
  const active=workers.slice(0,users);
  for(const session of active) assert.equal((await read(session.aal2)).status,200);
  const elapsed=performance.now();
  const results=[];
  await Promise.all(active.map(async ({aal2})=>{
    while(performance.now()-elapsed<seconds*1000) {
      const {status,ms}=await read(aal2);
      results.push({status,ms});
    }
  }));
  const counts={};
  for(const {status} of results) counts[status]=(counts[status]??0)+1;
  const timings=results.filter(({status})=>status===200).map(({ms})=>ms).sort((a,b)=>a-b);
  const p95=timings.length?Math.round(timings[Math.ceil(timings.length*.95)-1]):null;
  console.log(JSON.stringify({users,seconds,total:results.length,counts,p95}));
}
