import { adminError } from '@/lib/admin/http';
import { clinicalId } from '@/lib/admin/clinical';
import { documentScope } from '@/lib/admin/document-access';
import { documentDetail } from '@/lib/admin/documents';
import { logPdfFailure, makeDocumentPdf, makeReceiptPdf } from '@/lib/admin/document-pdf';
import { authClient, getAccess } from '@/lib/admin/session';

export const runtime = 'nodejs';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  const access = await getAccess();
  if (access.kind==='fechado') return adminError(404,'Área indisponível.');
  if (access.kind!=='autorizado' || request.headers.get('sec-fetch-site')==='cross-site') return adminError(403,'Acesso negado.');
  const scope=documentScope(access.profile);
  if (!scope.clinical && !scope.attendance) return adminError(403,'Acesso negado.');
  const query=new URL(request.url).searchParams;
  const version=query.get('versao');
  const id=clinicalId.safeParse((await params).id);
  if (!id.success || (version && !/^[1-9]\d{0,8}$/.test(version))) return adminError(404,'Documento indisponível.');
  const {data,error}=await authClient(access.config,access.token).rpc('admin_document_read',{
    p_id:id.data,p_pdf:true,...(version ? {p_version:Number(version)} : {}),
  });
  if (error?.code==='42501' || error?.code==='BK009') return adminError(404,'Documento indisponível.');
  const detail=documentDetail.safeParse(data);
  if (!detail.success) return adminError(503,'Documento indisponível.');
  const receipt=query.get('comprovante')==='1';
  const doc=detail.data.document;
  if(receipt&&(!scope.write||!scope.clinical||doc.kind!=='prescription'||doc.state!=='final'||!('category' in doc.content)
    ||detail.data.current!=='final'||detail.data.substituted))return adminError(403,'Comprovante indisponível.');
  try {
    const pdf=await (receipt?makeReceiptPdf(detail.data):makeDocumentPdf(detail.data));
    return new Response(Uint8Array.from(pdf),{headers:{
      'Content-Type':'application/pdf','Content-Disposition':(query.get('modo')==='imprimir' ? 'inline' : 'attachment')+'; filename="ICON-'+(receipt?'comprovante':'documento')+'-ficticio.pdf"',
      'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    }});
  } catch (error) {
    logPdfFailure('clinical',error);
    return adminError(503,'PDF indisponível no momento.');
  }
}
