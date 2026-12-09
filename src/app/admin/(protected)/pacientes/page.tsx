import { PatientDirectory } from '@/components/admin/Patients';
import { permits } from '@/lib/admin/permissions';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title:'Pacientes' };
export default async function PatientsPage() {
  const {profile}=await requireAdmin('patients.read');
  return <PatientDirectory canWrite={permits(profile,'patients.write')}/>;
}
