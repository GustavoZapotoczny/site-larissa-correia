'use client';

import { AdminButton, AdminNotice, AdminTitle } from '@/components/admin/Primitives';

export default function AdminError({ reset }: { reset: () => void }) {
  return <>
    <AdminTitle title="Área temporariamente indisponível" description="O painel encontrou uma falha ao carregar esta página."/>
    <AdminNotice kind="error">Tente recarregar a área de trabalho.</AdminNotice>
    <AdminButton onClick={reset}>Tentar novamente</AdminButton>
  </>;
}
