import assert from 'node:assert/strict';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const [sourcePath,targetPath]=process.argv.slice(2);
function local(folder,number,port) {
  const meta=JSON.parse(readFileSync(join(folder,'clinic.json'),'utf8'));
  const env=parseEnv(readFileSync(join(folder,'status.env'),'utf8'));
  assert.equal(meta.container,'supabase_db_icon-v'+number+'-homologacao');
  assert.equal(env.API_URL,'http://127.0.0.1:'+port);
  return env;
}
const round=process.env.ICON_CLINIC_ROUND??'v255';
assert.ok(round==='v255'||round==='v258');
const a=round==='v258'?local(sourcePath,2582,54421):local(sourcePath,2552,54731);
const b=round==='v258'?local(targetPath,2583,54431):local(targetPath,2553,54531);
assert.notEqual(a.PUBLISHABLE_KEY,b.PUBLISHABLE_KEY);
assert.notEqual(a.JWT_SECRET,b.JWT_SECRET);
const auth=(env,privileged=false)=>createClient(env.API_URL,privileged?env.SECRET_KEY:env.PUBLISHABLE_KEY,
  {auth:{persistSession:false,autoRefreshToken:false}}).auth;
const owner=JSON.parse(readFileSync(join(sourcePath,'conta.json'),'utf8'));
const recovered=auth(b);
const oldSource=await auth(a).signInWithPassword({email:owner.email,password:owner.password});
assert.ok(oldSource.data.session,'Conta sintética na origem.');
const foreign=await recovered.getUser(oldSource.data.session.access_token);
assert.ok(foreign.error&&!foreign.data.user,'O token assinado na origem deve falhar no destino.');
const refresh=await recovered.refreshSession({refresh_token:oldSource.data.session.refresh_token});
assert.ok(refresh.error&&!refresh.data.session,'O refresh da origem deve falhar no destino.');
const login=await recovered.signInWithPassword({email:owner.email,password:owner.password});
assert.equal(login.data.user?.id,owner.id,'A identidade precisa vir de backup.');
assert.ok(login.data.session);
assert.equal((await recovered.mfa.listFactors()).data?.all.length,0,'Exigir novo fator depois do failover.');
const origin=round==='v258'?'http://127.0.0.1:3663':'http://127.0.0.1:3643';
const api=(path,session,payload)=>fetch(origin+path,{
  method:payload?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',
    Cookie:'icon_admin_access='+session.access_token+'; icon_admin_refresh='+session.refresh_token},
  body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(20000),
});
assert.equal((await api('/api/admin/context',login.data.session)).status,403);
const password=randomBytes(30).toString('base64url')+'K3!';
assert.equal((await auth(b,true).admin.updateUserById(owner.id,{password})).error,null);
assert.ok((await recovered.signInWithPassword({email:owner.email,password:owner.password})).error);
const relogin=await recovered.signInWithPassword({email:owner.email,password});
assert.equal(relogin.error,null);
const factor=(await recovered.mfa.enroll({factorType:'totp',friendlyName:'Recuperação V25.5 local'})).data;
assert.ok(factor?.totp?.secret);
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const bits=[...factor.totp.secret].map(c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('');
const left=30000-Date.now()%30000;
if (left<3000) await wait(left+200);
const counter=Buffer.alloc(8);
counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
const hmac=createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(v=>parseInt(v,2)))).update(counter).digest();
const code=String((hmac.readUInt32BE(hmac.at(-1)&15)&0x7fffffff)%1000000).padStart(6,'0');
const verified=(await recovered.mfa.challengeAndVerify({factorId:factor.id,code})).data;
assert.ok(verified?.access_token);
const context=await api('/api/admin/context',verified);
assert.equal(context.status,200);
const finance=await api('/api/admin/financeiro',verified,{action:'read',query:{op:'titles',kind:'receivable'}});
assert.equal(finance.status,200);
assert.ok((await finance.json()).some(row=>row.title_id==='25200000-0000-4000-8000-000000000007'&&row.amount===297654));
const command={action:'write',key:randomUUID(),command:{op:'catalog',kind:'supplier',name:'Fornecedor fictício pós-restauração '+randomUUID().slice(0,8)}};
const first=await api('/api/admin/financeiro',verified,command);
assert.equal(first.status,200);
await first.arrayBuffer(); // Simulate a caller losing a successful response after the server commits.
const second=await api('/api/admin/financeiro',verified,command);
assert.equal(second.status,200);
const result=await second.json();
const read=await api('/api/admin/financeiro',verified,{action:'read',query:{op:'recover',id:command.key}});
assert.equal(read.status,200);
assert.deepEqual(await read.json(),result);
console.log('Identidade e título restaurados; JWT/refresh externos recusados; AAL1 recusado; senha rotacionada; novo MFA e escrita idempotente aprovados.');
