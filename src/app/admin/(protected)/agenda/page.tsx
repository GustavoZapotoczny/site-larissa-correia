import { diaSchema } from '@/lib/agendamento/protocolo-api';
import { operationalScope } from '@/lib/admin/operational-scope';
import { permits, permitsAgendaHours } from '@/lib/admin/permissions';
import { Agenda } from '@/components/admin/Agenda';
import { hojePaulista } from '@/lib/agendamento/calendar';
import { authClient, requireAdmin } from '@/lib/admin/session';
import { patientId, patientSummary } from '@/lib/admin/patients';

export const metadata = { title: 'Agenda Pro' };

export default async function AgendaPage({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const { profile, user, config, token } = await requireAdmin('agenda.read');
  const {data,nova,paciente,atendimento,jornadas}=await searchParams;
  const date=diaSchema.safeParse(data);
  const subject=patientId.safeParse(paciente).data;
  const event=patientId.safeParse(atendimento).data;
  const openCreate=nova==='1'&&permits(profile,'agenda.create');
  const record=openCreate&&subject&&permits(profile,'patients.read')&&permits(profile,'patients.link')
    ? await authClient(config,token).rpc('admin_patient_profile',{p_id:subject}) : null;
  const patient=patientSummary.safeParse(record?.data).data;
  return <Agenda key={[date.data,event,subject,nova,jornadas].join(':')} storageScope={operationalScope(user.id)} profile={profile}
    today={hojePaulista()} initialDate={date.data} openCreate={openCreate} initialEvent={event}
    openHours={jornadas==='1'&&permitsAgendaHours(profile)} initialPatient={patient?.active?patient:undefined}/>;
}
