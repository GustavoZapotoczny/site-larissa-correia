import Link from 'next/link';
import { permits } from '@/lib/admin/permissions';
import { notFound, redirect } from 'next/navigation';
import { ClinicalPanel } from '@/components/admin/Clinical';
import { AdminNotice } from '@/components/admin/Primitives';
import { clinicalId, clinicalWorkspace } from '@/lib/admin/clinical';
import { authClient, requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Prontuário do paciente' };
export default async function ClinicalPatientPage({ params, searchParams }: {
  params: Promise<{id:string}>; searchParams: Promise<{atendimento?:string; secao?:string}>;
}) {
  const access = await requireAdmin('clinical.read');
  const id = clinicalId.safeParse((await params).id);
  if (!id.success) notFound();
  const { data, error } = await authClient(access.config, access.token).rpc('admin_clinical_read', { p_patient: id.data });
  if (error?.code === '42501') redirect('/admin/acesso-negado');
  if (error?.code === 'BK009') notFound();
  const result = clinicalWorkspace.safeParse(data);
  if (!result.success) return <AdminNotice kind="error">Prontuário indisponível. Tente novamente.</AdminNotice>;
  const { atendimento, secao } = await searchParams;
  const running = result.data.appointments.filter(({ started_at, finished_at }) => started_at && !finished_at);
  const appointment = atendimento
    ? result.data.appointments.find(({ lineage_id }) => lineage_id === atendimento)?.id
    : running.length === 1 ? running[0].id : undefined;
  return <>
    {permits(access.profile,'lab.read')&&<Link className="adm-inline-link" href={'/admin/laboratorio?paciente='+id.data}>Histórico laboratorial</Link>}
    <ClinicalPanel data={result.data} permissions={access.profile.permissoes}
    appointment={appointment} actor={access.user.id} initialView={secao === 'odontograma' ? 'teeth' : secao === 'anamnese' ? 'anamnesis' : secao === 'resumo' ? 'summary' : 'evolution'}/>
  </>;
}
