import { notFound, redirect } from 'next/navigation';
import { clinicalId, clinicalPath } from '@/lib/admin/clinical';
import { authClient, requireAdmin } from '@/lib/admin/session';

export default async function ClinicalAppointmentPage({ params }: { params: Promise<{id:string}> }) {
  const access = await requireAdmin('clinical.read');
  const id = clinicalId.safeParse((await params).id);
  if (!id.success) notFound();
  const { data, error } = await authClient(access.config, access.token)
    .rpc('admin_clinical_subject', { p_appointment: id.data });
  if (error?.code === '42501') redirect('/admin/acesso-negado');
  if (!data) notFound();
  redirect(clinicalPath + '/' + data + '?atendimento=' + id.data);
}
