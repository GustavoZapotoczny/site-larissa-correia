import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { inventoryGrant, inventoryRequest, inventoryResults } from '@/lib/admin/inventory';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

function failure(code?:string,message?:string) {
  if (code==='BK008'&&message==='inventory_initial_valuation_required') {
    return adminError(422,'O estoque está zerado. Registre uma entrada com custo documentado antes de aprovar esse ajuste.');
  }
  switch(code){
    case '42501':return adminError(403,'Acesso negado.');
    case 'BK009':return adminError(404,'Material, lote ou atendimento indisponível.');
    case 'BK004':case 'BK010':return adminError(409,'A operação já existe ou o saldo mudou. Confira o histórico.');
    case 'BK018':return adminError(422,'O período financeiro está fechado.');
    case 'BK008':return adminError(422,'Confira saldo, validade, prioridade do lote, situação do pedido ou custo.');
    case 'BK005':return adminError(422,'Confira os dados, a conversão de unidades e as justificativas.');
    default:return adminError(503,'Operação indisponível. Consulte a referência antes de repetir.');
  }
}

export async function POST(request:Request) {
  const access=await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind==='login'||access.kind==='expirado') return adminError(401,'Sua sessão expirou. Entre novamente.');
  if (access.kind==='erro') return adminError(503,'Não foi possível verificar a sessão. Tente novamente.');
  if (access.kind!=='autorizado'||request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))||!permits(access.profile,'inventory.read')) return failure('42501');
  const input=await readAdminBody(request,inventoryRequest,36000);
  if (!input) return adminError(400,'Confira os dados enviados.');
  const db=authClient(access.config,access.token);
  if (input.action==='write') {
    if (!permits(access.profile,inventoryGrant(input.command))
      || (input.command.op==='move'&&input.command.kind==='purchase'&&!permits(access.profile,'inventory.purchase'))
      || ((input.command.op==='payable'||input.command.op==='quick-purchase')&&(!permits(access.profile,'finance.read')||!permits(access.profile,'finance.create')))
      || (input.command.op==='quick-purchase'&&(!permits(access.profile,'inventory.purchase')||!permits(access.profile,'inventory.receive')))) return failure('42501');
    const {data,error}=await db.rpc('admin_inventory_write',{p_key:input.key,p_data:input.command});
    const parsed=inventoryResults.write.safeParse(data);
    return error||!parsed.success ? failure(error?.code,error?.message) : adminJson(parsed.data);
  }
  const op=input.query.op, p=access.profile;
  if ((op==='orders'&&!(['inventory.purchase','inventory.receive','inventory.payable'] as const).some((grant)=>permits(p,grant)))
    || (op==='counts'&&!permits(p,'inventory.adjust'))
    || (op==='templates'&&!permits(p,'inventory.manage')&&!permits(p,'inventory.consume'))) return failure('42501');
  const {data,error}=await db.rpc('admin_inventory_query',{p_data:input.query});
  if (error) return failure(error.code);
  const parsed=inventoryResults[op].safeParse(data);
  return parsed.success ? adminJson(parsed.data) : failure();
}
