import { PlansDirectory } from '@/components/admin/TreatmentPlans';
import { clinicalId } from '@/lib/admin/clinical';
import { permits } from '@/lib/admin/permissions';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { sourceList,treatmentPlanList } from '@/lib/admin/treatment';

export const metadata={title:'Planos de tratamento'};
export default async function PlansPage({searchParams}:{searchParams:Promise<{registro?:string;paciente?:string}>}) {
  const {config,token,profile}=await requireAdmin('plans.read');
  const canWrite=permits(profile,'plans.write');
  const {registro,paciente}=await searchParams;
  const source=clinicalId.safeParse(registro);
  const subject=clinicalId.safeParse(paciente).data;
  const db=authClient(config,token);
  const [plans,record]=await Promise.all([
    db.rpc('admin_treatment_query',{p_data:{op:'plans',subject}}),
    canWrite && source.success ? db.rpc('admin_treatment_query',{p_data:{op:'sources',id:source.data}}) : null,
  ]);
  const rows=treatmentPlanList.safeParse(plans.data), sources=sourceList.safeParse(record?.data);
  return <PlansDirectory key={subject} initial={rows.success ? rows.data : null} canWrite={canWrite} source={sources.data?.[0]} subject={subject}/>;
}
