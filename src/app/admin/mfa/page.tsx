import { redirect } from 'next/navigation';
import { AuthSurface } from '@/components/admin/AuthSurface';
import { LogoutButton, MfaForm } from '@/components/admin/AuthForms';
import { getAccess } from '@/lib/admin/session';

export const metadata = { title: 'Verificação em duas etapas' };

export default async function MfaPage() {
  const access = await getAccess();
  if (access.kind === 'autorizado') redirect('/admin');
  if (access.kind === 'negado') redirect('/admin/acesso-negado');
  if (access.kind === 'erro') redirect('/admin/indisponivel');
  if (access.kind !== 'mfa') redirect('/admin/login');
  const factors = access.user.factors?.filter(({ factor_type }) => factor_type === 'totp') ?? [];
  const verified = factors.filter(({ status }) => status === 'verified');
  return <AuthSurface title="Verificação em duas etapas" description={verified.length
    ? 'Digite o código do seu aplicativo autenticador para continuar.'
    : 'Configure o segundo fator antes de acessar a área administrativa.'}>
    <MfaForm factors={verified.map(({ id, friendly_name }, index) => ({ id, label: friendly_name || 'Autenticador ' + (index + 1) }))}
      hasPending={factors.some(({ status }) => status === 'unverified')}/>
    <div className="adm-auth-actions"><LogoutButton/></div>
  </AuthSurface>;
}
