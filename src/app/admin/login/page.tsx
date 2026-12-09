import { redirect } from 'next/navigation';
import { AuthSurface } from '@/components/admin/AuthSurface';
import { LoginForm } from '@/components/admin/AuthForms';
import { AdminNotice } from '@/components/admin/Primitives';
import { getAccess } from '@/lib/admin/session';

export const metadata = { title: 'Acesso da equipe' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ sessao?: string }> }) {
  const access = await getAccess();
  if (access.kind === 'autorizado') redirect('/admin');
  if (access.kind === 'mfa') redirect('/admin/mfa');
  const { sessao } = await searchParams;
  return <AuthSurface title="Entre no ICON Management" description="Use sua conta administrativa para acessar o ambiente de testes.">
    {(access.kind === 'expirado' || sessao === 'expirada') && <AdminNotice>Sua sessão terminou. Entre novamente para continuar.</AdminNotice>}
    {sessao === 'revogada' && <AdminNotice kind="success">Sessão encerrada neste navegador e revogada no servidor.</AdminNotice>}
    {sessao === 'encerrada' && <AdminNotice>Sessão já encerrada.</AdminNotice>}
    {sessao === 'local' && <AdminNotice kind="error">Você saiu deste navegador. O serviço de autenticação não confirmou a revogação no servidor.</AdminNotice>}
    <LoginForm/>
  </AuthSurface>;
}
