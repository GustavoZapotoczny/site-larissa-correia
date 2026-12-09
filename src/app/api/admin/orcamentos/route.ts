import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { authClient, getAccess } from '@/lib/admin/session';
import { permits } from '@/lib/admin/permissions';
import {
  budgetDetail,budgetList,budgetOptions,procedureList,sourceList,treatmentPlan,treatmentPlanList,treatmentRequest,
  type TreatmentCommand,type TreatmentQuery,
} from '@/lib/admin/treatment';

const results={
  catalog:procedureList,sources:sourceList,plans:treatmentPlanList,'commercial-plans':treatmentPlanList,
  plan:treatmentPlan,'budget-options':budgetOptions,budgets:budgetList,budget:budgetDetail,
};
const readGrant={
  sources:'plans.write',plans:'plans.read',plan:'plans.read','commercial-plans':'budgets.read',
  'budget-options':'budgets.read',budgets:'budgets.read',budget:'budgets.read',
} as const satisfies Record<Exclude<TreatmentQuery['op'],'catalog'>,string>;
const writeGrant={
  procedure:'procedures.write','plan-create':'plans.write','plan-item':'plans.write','plan-perform':'plans.write',
  'budget-create':'budgets.write',revise:'budgets.write',replace:'budgets.write',present:'budgets.write',
  accept:'budgets.decide',decline:'budgets.decide',expire:'budgets.write',cancel:'budgets.cancel',
} as const satisfies Record<TreatmentCommand['op'],string>;

function failure(code?:string) {
  switch (code) {
    case '42501': return adminError(403,'Acesso negado.');
    case 'BK009': return adminError(404,'Registro indisponível neste escopo.');
    case 'BK004': case 'BK010': return adminError(409,'A versão ou o vínculo mudou. Atualize a página e revise a operação.');
    case 'BK008': return adminError(422,'A situação atual ou a evolução vinculada impede esta operação.');
    case 'BK022': return adminError(422,'O item está protegido pelo histórico.');
    case 'BK005': return adminError(422,'Confira quantidades, valores, descontos, parcelamento ou os demais campos.');
    default: return adminError(503,'Operação indisponível. Repita com os mesmos dados para recuperar a confirmação.');
  }
}

export async function POST(request:Request) {
  const access=await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind==='login' || access.kind==='expirado') return adminError(401,'Entre novamente.');
  if (access.kind!=='autorizado' || request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))) return failure('42501');
  const input=await readAdminBody(request,treatmentRequest,26000);
  if (!input) return adminError(400,'Confira os campos informados.');
  const db=authClient(access.config,access.token), profile=access.profile;
  if (input.action==='read') {
    const op=input.query.op;
    const allowed=op==='catalog' ? permits(profile,'procedures.write') || permits(profile,'plans.write') : permits(profile,readGrant[op]);
    if (!allowed) return failure('42501');
    const {data,error}=await db.rpc('admin_treatment_query',{p_data:input.query});
    if (error) return failure(error.code);
    const parsed=results[op].safeParse(data);
    return parsed.success ? adminJson(parsed.data) : failure();
  }
  if (!permits(profile,writeGrant[input.command.op])) return failure('42501');
  const {data,error}=await db.rpc('admin_treatment_write',{p_key:input.key,p_data:input.command});
  return error || !data ? failure(error?.code) : adminJson({id:data});
}
