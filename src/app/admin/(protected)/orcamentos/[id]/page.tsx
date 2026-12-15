import { notFound } from 'next/navigation';
import { BudgetWorkspace } from '@/components/admin/Budgets';
import { AdminNotice } from '@/components/admin/Primitives';
import { clinicalId } from '@/lib/admin/clinical';
import { permits } from '@/lib/admin/permissions';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { budgetDetail } from '@/lib/admin/treatment';

export const metadata={title:'Proposta comercial'};
export default async function BudgetPage({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<{versao?:string}>;
}) {
  const {config,token,profile}=await requireAdmin('budgets.read');
  const id=clinicalId.safeParse((await params).id);
  const version=(await searchParams).versao;
  if (!id.success || (version && !/^[1-9]\d{0,8}$/.test(version))) notFound();
  const {data,error}=await authClient(config,token).rpc('admin_treatment_query',{p_data:{op:'budget',id:id.data,
    ...(version ? {version:Number(version)} : {})}});
  if (error?.code==='BK009' || error?.code==='42501') notFound();
  const budget=budgetDetail.safeParse(data);
  if (!budget.success) return <AdminNotice kind="error">Proposta indisponível.</AdminNotice>;
  return <BudgetWorkspace key={budget.data.id+':'+budget.data.version} detail={budget.data} historical={Boolean(version)}
    write={permits(profile,'budgets.write')} decide={permits(profile,'budgets.decide')} cancel={permits(profile,'budgets.cancel')}
    finance={permits(profile,'finance.read') && permits(profile,'finance.create')}/>;
}
