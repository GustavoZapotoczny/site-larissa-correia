import { z } from 'zod';
import { ClinicalDirectory } from '@/components/admin/Clinical';
import { clinicalPatient } from '@/lib/admin/clinical';
import { authClient, requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Prontuários clínicos' };
export default async function ClinicalPage({searchParams}:{searchParams:Promise<{secao?:string}>}) {
  const access = await requireAdmin('clinical.read');
  const { data } = await authClient(access.config, access.token).rpc('admin_clinical_list', {});
  const result = z.array(clinicalPatient).safeParse(data);
  return <ClinicalDirectory teeth={(await searchParams).secao==='odontograma'} patients={result.success ? result.data : null}/>;
}
