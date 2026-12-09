import { diaSchema } from '@/lib/agendamento/protocolo-api';
import { operationalScope } from '@/lib/admin/operational-scope';
import { permits } from '@/lib/admin/permissions';
import { Agenda } from '@/components/admin/Agenda';
import { hojePaulista } from '@/lib/agendamento/calendar';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Agenda Pro' };

export default async function AgendaPage({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const { profile, user } = await requireAdmin('agenda.read');
  const {data,nova}=await searchParams;
  const date=diaSchema.safeParse(data);
  return <Agenda storageScope={operationalScope(user.id)} profile={profile} today={hojePaulista()} initialDate={date.data}
    openCreate={nova==='1' && permits(profile,'agenda.create')}/>;
}
