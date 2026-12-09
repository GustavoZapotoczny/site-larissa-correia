import Link from 'next/link';
import { AuthSurface } from '@/components/admin/AuthSurface';
import { LogoutButton } from '@/components/admin/AuthForms';
import { AdminNotice } from '@/components/admin/Primitives';
import { getAccess } from '@/lib/admin/session';

export const metadata = { title: 'Acesso negado' };

export default async function DeniedPage() {
  const { kind } = await getAccess();
  return <AuthSurface title="Acesso negado" description="Sua sessão não tem permissão para abrir esta área.">
    <AdminNotice>Se precisar desse acesso, fale com quem administra as permissões da clínica.</AdminNotice>
    <div className="adm-auth-actions">
      <Link className="adm-button adm-secondary" href={kind === 'autorizado' ? '/admin' : '/admin/login'}>
        {kind === 'autorizado' ? 'Voltar à visão geral' : 'Ir para o login'}
      </Link>
      <LogoutButton/>
    </div>
  </AuthSurface>;
}
