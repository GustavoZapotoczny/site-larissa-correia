import { PatientDirectory } from '@/components/admin/Patients';
import { permits } from '@/lib/admin/permissions';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title:'Pacientes' };
export default async function PatientsPage({searchParams}:{searchParams:Promise<{novo?:string}>}) {
  const {profile}=await requireAdmin('patients.read');
  const {novo}=await searchParams;
  return <PatientDirectory key={novo??''} startCreate={novo==='1'} canWrite={permits(profile,'patients.write')}
    canSchedule={permits(profile,'agenda.read')&&permits(profile,'agenda.create')&&permits(profile,'patients.link')}
    canClinical={permits(profile,'clinical.read')} canReceive={permits(profile,'finance.receive')}/>;
}
