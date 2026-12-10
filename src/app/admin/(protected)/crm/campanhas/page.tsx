import { requireAdmin } from '@/lib/admin/session';
import { CrmWorkspace } from '@/components/admin/Crm';

export default async function Page(){
  const {profile}=await requireAdmin('crm.campaign');
  return <CrmWorkspace profile={profile} screen="campaigns"/>;
}
