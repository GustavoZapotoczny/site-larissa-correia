import Link from 'next/link';
import { SettingsPreferences } from '@/components/admin/Shell';
import { AdminTitle } from '@/components/admin/Primitives';
import { adminProfileLabel, permits } from '@/lib/admin/permissions';
import { adminEnvironment, adminRelease } from '@/lib/admin/release';
import { requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Configurações' };

export default async function SettingsPage() {
  const { profile, user, config } = await requireAdmin('admin.settings');
  const groups=[
    {title:'Operação',items:[{label:'Profissionais, jornadas e horários excepcionais',href:'/admin/agenda?jornadas=1',available:permits(profile,'agenda.read')},
      {label:'Catálogo de procedimentos',href:'/admin/procedimentos',available:permits(profile,'procedures.write')}]},
    {title:'Financeiro e segurança',items:[{label:'Cadastros financeiros',href:'/admin/financeiro/cadastros',available:permits(profile,'finance.manage')},
      {label:'Auditoria',href:'/admin/auditoria',available:permits(profile,'admin.audit')}]},
  ];
  return <>
    <AdminTitle title="Configurações" description="Consulte sua sessão e ajuste a aparência do painel."/>
    <div className="adm-split">{groups.map(({title,items})=>items.some(({available})=>available)&&
      <section className="adm-card adm-patient-section adm-panel-stack" key={title}><h2>{title}</h2><nav className="adm-auth-actions" aria-label={title}>
        {items.filter(({available})=>available).map(({href,label})=><Link className="adm-button" href={href} key={href}>{label}</Link>)}
      </nav></section>)}</div>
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
