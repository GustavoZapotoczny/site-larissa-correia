import { ReceptionPro } from '@/components/admin/ReceptionPro';
import { ReceptionWorkspace } from '@/components/admin/ReceptionWorkspace';
import { operationalScope } from '@/lib/admin/operational-scope';
import { requireAdmin } from '@/lib/admin/session';
import { hojePaulista } from '@/lib/agendamento/calendar';

export const metadata = { title: 'Reception Pro' };
export default async function ReceptionPage() {
  const {profile,user}=await requireAdmin('reception.read');
  return <ReceptionWorkspace profile={profile}><ReceptionPro today={hojePaulista()} profile={profile}
    scope={operationalScope(user.id)}/></ReceptionWorkspace>;
}
