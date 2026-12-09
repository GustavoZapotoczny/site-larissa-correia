import { PatientForm } from '@/components/admin/Patients';
import { AdminTitle } from '@/components/admin/Primitives';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title:'Novo paciente' };
export default async function NewPatientPage() {
  await requireAdmin('patients.read');
  await requireAdmin('patients.write');
  return <div className="adm-ops">
    <AdminTitle title="Novo paciente" description="Cadastre os dados administrativos necessários ao atendimento."/>
    <PatientForm/>
  </div>;
}
