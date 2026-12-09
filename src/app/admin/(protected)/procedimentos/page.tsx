import { CatalogWorkspace } from '@/components/admin/TreatmentPlans';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { procedureList } from '@/lib/admin/treatment';

export const metadata={title:'Catálogo de procedimentos'};
export default async function ProceduresPage() {
  const {config,token}=await requireAdmin('procedures.write');
  const {data}=await authClient(config,token).rpc('admin_treatment_query',{p_data:{op:'catalog'}});
  const catalog=procedureList.safeParse(data);
  return <CatalogWorkspace initial={catalog.success ? catalog.data : null}/>;
}
