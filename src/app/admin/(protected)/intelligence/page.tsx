import { redirect } from 'next/navigation';
import { Intelligence } from '@/components/admin/Intelligence';
import { AdminNotice } from '@/components/admin/Primitives';
import { authClient,requireAdmin } from '@/lib/admin/session';
import { options } from '@/lib/intelligence/contract';

export default async function Page(){
  const {config,token}=await requireAdmin('intelligence.read');
  const {data,error}=await authClient(config,token).rpc('intelligence_read',{p_op:'options'});
  if(error?.code==='42501')redirect('/admin/acesso-negado');
  const parsed=options.safeParse(data);
  if(error||!parsed.success)return <AdminNotice kind="error">O Copilot está indisponível.</AdminNotice>;
  return <Intelligence initial={parsed.data}/>;
}
