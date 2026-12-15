import { notFound } from 'next/navigation';
import { PortalDemo } from '@/components/portal/Demo';
import { requireAdmin } from '@/lib/admin/session';
import '@/app/portal/portal.css';

export const metadata = { title: 'Ensaio do Portal do Paciente' };

export default async function Page() {
  const access = await requireAdmin();
  if (!access.config.remote || !access.profile.homologacao) notFound();
  return <PortalDemo/>;
}
