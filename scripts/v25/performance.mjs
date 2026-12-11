import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { parseEnv } from 'node:util';
import { createClient } from '@supabase/supabase-js';

const [folder, profile, peerFolder, planned] = process.argv.slice(2);
assert.ok(folder && ['cold','small','medium','large','closed','peer','import','cash-only','cash-parity','cash-sustained'].includes(profile ?? ''));
function clinic(path) {
  const meta = JSON.parse(readFileSync(join(path,'clinic.json'),'utf8'));
  const env = parseEnv(readFileSync(join(path,'status.env'),'utf8'));
  assert.ok(/^supabase_db_icon-v25[58][123]-homologacao$/.test(meta.container));
  assert.match(meta.origin,/^http:\/\/(127\.0\.0\.1|localhost):36[46][123]$/);
  assert.match(env.API_URL ?? '',/^http:\/\/127\.0\.0\.1:(54[567]31|544[123]1)$/);
  return { ...meta, env, accounts:JSON.parse(readFileSync(join(path,'security-accounts.json'),'utf8')) };
}
const a = clinic(folder);
const b = peerFolder ? clinic(peerFolder) : null;
if (b) {
  assert.notEqual(a.clinic,b.clinic);
  assert.notEqual(a.env.API_URL,b.env.API_URL);
}
function sql(c,statement) {
  return execFileSync('docker',['exec','-i',c.container,'psql','-U','postgres','-XqAt','-v','ON_ERROR_STOP=1'],{
    input:statement,encoding:'utf8',timeout:7000,
  }).trim();
}
function otp(secret) {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits=[...secret.replace(/=+$/,'')].map(c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('');
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
  const hash=createHmac('sha1',Buffer.from(bits.match(/.{8}/g).map(v=>parseInt(v,2)))).update(counter).digest();
  return String((hash.readUInt32BE(hash.at(-1)&15)&0x7fffffff)%1000000).padStart(6,'0');
}
async function session(c, name) {
  const account=c.accounts[name];
  const auth=createClient(c.env.API_URL,c.env.PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}}).auth;
  assert.ok((await auth.signInWithPassword({email:account.email,password:account.password})).data.session, 'Autenticação local indisponível.');
  const left=30000-Date.now()%30000;
  if (left<3000) await wait(left+200);
  const {data}=await auth.mfa.challengeAndVerify({factorId:account.factor,code:otp(account.totp)});
  assert.ok(data?.access_token,'AAL2 local indisponível.');
  return data;
}
const end=(label,path,body,person='owner')=>({label,path,body,person});
const read=(op,rest={})=>({action:'read',query:{op,...rest}});
const marker=(i)=>'25200000-0000-4000-8000-'+i.toString().padStart(12,'0');
const today=sql(a,"select (now() at time zone 'America/Sao_Paulo')::date");
const saturday=sql(a,"select ((now() at time zone 'America/Sao_Paulo')::date-6)");
const publicPaths=[
  end('home','/'),end('catalogo','/tratamentos'),end('servicos','/api/agendamento/servicos'),
  end('disponibilidade','/api/agendamento/disponibilidade?mes='+today.slice(0,7)),
];
const options=[
  ...publicPaths,
  end('agenda','/api/admin/agenda?from='+saturday+'&through='+today),
  end('recepcao','/admin/recepcao'),end('pacientes','/api/admin/pacientes',{kind:'list',search:profile==='cold'?'':'Pessoa Sintética V255',state:'',page:0}),
  end('clinico','/admin/prontuarios/'+(profile==='cold'?marker(1):sql(a,"select (substr(d,1,12)||'4'||substr(d,14,3)||'8'||substr(d,18))::uuid from (select md5('icon-v255:patient:1') d) h")),null,'clinician'),end('pdf','/api/admin/documentos/'+marker(6)+'/pdf',null,'clinician'),
  end('orcamentos','/api/admin/orcamentos',read('budgets',{patient:'',professional:'',status:'',from:'',to:'',page:0})),
  end('financeiro','/api/admin/financeiro',read('titles',{kind:'payable',page:0})),
  end('caixa','/api/admin/financeiro',read('cash',{from:saturday,to:today})),
  end('dre','/api/admin/controladoria',read('report',{date:today,regime:'accrual'})),
  end('conciliacao','/api/admin/controladoria',read('bank',{date:today,account:sql(a,"select id from booking.finance_catalog where code='bank'")})),
  end('estoque','/api/admin/estoque',read('movements',{page:1})),
  end('laboratorio','/api/admin/laboratorio',read('orders',{page:1})),
  end('crm','/api/admin/crm',read('list',{page:1})),
  end('bi','/api/admin/indicadores',{action:'read',filters:{section:'operations',period:'month',anchor:today}}),
  end('portal','/portal/api/data',read('home'),'portal'),
  end('copilot','/api/admin/intelligence',{action:'history'}),
];
const tokens={};
if (profile!=='closed'&&profile!=='cash-sustained') {
  for (const user of ['owner','clinician','portal']) tokens[user]=await session(a,user);
}
async function request(c, endpoint, auth=tokens, origin=c.origin, timeout=8000) {
  const started=performance.now();
  try {
    const headers={};
    const session=auth[endpoint.person];
    const prefix='icon_'+(endpoint.person==='portal'?'patient':'admin')+'_';
    if (session) headers.Cookie=prefix+'access='+session.access_token+'; '+prefix+'refresh='+session.refresh_token;
    if (endpoint.body) {
      headers.Origin=origin;
      headers['Content-Type']='application/json';
    }
    if (endpoint.label==='disponibilidade') headers['X-Booking-Service']='avaliacao-geral';
    const response=await fetch(origin+endpoint.path,{redirect:'manual',method:endpoint.body?'POST':'GET',headers,
      body:endpoint.body?JSON.stringify(endpoint.body):undefined,signal:AbortSignal.timeout(timeout)});
    const bytes=(await response.arrayBuffer()).byteLength;
    return {label:endpoint.label,ms:performance.now()-started,bytes,status:response.status,expected:endpoint.expected??200};
  } catch(error) {
    return {label:endpoint.label,ms:performance.now()-started,bytes:0,status:error.name==='TimeoutError'?'timeout':'transport',expected:endpoint.expected??200};
  }
}
function metrics(results,duration) {
  const timings=results.map(r=>r.ms).sort((x,y)=>x-y);
  const pct=(p)=>Math.round(10*timings[Math.ceil(p*timings.length)-1])/10;
  const codes={};
  for (const row of results) codes[row.status]=(codes[row.status]??0)+1;
  return {n:results.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),
    errors:results.filter(r=>r.status!==r.expected).length,codes,
    meanBytes:Math.round(results.reduce((s,r)=>s+r.bytes,0)/results.length),
    rps:Math.round(100*results.length/duration)/100};
}
function resources() {
  const memory=readFileSync('/proc/meminfo','utf8').match(/MemAvailable:\s+(\d+)/)?.[1];
  const disk=execFileSync('df',['-Pk','/workspace'],{encoding:'utf8'}).trim().split('\n').at(-1).trim().split(/\s+/)[3];
  assert.ok(Number(memory)>2*1024*1024&&Number(disk)>5*1024*1024,'Limite de disco ou memória para a carga.');
}
async function sample(label, selected, visits, count, instance=a, useTokens=tokens, origin=a.origin) {
  resources();
  const started=performance.now();
  let next=0;
  const results=[];
  await Promise.all(Array.from({length:visits},async()=>{
    while(next<count) {
      const item=selected[next++%selected.length];
      results.push(await request(instance,item,useTokens,origin));
    }
  }));
  const duration=(performance.now()-started)/1000;
  const overall=metrics(results,duration);
  const byModule=Object.fromEntries([...new Set(results.map(r=>r.label))].map(key=>[key,metrics(results.filter(r=>r.label===key),duration)]));
  console.log(JSON.stringify({profile,label,vus:visits,...overall,byModule}));
  return overall;
}
if (process.env.ICON_PERF_DIAGNOSTIC==='1') {
  const functions={financeiro:'admin_finance_query',caixa:'admin_finance_query',conciliacao:'admin_controller_query',
    laboratorio:'admin_lab_query',crm:'admin_crm_query',orcamentos:'admin_treatment_query'};
  const db=createClient(a.env.API_URL,a.env.PUBLISHABLE_KEY,{db:{schema:'booking_api'},auth:{persistSession:false,autoRefreshToken:false},
    global:{headers:{Authorization:'Bearer '+tokens.owner.access_token}}});
  for (const endpoint of options.filter(x=>functions[x.label])) {
    const {data,error}=await db.rpc(functions[endpoint.label],{p_data:endpoint.body.query});
    console.log(JSON.stringify({label:endpoint.label,code:error?.code,message:error?.message,size:JSON.stringify(data).length,
      firstKeys:Object.keys((Array.isArray(data)?data[0]:data)??{})}));
  }
  process.exit(0);
}
if (profile==='cash-sustained') {
  const [workers,seconds]=(planned??'20,60').split(',').map(Number);
  assert.ok(Number.isInteger(workers)&&workers>=1&&workers<=50&&Number.isInteger(seconds)&&seconds>=30&&seconds<=300);
  assert.ok(a.container.startsWith('supabase_db_icon-v258'));
  const endpoint=options.find(({label})=>label==='caixa');
  const sessions=[];
  for(const account of ['owner','cashier']) sessions.push({owner:await session(a,account)});
  const sessionIds=sessions.map(({owner})=>JSON.parse(Buffer.from(owner.access_token.split('.')[1],'base64url')).session_id);
  assert.equal(new Set(sessionIds).size,sessions.length);
  for(const auth of sessions) assert.equal((await request(a,endpoint,auth,a.origin,15000)).status,200);
  resources();
  const started=performance.now();
  const deadline=started+seconds*1000;
  const results=[];
  await Promise.all(Array.from({length:workers},async (_,i)=>{
    while(performance.now()<deadline) results.push(await request(a,endpoint,sessions[i%sessions.length],a.origin,15000));
  }));
  const duration=(performance.now()-started)/1000;
  const successful=results.filter((result)=>result.status===result.expected);
  console.log(JSON.stringify({profile,workers,seconds,sessions:sessions.length,duration,
    ...metrics(results,duration),successfulP95:successful.length?metrics(successful,duration).p95:null}));
} else if (profile==='cash-parity') {
  const bank=sql(a,"select id from booking.finance_catalog where code='bank'");
  const endpoint='/api/admin/financeiro';
  const cases=[{}, {from:saturday,to:today}, {from:saturday,to:today,account:bank},
    {from:saturday,to:today,page:1}, {from:today,to:today}, {from:'2026-03-01',to:'2026-03-31'}];
  for (const query of cases) {
    const token=tokens.owner;
    const response=await fetch(a.origin+endpoint,{method:'POST',signal:AbortSignal.timeout(15000),headers:{
      Origin:a.origin,'Content-Type':'application/json',Cookie:'icon_admin_access='+token.access_token+'; icon_admin_refresh='+token.refresh_token,
    },body:JSON.stringify(read('cash',query))});
    assert.equal(response.status,200);
    console.log(createHash('sha256').update(await response.text()).digest('hex'));
  }
} else if (profile==='import') {
  registerHooks({resolve(specifier,context,next) {
    return next(specifier==='./controller'&&context.parentURL?.endsWith('/controller-statement.ts')?'./controller.ts':specifier,context);
  }});
  const {parseControllerStatement}=await import('../../src/lib/admin/controller-statement.ts');
  const bank=sql(a,"select id from booking.finance_catalog where code='bank'");
  const tag='V255-'+randomUUID().slice(0,8);
  for (const format of ['csv','ofx']) {
    const text=(count)=>{
      const rows=Array.from({length:count},(_,n)=>{
        const ref=tag+'-'+format+'-'+n;
        return format==='csv'?today+';1,01;'+ref:
          '<STMTTRN><DTPOSTED>'+today.replaceAll('-','')+'<TRNAMT>1.01<FITID>'+ref+'</STMTTRN>';
      });
      return format==='csv'?'data;valor;referencia\n'+rows.join('\n'):'<OFX>'+rows.join('')+'</OFX>';
    };
    const begin=performance.now();
    const rows=parseControllerStatement(text(495),format);
    const parseMs=performance.now()-begin;
    assert.equal(rows.length,495);
    assert.equal(rows.reduce((acc,n)=>acc+n.amount,0),49995);
    assert.throws(()=>parseControllerStatement(text(501),format),/500/);
    const command={op:'import',account:bank,rows};
    const key=randomUUID();
    const endpoint=end(format,'/api/admin/controladoria',{action:'write',key,command});
    const results=await Promise.all([request(a,endpoint),request(a,endpoint)]);
    assert.ok(results.every(r=>r.status===200));
    const unsafeRepeat=await request(a,{...endpoint,body:{...endpoint.body,key:randomUUID()},expected:409});
    assert.equal(unsafeRepeat.status,409);
    console.log(JSON.stringify({format,rows:rows.length,cents:49995,parseMs,requests:results,duplicate:unsafeRepeat.status}));
  }
} else if (profile==='closed') {
  await sample('build-controlada',[
    ...publicPaths.slice(0,2),{...end('admin-fechado','/admin/login'),expected:404},
    {...end('agenda-envio-fechado','/api/agendamento/solicitacoes',{}),expected:503},
  ],1,20,a,{},'http://127.0.0.1:3644');
} else if (profile==='cold') {
  await sample('primeira-passagem',options,1,options.length);
  await sample('aquecimento',options,2,options.length*2);
  await sample('estabilizado',options,2,options.length*3);
} else if (profile==='peer') {
  assert.ok(b);
  await sample('B-referencia',publicPaths,2,24,b,{},b.origin);
  await Promise.all([sample('A-carga-compartilhada',options,15,75),sample('B-sob-carga-de-A',publicPaths,2,24,b,{},b.origin)]);
} else {
  const levels=(planned??'1,5,10,15,25,50').split(',').map(Number);
  assert.ok(levels.every(v=>[1,5,10,15,25,50].includes(v)));
  for (const level of levels) {
    const routes=profile==='cash-only'?options.filter(endpoint=>endpoint.label==='caixa'):options;
    const stat=await sample(profile==='cash-only'?'caixa':'mista',routes,level,Math.max(routes.length*2,level*2,12));
    if (stat.errors>stat.n*.1 || stat.p95>3500) {
      console.log(JSON.stringify({profile,label:'limite',after:level}));
      break;
    }
  }
}
