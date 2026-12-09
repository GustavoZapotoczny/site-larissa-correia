import { DocumentsDirectory } from '@/components/admin/Documents';
import { clinicalId } from '@/lib/admin/clinical';
import { documentRows } from '@/lib/admin/documents';
import { requireDocuments } from '@/lib/admin/document-access';
import { authClient } from '@/lib/admin/session';

export const metadata={title:'Documentos Clínicos'};
export default async function DocumentsPage({searchParams}:{searchParams:Promise<{atendimento?:string}>}) {
  const access=await requireDocuments();
  const query=clinicalId.safeParse((await searchParams).atendimento);
  const {data}=await authClient(access.config,access.token).rpc('admin_documents_list',{p_filters:{}});
  const rows=documentRows.safeParse(data);
  return <DocumentsDirectory initial={rows.success ? rows.data : null} scope={access.scope} lineage={query.data}/>;
}
