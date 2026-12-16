import { BudgetsDirectory } from '@/components/admin/Budgets';
import { clinicalId } from '@/lib/admin/clinical';
import { permits } from '@/lib/admin/permissions';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { budgetList,budgetOptions } from '@/lib/admin/treatment';

export const metadata={title:'Orçamentos'};
export default async function BudgetsPage({searchParams}:{searchParams:Promise<{plano?:string;paciente?:string;novo?:string}>}) {
  const {config,token,profile}=await requireAdmin('budgets.read');
  const canWrite=permits(profile,'budgets.write');
  const {plano,paciente,novo}=await searchParams;
  const plan=clinicalId.safeParse(plano);
  const subject=clinicalId.safeParse(paciente).data;
  const db=authClient(config,token);
  const [list,selection]=await Promise.all([
    db.rpc('admin_treatment_query',{p_data:{op:'budgets',subject}}),
    canWrite && plan.success ? db.rpc('admin_treatment_query',{p_data:{op:'budget-options',id:plan.data}}) : null,
  ]);
  const rows=budgetList.safeParse(list.data);
  const options=budgetOptions.safeParse(selection?.data);
  return <BudgetsDirectory key={[subject,plan.data,novo].join(':')} initial={rows.success ? rows.data : null} canWrite={canWrite}
    initialOptions={options.data} subject={subject} openCreate={novo==='1'} canRegister={permits(profile,'patients.write')&&permits(profile,'patients.read')}/>;
}
