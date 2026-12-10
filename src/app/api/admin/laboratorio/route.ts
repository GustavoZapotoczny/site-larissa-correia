import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { labGrant, labRequest, labResults } from '@/lib/admin/lab';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

function failure(code?:string){
  switch(code){
    case '42501':return adminError(403,'Acesso negado.');
    case 'BK009':return adminError(404,'Ordem, plano, atendimento ou laboratório indisponível.');
    case 'BK004':case 'BK010':return adminError(409,'A versão mudou ou a operação já foi registrada. Confira o histórico.');
    case 'BK018':return adminError(422,'Período fechado ou operação da Agenda encerrada.');
    case 'BK002':case 'BK003':case 'BK016':return adminError(422,'A Agenda não ofereceu esse horário para o serviço e profissional.');
    case 'BK008':return adminError(422,'Confira a etapa, as divergências pendentes e o saldo disponível.');
    case 'BK005':case '23503':return adminError(422,'Confira os campos e vínculos informados.');
    default:return adminError(503,'Operação indisponível. Confira a referência antes de repetir.');
  }
}
export async function POST(request:Request){
  const access=await getAccess();
  if(access.kind==='fechado')return adminError(404,'Área indisponível.');
  if(access.kind==='login'||access.kind==='expirado')return adminError(401,'Entre novamente.');
  if(access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))||!permits(access.profile,'lab.read'))return failure('42501');
  const input=await readAdminBody(request,labRequest,18000);
  if(!input)return adminError(400,'Confira os dados enviados.');
  const db=authClient(access.config,access.token),p=access.profile;
  if(input.action==='write'){
    const grant=labGrant(input.command);
    if((grant&&!permits(p,grant))
      || (input.command.op==='schedule'&&!permits(p,'agenda.create'))
      || (input.command.op==='payable'&&(!permits(p,'finance.read')||!permits(p,'finance.create')))
      || (input.command.op==='cost'&&(!permits(p,'controller.read')||!permits(p,'controller.classify')))
      || (input.command.op==='consume'&&(!permits(p,'inventory.read')||!permits(p,'inventory.consume'))))return failure('42501');
    const {data,error}=await db.rpc('admin_lab_write',{p_key:input.key,p_data:input.command});
    const parsed=labResults.write.safeParse(data);
    return error||!parsed.success?failure(error?.code):adminJson(parsed.data);
  }
  if(input.query.op==='partner-history'&&!permits(p,'lab.manage'))return failure('42501');
  const {data,error}=await db.rpc('admin_lab_query',{p_data:input.query});
  if(error)return failure(error.code);
  const parsed=labResults[input.query.op].safeParse(data);
  return parsed.success?adminJson(parsed.data):failure();
}
