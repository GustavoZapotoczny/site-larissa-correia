import { DocumentsDirectory } from '@/components/admin/Documents';
import { clinicalId } from '@/lib/admin/clinical';
import { documentEncounters, documentKind, documentRows } from '@/lib/admin/documents';
import { requireDocuments } from '@/lib/admin/document-access';
import { authClient } from '@/lib/admin/session';

export const metadata={title:'Documentos Clínicos'};
export default async function DocumentsPage({searchParams}:{searchParams:Promise<{atendimento?:string;tipo?:string}>}) {
  const access=await requireDocuments();
  const {atendimento,tipo}=await searchParams;
  const query=clinicalId.safeParse(atendimento);
  const candidate=documentKind.safeParse(tipo).data;
  const kind=candidate&&(candidate==='attendance'?access.scope.attendance:access.scope.clinical)?candidate
    :access.scope.attendance?'attendance':'prescription';
  const db=authClient(access.config,access.token);
  const [{data},encounters]=await Promise.all([
    db.rpc('admin_documents_list',{p_filters:{}}),
    access.scope.write&&query.data?db.rpc('admin_documents_encounters',{p_kind:kind,p_lineage:query.data,p_query:''}):null,
  ]);
  const rows=documentRows.safeParse(data);
  return <DocumentsDirectory key={[query.data,kind].join(':')} initial={rows.success ? rows.data : null}
    scope={access.scope} lineage={query.data} initialKind={kind} initialEncounters={documentEncounters.safeParse(encounters?.data).data}/>;
}
