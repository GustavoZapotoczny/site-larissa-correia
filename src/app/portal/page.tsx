import { PortalWorkspace } from '@/components/portal/Workspace';
import { requirePatient } from '@/lib/portal/server';

export default async function Page(){
  await requirePatient();
  return <PortalWorkspace view="inicio"/>;
}
