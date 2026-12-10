import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { authClient, requireAdmin } from '@/lib/admin/session';
import { crmResults } from '@/lib/admin/crm';
import { CrmWorkspace } from '@/components/admin/Crm';

export default async function Page({params}:{params:Promise<{id:string}>}){
  const {profile,config,token}=await requireAdmin('crm.read');
  const {id}=await params;
  if(!z.uuid().safeParse(id).success)notFound();
  const {data,error}=await authClient(config,token).rpc('admin_crm_query',{p_data:{op:'opportunity',id}});
  if(error?.code==='42501')redirect('/admin/acesso-negado');
  if(error?.code==='BK009')notFound();
  return <CrmWorkspace profile={profile} screen="opportunity" initial={crmResults.opportunity.safeParse(data).data} opportunityId={id}/>;
}
