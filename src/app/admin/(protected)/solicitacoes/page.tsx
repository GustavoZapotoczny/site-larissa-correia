import { RequestsCenter } from '@/components/admin/RequestsCenter';
import { operationalScope } from '@/lib/admin/operational-scope';
import { requireAdmin } from '@/lib/admin/session';
import { hojePaulista } from '@/lib/agendamento/calendar';

export const metadata = { title: 'Central de Solicitações' };
export default async function RequestsPage() {
  const {profile,user}=await requireAdmin('requests.read');
  return <RequestsCenter today={hojePaulista()} profile={profile} scope={operationalScope(user.id)}/>;
}
