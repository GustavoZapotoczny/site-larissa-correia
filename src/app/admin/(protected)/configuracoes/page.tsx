import { SettingsPreferences } from '@/components/admin/Shell';
import { AdminTitle } from '@/components/admin/Primitives';
import { adminProfileLabel } from '@/lib/admin/permissions';
import { adminEnvironment, adminRelease } from '@/lib/admin/release';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Configurações' };

export default async function SettingsPage() {
  const { profile, user, config } = await requireAdmin('admin.settings');
  return <>
    <AdminTitle title="Configurações" description="Consulte sua sessão e ajuste a aparência do painel."/>
    <div className="adm-split">
      <section className="adm-card adm-settings"><h2>Sessão administrativa</h2>
        <dl className="adm-facts">
          <div><dt>Clínica</dt><dd>ICON Smile Clinic</dd></div>
          <div><dt>Usuário autenticado</dt><dd data-account-email>{user.email}</dd></div>
          <div><dt>Perfil autorizado</dt><dd>{adminProfileLabel(profile)}</dd></div>
          <div><dt>Autenticação</dt><dd>Ativa · segundo fator verificado (AAL2)</dd></div>
          <div><dt>Ambiente</dt><dd>{adminEnvironment(!!config.remote)}</dd></div>
          <div><dt>Fuso horário</dt><dd>America/Sao_Paulo</dd></div>
          {profile.permissoes.includes('reception.read') && <div>
            <dt>Tolerância de não comparecimento</dt><dd>{profile.noShowGraceMinutes ?? 15} min · respeita o fim da reserva</dd>
          </div>}
          <div><dt>Versão</dt><dd>{adminRelease}</dd></div>
        </dl>
      </section>
      <SettingsPreferences/>
    </div>
  </>;
}
