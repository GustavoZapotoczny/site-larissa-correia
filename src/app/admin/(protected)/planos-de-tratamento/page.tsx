import { PlansDirectory } from '@/components/admin/TreatmentPlans';
import { clinicalId } from '@/lib/admin/clinical';
import { permits } from '@/lib/admin/permissions';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { sourceList,treatmentPlanList } from '@/lib/admin/treatment';

export const metadata={title:'Planos de tratamento'};
export default async function PlansPage({searchParams}:{searchParams:Promise<{registro?:string}>}) {
  const {config,token,profile}=await requireAdmin('plans.read');
  const canWrite=permits(profile,'plans.write');
  const source=clinicalId.safeParse((await searchParams).registro);
  const db=authClient(config,token);
  const [plans,record]=await Promise.all([
    db.rpc('admin_treatment_query',{p_data:{op:'plans'}}),
    canWrite && source.success ? db.rpc('admin_treatment_query',{p_data:{op:'sources',id:source.data}}) : null,
  ]);
  const rows=treatmentPlanList.safeParse(plans.data), sources=sourceList.safeParse(record?.data);
  return <PlansDirectory initial={rows.success ? rows.data : null} canWrite={canWrite} source={sources.data?.[0]}/>;
}
