import Link from 'next/link';
import { clinicalPath } from '@/lib/admin/clinical';
import { notFound } from 'next/navigation';
import { PatientProfileView } from '@/components/admin/PatientProfile';
import { AdminNotice } from '@/components/admin/Primitives';
import { patientId, patientProfile } from '@/lib/admin/patients';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export const metadata = { title:'Perfil do paciente' };
export default async function PatientPage({ params }: { params:Promise<{id:string}> }) {
  const {profile,config,token}=await requireAdmin('patients.read');
  const parsed=patientId.safeParse((await params).id);
  if (!parsed.success) notFound();
  const {data,error}=await authClient(config,token).rpc('admin_patient_profile',{p_id:parsed.data});
  if (error?.code==='BK009' || error?.code==='42501') notFound();
  const record=patientProfile.safeParse(data);
  if (error || !record.success) return <AdminNotice kind="error">O perfil está indisponível. Tente novamente.</AdminNotice>;
  const clinical = permits(profile,'clinical.read')
    ? await authClient(config,token).rpc('admin_clinical_access',{ p_patient:parsed.data }) : null;
  const eligible=record.data.appointments?.filter(({status})=>['confirmado','concluido','atendimento'].includes(status))??[];
  const encounter=eligible.find(({journey})=>journey?.started&&!journey.finished)
    ?? eligible.filter(({status})=>status==='concluido').sort((a,b)=>Date.parse(b.startsAt)-Date.parse(a.startsAt))[0]
    ?? eligible[0];
  const documents = permits(profile,'documents.clinical') || permits(profile,'documents.attendance');
  const subject='?paciente='+parsed.data;
  const shortcuts=[
    ...(permits(profile,'plans.read')&&clinical?.data===true?[{label:'Planos de tratamento',href:'/admin/planos-de-tratamento'+subject}]:[]),
    ...(permits(profile,'budgets.read')?[{label:'Orçamentos',href:'/admin/orcamentos'+subject}]:[]),
    ...(permits(profile,'finance.read')||permits(profile,'finance.receivables')
      ?[{label:'Financeiro',href:'/admin/financeiro/contas-a-receber'+subject}]:[]),
  ];
  return <>
    {permits(profile,'lab.read')&&profile.perfil!=='financeiro'&&<Link className="adm-inline-link" href={'/admin/laboratorio?paciente='+parsed.data}>Histórico laboratorial</Link>}
    <PatientProfileView patient={record.data} canWrite={permits(profile,'patients.write')} shortcuts={shortcuts}
    clinicalLink={clinical?.data === true ? clinicalPath + '/' + parsed.data : undefined}
    documentsLink={documents && encounter ? '/admin/documentos-clinicos?atendimento=' + encounter.id : undefined}/>
  </>;
}
