import { notFound,redirect } from 'next/navigation';
import { PortalStaff } from '@/components/admin/PortalStaff';
import { permits } from '@/lib/admin/permissions';
import { requireAdmin } from '@/lib/admin/session';
import { patientConfig } from '@/lib/portal/server';

export default async function Page(){
  if(!patientConfig())notFound();
  const {profile}=await requireAdmin();
  if(!(['portal.identity','portal.requests','portal.publish'] as const).some((grant)=>permits(profile,grant)))redirect('/admin/acesso-negado');
  return <PortalStaff profile={profile}/>;
}
