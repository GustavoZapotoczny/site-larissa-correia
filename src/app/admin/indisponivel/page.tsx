import Link from 'next/link';
import { AuthSurface } from '@/components/admin/AuthSurface';
import { AdminNotice } from '@/components/admin/Primitives';

export const metadata = { title: 'Área indisponível' };

export default function UnavailablePage() {
  return <AuthSurface title="Área temporariamente indisponível" description="Não foi possível verificar sua sessão agora.">
    <AdminNotice kind="error">Aguarde alguns instantes e tente novamente.</AdminNotice>
    <div className="adm-auth-actions"><Link className="adm-button adm-primary" href="/admin">Tentar novamente</Link></div>
  </AuthSurface>;
}
