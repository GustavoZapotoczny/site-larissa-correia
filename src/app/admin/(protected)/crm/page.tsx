import { requireAdmin } from '@/lib/admin/session';
import { CrmWorkspace } from '@/components/admin/Crm';

export default async function Page(){
  const {profile}=await requireAdmin('crm.read');
  return <CrmWorkspace profile={profile} screen="pipeline"/>;
}
