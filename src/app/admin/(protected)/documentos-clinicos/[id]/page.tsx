import { notFound } from 'next/navigation';
import { DocumentWorkspace } from '@/components/admin/Documents';
import { AdminNotice } from '@/components/admin/Primitives';
import { clinicalId } from '@/lib/admin/clinical';
import { documentDetail } from '@/lib/admin/documents';
import { requireDocuments } from '@/lib/admin/document-access';
import { authClient } from '@/lib/admin/session';

export const metadata={title:'Documento clínico'};
export default async function DocumentPage({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<{versao?:string}>;
}) {
  const access=await requireDocuments();
  const id=clinicalId.safeParse((await params).id);
  const version=(await searchParams).versao;
  if (!id.success || (version && !/^[1-9]\d{0,8}$/.test(version))) notFound();
  const {data,error}=await authClient(access.config,access.token).rpc('admin_document_read',{
    p_id:id.data,...(version ? {p_version:Number(version)} : {}),
  });
  if (error?.code==='BK009' || error?.code==='42501') notFound();
  const detail=documentDetail.safeParse(data);
  if (!detail.success) return <AdminNotice kind="error">Documento indisponível.</AdminNotice>;
  return <DocumentWorkspace key={detail.data.document.id+':'+detail.data.document.version} detail={detail.data}
    scope={access.scope} historical={Boolean(version)}/>;
}
