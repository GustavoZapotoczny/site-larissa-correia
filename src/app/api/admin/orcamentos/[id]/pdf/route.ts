import { clinicalId } from '@/lib/admin/clinical';
import { logPdfFailure, makeIconPdf } from '@/lib/admin/document-pdf';
import { adminError } from '@/lib/admin/http';
import { permits } from '@/lib/admin/permissions';
import { authClient,getAccess } from '@/lib/admin/session';
import { budgetDetail,budgetSections,budgetStates } from '@/lib/admin/treatment';

export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  const access=await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind!=='autorizado' || !permits(access.profile,'budgets.read') || request.headers.get('sec-fetch-site')==='cross-site') {
    return adminError(403,'Acesso negado.');
  }
  const id=clinicalId.safeParse((await params).id);
  const search=new URL(request.url).searchParams;
  const version=search.get('versao');
  if (!id.success || (version && !/^[1-9]\d{0,8}$/.test(version))) return adminError(404,'Proposta indisponível.');
  const {data,error}=await authClient(access.config,access.token).rpc('admin_treatment_query',{
    p_data:{op:'pdf',id:id.data,...(version ? {version:Number(version)} : {})},
  });
  if (error?.code==='BK009' || error?.code==='42501') return adminError(404,'Proposta indisponível.');
  const detail=budgetDetail.safeParse(data);
  if (!detail.success) return adminError(503,'Proposta indisponível.');
  const budget=detail.data;
  const stamp=(budget.supersededBy ? 'Substituído' : budget.current==='cancelled' ? 'Cancelado'
    : budget.current==='expired' ? 'Expirado' : budgetStates[budget.status]).toLocaleUpperCase('pt-BR');
  try {
    const pdf=await makeIconPdf({title:'Proposta comercial',stamp,version:budget.version,sections:budgetSections(budget,true)});
    return new Response(Uint8Array.from(pdf),{headers:{
      'Content-Type':'application/pdf','Content-Disposition':(search.get('modo')==='imprimir' ? 'inline' : 'attachment')+'; filename="ICON-proposta-ficticia.pdf"',
      'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    }});
  } catch (error) {
    logPdfFailure('budget',error);
    return adminError(503,'PDF indisponível no momento.');
  }
}
