import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { LabWorkspace } from '@/components/admin/Lab';
import { labResults } from '@/lib/admin/lab';
import { authClient, requireAdmin } from '@/lib/admin/session';

const uuid=z.uuid();
export async function LabPage({screen,id,patient,plan}:{screen:'central'|'partners'|'order';id?:string;patient?:string;plan?:string}){
  const {config,token,profile}=await requireAdmin(screen==='partners'?'lab.manage':'lab.read');
  if(screen==='order'&&!uuid.safeParse(id).success)notFound();
  const scope={patient:uuid.safeParse(patient).data,plan:uuid.safeParse(plan).data};
  const client=authClient(config,token);
  const [options,orders,metrics,order]=await Promise.all([
    client.rpc('admin_lab_query',{p_data:{op:'options',...scope}}),
    screen==='central'?client.rpc('admin_lab_query',{p_data:{op:'orders',...scope}}):null,
    screen==='central'?client.rpc('admin_lab_query',{p_data:{op:'metrics',...scope}}):null,
    screen==='order'?client.rpc('admin_lab_query',{p_data:{op:'order',id}}):null,
  ]);
  if([options.error,orders?.error,order?.error].some((e)=>e?.code==='42501'))redirect('/admin/acesso-negado');
  if([options.error,orders?.error,order?.error].some((e)=>e?.code==='BK009'))notFound();
  return <LabWorkspace screen={screen} profile={profile} patient={scope.patient} plan={scope.plan}
    initialOptions={labResults.options.safeParse(options.data).data??null} initialOrders={labResults.orders.safeParse(orders?.data).data??[]}
    initialMetrics={labResults.metrics.safeParse(metrics?.data).data??null} initialOrder={labResults.order.safeParse(order?.data).data??null}/>;
}
