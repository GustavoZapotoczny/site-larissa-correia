import 'server-only';
import { createHmac } from 'node:crypto';
import { cookies,headers } from 'next/headers';
import { notFound,redirect } from 'next/navigation';
import { cache } from 'react';
import type { Session,User } from '@supabase/supabase-js';
import { adminConfig,type AdminConfig } from '@/lib/admin/config';
import { authClient } from '@/lib/admin/session';
import { bookingMode } from '@/lib/agendamento/server/config';

const accessName='icon_patient_access';
const refreshName='icon_patient_refresh';

export function patientConfig(){
  if(process.env.PATIENT_TEST_ENABLED!=='true')return null;
  const config = adminConfig();
  return config?.remote ? null : config;
}
export function allowRequest(request:Request,config:AdminConfig){
  return request.headers.get('host')===config.host&&request.headers.get('origin')===config.origin
    && [null,'same-origin'].includes(request.headers.get('sec-fetch-site'))&&!new URL(request.url).search;
}
export async function tokens(){
  const jar=await cookies();
  return {access_token:jar.get(accessName)?.value??'',refresh_token:jar.get(refreshName)?.value??''};
}
export async function saveTokens(config:AdminConfig,session:Pick<Session,'access_token'|'refresh_token'|'expires_in'>,aal2:boolean){
  const jar=await cookies();
  const options={path:'/portal',httpOnly:true,sameSite:'strict' as const,secure:config.secure,maxAge:Math.min(session.expires_in,aal2?1800:900)};
  jar.set(accessName,session.access_token,options);
  jar.set(refreshName,session.refresh_token,options);
}
export async function clearTokens(config:AdminConfig){
  const jar=await cookies();
  const options={path:'/portal',httpOnly:true,sameSite:'strict' as const,secure:config.secure,maxAge:0};
  jar.set(accessName,'',options);jar.set(refreshName,'',options);
}
type Gate='mfa'|'invite'|'authorized';
export async function readGate(config:AdminConfig,token:string):Promise<Gate|null>{
  const {data,error}=await authClient(config,token).rpc('portal_gate',{});
  if(error)throw new Error('portal_gate_unavailable');
  return data==='mfa'||data==='invite'||data==='authorized'?data:null;
}
type Access={kind:'closed'|'login'|'unavailable'}|{kind:Gate;config:AdminConfig;token:string;user:User};
export const patientAccess=cache(async():Promise<Access>=>{
  const config=patientConfig();
  if(!config||(await headers()).get('host')!==config.host)return {kind:'closed'};
  const pair=await tokens();
  if(!pair.access_token||!pair.refresh_token)return {kind:'login'};
  try{
    const {data:{user},error}=await authClient(config).auth.getUser(pair.access_token);
    if(error||!user)return {kind:error&&(error.status??500)>=500?'unavailable':'login'};
    const gate=await readGate(config,pair.access_token);
    return gate?{kind:gate,config,token:pair.access_token,user}:{kind:'login'};
  }catch{return {kind:'unavailable'};}
});
export async function requirePatient(){
  const access=await patientAccess();
  if(access.kind==='authorized')return access;
  if(access.kind==='closed')notFound();
  redirect(access.kind==='mfa'?'/portal/seguranca':access.kind==='invite'?'/portal/convite':'/portal/entrar');
}

export async function permitLogin(config:AdminConfig,identity:string){
  const booking=bookingMode();
  if(booking.kind!=='teste'||booking.config.origin!==config.origin||booking.config.supabaseUrl!==config.url)throw new Error('portal_rate_unavailable');
  const client=authClient({...config,publishable:booking.config.supabaseKey});
  for(const [subject,global] of [['all',true],['login:'+identity,false]] as const){
    const digest=createHmac('sha256',booking.config.hmacSecret).update('portal:'+subject).digest('hex');
    const {data,error}=await client.rpc('portal_rate_limit',{p_digest:digest,p_global:global});
    if(error)throw new Error('portal_rate_unavailable');
    if(data!==true)return false;
  }
  return true;
}
