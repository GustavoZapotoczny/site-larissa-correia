import { z } from 'zod';
import { WaitingList } from '@/components/admin/WaitingList';
import { operationalScope } from '@/lib/admin/operational-scope';
import { permits } from '@/lib/admin/permissions';
import { requireAdmin } from '@/lib/admin/session';
import { hojePaulista } from '@/lib/agendamento/calendar';

export const metadata = { title: 'Smart Waiting List' };
export default async function WaitingPage({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const {profile,user}=await requireAdmin('waiting.read');
  const {entrada,encaixes}=await searchParams;
  const entry=z.uuid().safeParse(entrada);
  return <WaitingList today={hojePaulista()} profile={profile} scope={operationalScope(user.id)} entry={entry.data}
    initialSuggestions={encaixes==='1' && permits(profile,'waiting.suggest')}/>;
}
