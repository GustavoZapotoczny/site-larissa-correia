import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlanWorkspace } from '@/components/admin/TreatmentPlans';
import { AdminNotice } from '@/components/admin/Primitives';
import { clinicalId } from '@/lib/admin/clinical';
import { permits } from '@/lib/admin/permissions';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { procedureList,treatmentPlan } from '@/lib/admin/treatment';

export const metadata={title:'Plano de tratamento'};
export default async function PlanPage({params}:{params:Promise<{id:string}>}) {
  const {config,token,profile}=await requireAdmin('plans.read');
  const id=clinicalId.safeParse((await params).id);
  if (!id.success) notFound();
  const db=authClient(config,token);
  const write=permits(profile,'plans.write');
  const [plan,catalog]=await Promise.all([
    db.rpc('admin_treatment_query',{p_data:{op:'plan',id:id.data}}),
    write ? db.rpc('admin_treatment_query',{p_data:{op:'catalog'}}) : null,
  ]);
  if (plan.error?.code==='BK009' || plan.error?.code==='42501') notFound();
  const data=treatmentPlan.safeParse(plan.data);
  const procedures=procedureList.safeParse(catalog?.data);
  if (!data.success) return <AdminNotice kind="error">Plano indisponível.</AdminNotice>;
  return <>
    {permits(profile,'lab.request')&&<Link className="adm-inline-link" href={'/admin/laboratorio?plano='+id.data}>Ordens laboratoriais do plano</Link>}
    <PlanWorkspace key={data.data.id+':'+data.data.version} plan={data.data} canWrite={write}
    budgetWrite={permits(profile,'budgets.read') && permits(profile,'budgets.write')} procedures={procedures.data ?? []}/>
  </>;
}
