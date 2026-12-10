import { randomBytes } from 'node:crypto';
import { adminError,adminJson,readAdminBody } from '@/lib/admin/http';
import { permits } from '@/lib/admin/permissions';
import { authClient,getAccess } from '@/lib/admin/session';
import { staffRequest,staffResults } from '@/lib/portal/contracts';
import { allowRequest,patientConfig } from '@/lib/portal/server';

function failure(code?:string){
  if(code==='42501')return adminError(403,'Acesso negado.');
  if(code==='BK009')return adminError(404,'Registro indisponível.');
  if(code==='BK005')return adminError(422,'Confira os campos e a validação informada.');
  if(code==='BK004'||code==='BK008'||code==='BK010'||code==='BK003'||code==='BK002')
    return adminError(409,'Registro, convite ou horário indisponível. Atualize a consulta e confira a origem.');
  return adminError(503,'A operação está temporariamente indisponível.');
}
export async function POST(request:Request){
  const config=patientConfig();
  if(!config||request.headers.get('host')!==config.host)return adminError(404,'Área indisponível.');
  if(!allowRequest(request,config))return failure('42501');
  const access=await getAccess();
  if(access.kind==='login'||access.kind==='expirado')return adminError(401,'Entre novamente.');
  if(access.kind!=='autorizado')return failure('42501');
  const input=await readAdminBody(request,staffRequest,10000);
  if(!input)return adminError(400,'Confira os campos informados.');
  const db=authClient(config,access.token);
  if(input.action==='read'){
    const {query}=input;
    if(query.op==='requests'&&!permits(access.profile,'portal.requests'))return failure('42501');
    if(query.op==='identity'&&!permits(access.profile,'portal.identity'))return failure('42501');
    if(['people','candidates','releases'].includes(query.op)&&!permits(access.profile,'portal.publish'))return failure('42501');
    const {data,error}=await db.rpc('portal_staff_read',{p_data:query});
    const parsed=staffResults[query.op].safeParse(data);
    return error||!parsed.success?failure(error?.code):adminJson(parsed.data);
  }
  const command=input.command;
  const grant=command.op==='decide'?'portal.requests':command.op==='retract'||command.op==='publish'?'portal.publish':'portal.identity';
  if(!permits(access.profile,grant))return failure('42501');
  const invitation=command.op==='issue'?randomBytes(32).toString('hex'):undefined;
  const {data,error}=await db.rpc('portal_staff_write',{p_key:input.key,p_data:{...command,...(invitation?{code:invitation}:{})}});
  const parsed=staffResults.write.safeParse(data);
  return error||!parsed.success?failure(error?.code):adminJson({...parsed.data,...(invitation?{invitation}:{})});
}
