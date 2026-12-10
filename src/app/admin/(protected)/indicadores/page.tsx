import { BiDashboard } from '@/components/admin/Bi';
import { AdminNotice } from '@/components/admin/Primitives';
import { biOptions } from '@/lib/admin/bi';
import { authClient, requireAdmin } from '@/lib/admin/session';

export default async function Page(){
  const {config,token,profile}=await requireAdmin('bi.read');
  const {data,error}=await authClient(config,token).rpc('admin_bi_query',{p_data:{op:'options'}});
  const parsed=biOptions.safeParse(data);
  if(error||!parsed.success)return <AdminNotice kind="error">A central de indicadores está indisponível.</AdminNotice>;
  return <BiDashboard options={parsed.data} professional={profile.profissionalId}/>;
}
