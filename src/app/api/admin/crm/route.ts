import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { crmGrant, crmRequest, crmResults } from '@/lib/admin/crm';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

function failure(code?:string){
  switch(code){
    case '42501':return adminError(403,'Acesso negado.');
    case 'BK009':return adminError(404,'Registro ou vínculo indisponível.');
    case 'BK004':return adminError(409,'Já existe um registro compatível ou um vínculo está em uso. Confira as possíveis duplicidades.');
    case 'BK010':return adminError(409,'O registro foi atualizado. Recarregue e confira o histórico.');
    case 'BK008':return adminError(422,'Confira a etapa, os eventos da Agenda ou do orçamento e a autorização de contato.');
    case 'BK005':return adminError(422,'Confira os campos informados.');
    default:return adminError(503,'Operação indisponível. Consulte a referência antes de tentar novamente.');
  }
}

export async function POST(request:Request){
  const access=await getAccess();
  if(access.kind==='fechado')return adminError(404,'Área indisponível.');
  if(access.kind==='login'||access.kind==='expirado')return adminError(401,'Entre novamente.');
  if(access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))||!permits(access.profile,'crm.read'))return failure('42501');
  const input=await readAdminBody(request,crmRequest,14000);
  if(!input)return adminError(400,'Confira os dados enviados.');
  const client=authClient(access.config,access.token);
  if(input.action==='write'){
    const command=input.command;
    if(!permits(access.profile,crmGrant(command))||('estimate' in command&&!permits(access.profile,'crm.values'))
      || (command.op==='identity'&&!permits(access.profile,'patients.link')))return failure('42501');
    const {data,error}=await client.rpc('admin_crm_write',{p_key:input.key,p_data:command});
    const result=crmResults.write.safeParse(data);
    return error||!result.success?failure(error?.code):adminJson(result.data);
  }
  const {query}=input;
  if((query.op==='campaigns'||query.op==='preview')&&!permits(access.profile,'crm.campaign'))return failure('42501');
  const {data,error}=await client.rpc('admin_crm_query',{p_data:query});
  if(error)return failure(error.code);
  const result=crmResults[query.op].safeParse(data);
  return result.success?adminJson(result.data):failure();
}
