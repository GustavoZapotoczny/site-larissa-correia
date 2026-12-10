import { randomUUID } from 'node:crypto';
import { adminError,adminJson,readAdminBody } from '@/lib/admin/http';
import { authClient,getAccess } from '@/lib/admin/session';
import { history,options,request,reservation } from '@/lib/intelligence/contract';
import { parseQuestion } from '@/lib/intelligence/language';
import { interpret,localDemonstration,safeContext } from '@/lib/intelligence/provider';

function fail(code?:string){
  if(code==='42501')return adminError(403,'Acesso indisponível para esta fonte.');
  if(code==='BK023')return adminError(429,'Limite de consumo ou consultas simultâneas atingido.');
  if(code==='BK005')return adminError(422,'Confira o tema, o período ou os limites informados.');
  if(code==='BK008')return adminError(409,'O Copilot está desativado para esta clínica.');
  if(code==='BK004')return adminError(409,'A consulta já foi registrada.');
  return adminError(503,'Consulta indisponível no momento.');
}

export async function POST(http:Request){
  const access=await getAccess();
  if(access.kind==='fechado')return adminError(404,'Área indisponível.');
  if(access.kind==='login'||access.kind==='expirado')return adminError(401,'Entre novamente.');
  if(access.kind!=='autorizado'||http.headers.get('origin')!==access.config.origin
    ||![null,'same-origin'].includes(http.headers.get('sec-fetch-site'))||new URL(http.url).search)return fail('42501');
  const payload=await readAdminBody(http,request,5000);
  if(!payload)return adminError(400,'Confira os campos informados.');
  const db=authClient(access.config,access.token);
  if(payload.action==='history'||payload.action==='options'){
    const {data,error}=await db.rpc('intelligence_read',{p_op:payload.action});
    const parsed=(payload.action==='history'?history:options).safeParse(data);
    return error||!parsed.success?fail(error?.code):adminJson(parsed.data);
  }
  if(payload.action==='delete'){
    const {data,error}=await db.rpc('intelligence_delete',{p_id:payload.id});
    return error?fail(error.code):adminJson({removed:data});
  }
  if(payload.action==='manage'){
    const {data,error}=await db.rpc('intelligence_manage',{p_data:payload.policy});
    return error||data!==true?fail(error?.code):adminJson({saved:true});
  }

  let previous;
  if(payload.previous){
    const {data,error}=await db.rpc('intelligence_read',{p_op:'history'});
    const parsed=history.safeParse(data);
    if(error||!parsed.success)return fail(error?.code);
    previous=parsed.data.find((item)=>item.id===payload.previous)?.query;
    if(!previous)return adminError(404,'Consulta anterior indisponível.');
  }
  const query=parseQuestion(payload.question,previous);
  if(!query)return adminError(422,'Use um tema gerencial do catálogo e um período. Exemplos: receita deste mês ou ocupação do trimestre.');
  const {data,error}=await db.rpc('intelligence_start',{p_id:randomUUID(),p_query:query});
  const held=reservation.safeParse(data);
  if(error||!held.success)return fail(error?.code);
  const {id,facts,timeout}=held.data;
  const outcome=await interpret(localDemonstration,safeContext(facts,query),timeout);
  const finished=await db.rpc('intelligence_finish',{p_id:id,p_state:outcome.state});
  if(finished.error||finished.data!==true)return fail(finished.error?.code);
  return adminJson({id,query,facts,state:outcome.state,decision:outcome.result});
}
