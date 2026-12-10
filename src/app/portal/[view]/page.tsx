import { notFound,redirect } from 'next/navigation';
import { PortalAuth } from '@/components/portal/Auth';
import { PortalWorkspace } from '@/components/portal/Workspace';
import { views } from '@/lib/portal/contracts';
import { patientAccess,requirePatient } from '@/lib/portal/server';

export default async function Page({params}:{params:Promise<{view:string}>}){
  const {view}=await params;
  if(view==='entrar'||view==='seguranca'||view==='convite'||view==='recuperar'){
    const access=await patientAccess();
    if(access.kind==='closed')notFound();
    if(access.kind==='authorized')redirect(view==='seguranca'?'/portal/perfil':'/portal');
    if(access.kind==='mfa'&&view!=='seguranca')redirect('/portal/seguranca');
    if(access.kind==='invite'&&view!=='convite')redirect('/portal/convite');
    if((view==='seguranca'&&access.kind!=='mfa')||(view==='convite'&&access.kind!=='invite'))redirect('/portal/entrar');
    const factors=access.kind==='mfa'?(access.user.factors??[]).filter((factor)=>factor.status==='verified'&&factor.factor_type==='totp')
      .map((factor)=>({id:factor.id,name:factor.friendly_name??'Autenticador'})):[];
    return <PortalAuth view={view} factors={factors}/>;
  }
  if(!Object.hasOwn(views,view)||view==='inicio')notFound();
  await requirePatient();
  return <PortalWorkspace view={view as keyof typeof views}/>;
}
