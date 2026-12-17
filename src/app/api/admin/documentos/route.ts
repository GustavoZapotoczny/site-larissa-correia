import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { documentScope } from '@/lib/admin/document-access';
import { documentEncounters, documentRequest, documentRows } from '@/lib/admin/documents';
import { authClient, getAccess } from '@/lib/admin/session';

export async function POST(request:Request) {
  const access = await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind==='login' || access.kind==='expirado') return adminError(401,'Entre novamente.');
  if (access.kind!=='autorizado' || request.headers.get('origin')!==access.config.origin
    || ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))) return adminError(403,'Acesso negado.');
  const scope = documentScope(access.profile);
  if (!scope.clinical && !scope.attendance) return adminError(403,'Acesso negado.');
  const input = await readAdminBody(request,documentRequest,50000);
  if (!input) return adminError(400,'Confira os campos do documento.');
  const db = authClient(access.config,access.token);
  if(input.action==='pharma'){
    if(!scope.clinical||!scope.write)return adminError(403,'Acesso negado.');
    const {data,error}=await db.rpc('admin_pharma',{p_data:input.data});
    if(error?.code==='42501'||error?.code==='BK009')return adminError(403,'Operação fora do seu escopo.');
    if(error?.code==='BK010'||error?.code==='BK004')return adminError(409,'Revisão desatualizada ou apresentação duplicada. Confira a fila.');
    if(error?.code==='BK023')return adminError(422,'Apresentação bloqueada. Confira aprovação, versão e categoria.');
    if(error?.code==='BK005'||error?.code==='BK022')return adminError(422,'Confira os dados e a versão selecionada.');
    if(error||!data||typeof data!=='object'||Array.isArray(data))return adminError(503,'ICON Pharma indisponível. Confira a instalação da versão 40.');
    if(['list','star','review','form'].includes(input.data.op)){
      const {default:catalog}=await import('@/lib/admin/pharma-ufjf.json');
      return adminJson({...data,...(input.data.op==='list'?{catalog}:{})});
    }
    return adminJson(data);
  }
  if(input.action==='rx'){
    if(!scope.clinical||!scope.write)return adminError(403,'Acesso negado.');
    const {data,error}=await db.rpc('admin_rx',{p_data:input.data});
    if(error?.code==='42501')return adminError(403,'Acesso negado.');
    if(error?.code==='BK010'||error?.code==='BK004')return adminError(409,'Modelo alterado. Reabra a biblioteca.');
    if(error?.code==='BK023')return adminError(422,'Apresentação bloqueada. Confira aprovação, versão e categoria.');
    if(error?.code==='BK005')return adminError(422,'Confira a categoria e os dados dos medicamentos.');
    return !error&&data?adminJson(data):adminError(503,'Dados de prescrição indisponíveis.');
  }
  if (input.action==='list') {
    const {data,error} = await db.rpc('admin_documents_list',{p_filters:input.filters});
    if (error?.code==='42501') return adminError(403,'Acesso negado.');
    const rows = documentRows.safeParse(data);
    return rows.success ? adminJson(rows.data) : adminError(503,'Histórico indisponível.');
  }
  if (input.action==='encounters') {
    if (!scope.write || !(input.kind==='attendance' ? scope.attendance : scope.clinical)) return adminError(403,'Acesso negado.');
    const {data} = await db.rpc('admin_documents_encounters',{p_kind:input.kind,p_query:input.query,
      ...(input.lineage ? {p_lineage:input.lineage} : {})});
    const rows = documentEncounters.safeParse(data);
    return rows.success ? adminJson(rows.data) : adminError(503,'Atendimentos indisponíveis.');
  }
  const operation = input.command.op;
  if (!(operation==='finalize' ? scope.finalize : operation==='cancel' ? scope.cancel : scope.write)) {
    return adminError(403,'Operação não autorizada.');
  }
  const draft='preferences' in input.command && input.command.preferences;
  if(draft&&(!scope.clinical||!('content' in input.command)||!('medications' in input.command.content)))
    return adminError(403,'Operação não autorizada.');
  const {data,error} = draft
    ? await db.rpc('admin_rx',{p_data:{op:'draft',key:input.key,command:input.command}})
    : await db.rpc('admin_document_write',{p_key:input.key,p_data:input.command});
  if (!error && data) return adminJson({id:data});
  switch (error?.code) {
    case '42501': return adminError(403,'Operação não autorizada.');
    case 'BK009': return adminError(404,'Documento, atendimento ou prontuário indisponível no seu escopo.');
    case 'BK010': if(draft)return adminError(409,'O documento ou os dados profissionais mudaram. Reabra a ficha antes de salvar.');
    case 'BK004': return adminError(409,'Os dados mudaram. Atualize a página. Revise o rascunho para incorporar eventuais correções de horários.');
    case 'BK008': return adminError(422,'Os horários efetivos da jornada estão incompletos ou indisponíveis.');
    case 'BK022': return adminError(422,'O documento está protegido. Abra o histórico para verificar a situação.');
    case 'BK023': return adminError(422,'Item sujeito a bloqueio preventivo. Confira a apresentação aprovada, sua validade e a DCB.');
    case 'BK005': return adminError(422,'Confira os campos e os vínculos do documento.');
    default: return adminError(503,'Gravação não confirmada. Tente novamente com os mesmos dados.');
  }
}
