import { z } from 'zod';
import { adminError,adminJson,readAdminBody } from '@/lib/admin/http';
import { authClient } from '@/lib/admin/session';
import { code,uuid } from '@/lib/portal/contracts';
import { allowRequest,clearTokens,patientAccess,patientConfig,permitLogin,readGate,saveTokens,tokens } from '@/lib/portal/server';

const login=z.strictObject({email:z.email().trim().toLowerCase().max(254),password:z.string().min(1).max(256)});
const verify=z.strictObject({factor:uuid,code:z.string().regex(/^\d{6}$/)});
const invite=z.strictObject({code});
const denied=()=>adminError(401,'Credenciais inválidas ou acesso indisponível.');
const unavailable=()=>adminError(503,'O portal está temporariamente indisponível.');
const tooMany=()=>adminError(429,'Aguarde alguns minutos antes de tentar novamente.');
export const dynamic='force-dynamic';

export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
  const config=patientConfig();
  if(!config||request.headers.get('host')!==config.host)return adminError(404,'Área indisponível.');
  if(!allowRequest(request,config))return adminError(403,'Origem inválida.');
  try{
    const {action}=await params;
    const client=authClient(config);
    if(action==='recovery')return adminJson({message:'A recuperação de acesso é feita pela clínica após validação da identidade.'});
    if(action==='login'){
      const data=await readAdminBody(request,login);
      if(!data)return denied();
      if(!await permitLogin(config,data.email))return tooMany();
      const {data:{session},error}=await client.auth.signInWithPassword(data);
      if(error||!session)return error?.status===429?tooMany():((error?.status??400)>=500?unavailable():denied());
      const gate=await readGate(config,session.access_token);
      if(gate!=='mfa'){
        await client.auth.signOut({scope:'local'});
        return denied();
      }
      await saveTokens(config,session,false);
      return adminJson({next:'/portal/seguranca'});
    }
    if(action==='logout'||action==='logout-all'){
      try{
        const pair=await tokens();
        if(!pair.access_token)return adminJson({next:'/portal/entrar'});
        const db=authClient(config,pair.access_token);
        const {data,error}=await db.rpc('portal_session',{p_action:action});
        if(error)return unavailable();
        if(action==='logout-all'&&!data)return denied();
        if(data)await db.auth.admin.signOut(pair.access_token,action==='logout-all'?'global':'local').catch(()=>undefined);
        return adminJson({next:'/portal/entrar'});
      }finally{await clearTokens(config);}
    }

    const access=await patientAccess();
    if(access.kind==='unavailable')return unavailable();
    if(action==='claim'){
      if(access.kind!=='invite')return denied();
      const payload=await readAdminBody(request,invite);
      if(!payload)return denied();
      const {data,error}=await authClient(config,access.token).rpc('portal_claim',{p_code:payload.code});
      return error?unavailable():data?adminJson({next:'/portal'}):denied();
    }
    if(action!=='enroll'&&action!=='verify')return adminError(404,'Área indisponível.');
    if(access.kind!=='mfa')return denied();
    const {error:sessionError}=await client.auth.setSession(await tokens());
    if(sessionError)return denied();
    if(action==='enroll'){
      const factors=access.user.factors??[];
      if(factors.some((factor)=>factor.status==='verified'))return adminError(409,'Use o autenticador já configurado.');
      for(const factor of factors.filter((f)=>f.status==='unverified'&&f.friendly_name==='ICON Patient')){
        if((await client.auth.mfa.unenroll({factorId:factor.id})).error)return unavailable();
      }
      const {data,error}=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'ICON Patient',issuer:'ICON Smile Clinic'});
      if(error||!data)return error?.status===429?tooMany():unavailable();
      const image=data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/,'');
      return adminJson({factor:data.id,qr:'data:image/svg+xml;base64,'+Buffer.from(image).toString('base64'),secret:data.totp.secret});
    }
    const payload=await readAdminBody(request,verify);
    if(!payload||!access.user.factors?.some((factor)=>factor.factor_type==='totp'&&factor.id===payload.factor))return denied();
    const {data,error}=await client.auth.mfa.challengeAndVerify({factorId:payload.factor,code:payload.code});
    if(error||!data)return error?.status===429?tooMany():adminError(422,'Código inválido ou expirado.');
    const gate=await readGate(config,data.access_token);
    if(gate!=='authorized'&&gate!=='invite'){await clearTokens(config);return denied();}
    const audit=await authClient(config,data.access_token).rpc('portal_session',{p_action:'verify'});
    if(audit.error||!audit.data){await clearTokens(config);return unavailable();}
    await saveTokens(config,data,true);
    return adminJson({next:gate==='authorized'?'/portal':'/portal/convite'});
  }catch{return unavailable();}
}
