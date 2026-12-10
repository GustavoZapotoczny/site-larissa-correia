import { adminError,adminJson,readAdminBody } from '@/lib/admin/http';
import { makeIconPdf } from '@/lib/admin/document-pdf';
import { authClient } from '@/lib/admin/session';
import { brl,formatDate,formatMoment,patientRequest,patientResults } from '@/lib/portal/contracts';
import { allowRequest,patientAccess,patientConfig } from '@/lib/portal/server';

function failure(code?:string){
  if(code==='42501')return adminError(403,'Acesso indisponível.');
  if(code==='BK023')return adminError(429,'Aguarde antes de registrar outra solicitação.');
  if(code==='BK009')return adminError(404,'Registro indisponível.');
  if(code==='BK005')return adminError(422,'Confira os campos informados.');
  if(code==='BK004')return adminError(409,'Já existe uma solicitação ou referência compatível.');
  if(code==='BK008')return adminError(409,'O horário ou o registro mudou. Consulte as opções atualizadas.');
  return adminError(503,'O portal está temporariamente indisponível.');
}

export async function POST(request:Request){
  const config=patientConfig();
  if(!config||request.headers.get('host')!==config.host)return adminError(404,'Área indisponível.');
  if(!allowRequest(request,config))return adminError(403,'Origem inválida.');
  const access=await patientAccess();
  if(access.kind==='login')return adminError(401,'Entre novamente para continuar.');
  if(access.kind!=='authorized')return failure(access.kind==='unavailable'?undefined:'42501');
  const input=await readAdminBody(request,patientRequest,8000);
  if(!input)return adminError(400,'Confira os campos informados.');
  const db=authClient(config,access.token);
  if(input.action==='write'){
    const {data,error}=await db.rpc('portal_write',{p_key:input.key,p_data:input.command});
    const parsed=patientResults.write.safeParse(data);
    return error||!parsed.success?failure(error?.code):adminJson(parsed.data);
  }
  const query=input.action==='file'?{op:'file' as const,id:input.id}:input.query;
  const {data,error}=await db.rpc('portal_read',{p_data:query});
  if(error)return failure(error.code);
  if(query.op!=='file'){
    const parsed=patientResults[query.op].safeParse(data);
    return parsed.success?adminJson(parsed.data):failure();
  }
  const parsed=patientResults.file.safeParse(data);
  if(!parsed.success)return failure();
  const file=parsed.data;
  const f=file.facts;
  const fields=[['Emissão',formatDate(file.issued)]];
  if(f.patient)fields.push(['Paciente',f.patient]);
  if(f.professional)fields.push(['Profissional',f.professional]);
  if(f.visitDate)fields.push(['Data do atendimento',formatDate(f.visitDate)]);
  if(f.arrival&&f.departure)fields.push(['Chegada',formatMoment(f.arrival)],['Saída',formatMoment(f.departure)]);
  if(f.amount)fields.push(['Valor',brl(f.amount)]);
  if(file.content.leave)fields.push(['Período informado',file.content.leave]);
  for(const m of file.content.medications??[]){
    fields.push(['Item prescrito',[m.name,m.strength,m.presentation,m.instructions,m.route,m.duration,m.quantity].join(' · ')]);
  }
  try{
    const pdf=await makeIconPdf({title:file.title,stamp:'Documento fictício do Portal do Paciente',version:file.version,
      sections:[{title:'Informações autorizadas',fields}]});
    return new Response(new Uint8Array(pdf),{headers:{'Cache-Control':'private, no-store','Content-Type':'application/pdf',
      'X-Content-Type-Options':'nosniff','Content-Disposition':'attachment; filename="icon-portal.pdf"'}});
  }catch{return failure();}
}
