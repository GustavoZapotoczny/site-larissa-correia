import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { StatusTag } from '@/components/admin/AgendaPanel';
import { AdminEmpty, AdminTable, AdminTitle, MetricGrid } from '@/components/admin/Primitives';
import { dataPorExtenso, hojePaulista } from '@/lib/agendamento/calendar';
import { statusOf, timeInSaoPaulo } from '@/lib/admin/agenda';
import { operationalAgenda } from '@/lib/admin/agenda-contract';
import { adminHref, adminNavigation } from '@/lib/admin/navigation';
import { operationsAppointments, operationsSuggestions, operationsWaiting } from '@/lib/admin/operations';
import { permits } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

const bars = [
  { month: 'Jul', received: 1500, spent: 650 }, { month: 'Ago', received: 2100, spent: 850 },
  { month: 'Set', received: 1900, spent: 970 }, { month: 'Out', received: 2550, spent: 1050 },
  { month: 'Nov', received: 2850, spent: 1100 }, { month: 'Dez', received: 3200, spent: 1200 },
];
const axis = [4000, 3000, 2000, 1000, 0];
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const latest = bars[bars.length - 1];

export const metadata = { title: 'Visão executiva' };

export default async function AdminDashboard() {
  const { profile, config, token } = await requireAdmin();
  const today = hojePaulista();
  const canSeeAgenda = permits(profile, 'agenda.read');
  const canSeeFinance = permits(profile, 'admin.finance');
  const canSeeRequests = permits(profile, 'requests.read');
  const canSeeReception = permits(profile, 'reception.read');
  const canSeeWaiting = permits(profile, 'waiting.read');
  const canSeeSuggestions = permits(profile, 'waiting.suggest') && canSeeWaiting;
  const client = authClient(config,token);
  const [result,reception,requests,waiting,suggestions]=await Promise.all([
    canSeeAgenda ? client.rpc('admin_agenda_read',{p_from:today,p_through:today}) : null,
    canSeeReception ? client.rpc('admin_operational_read',{p_module:'reception',p_filters:{from:today}}) : null,
    canSeeRequests ? client.rpc('admin_operational_read',{p_module:'requests',p_filters:{from:today,through:today}}) : null,
    canSeeWaiting ? client.rpc('admin_operational_read',{p_module:'waiting',p_filters:{}}) : null,
    canSeeSuggestions ? client.rpc('admin_operational_read',{p_module:'suggestions',p_filters:{from:today}}) : null,
  ]);
  const receptionMetrics=operationsAppointments.safeParse(reception?.data).data?.metrics;
  const requestMetrics=operationsAppointments.safeParse(requests?.data).data?.metrics;
  const waitingMetrics=operationsWaiting.safeParse(waiting?.data).data?.metrics;
  const suggestionMetrics=operationsSuggestions.safeParse(suggestions?.data).data?.metrics;
  const data = result?.error ? null : operationalAgenda.safeParse(result?.data).data;
  const events = data?.events.filter(({ status }) => ['solicitado','confirmado','recepcao','atendimento','concluido'].includes(status)) ?? [];
  const indicators = data?.metrics;
  const links = adminNavigation.flatMap(({ items }) => items).filter((item) =>
    item.path && permits(profile, item.permission) && ['agenda', 'recepcao', 'financeiro/contas-a-pagar', 'configuracoes'].includes(item.path));

  return <>
    <AdminTitle title="Visão executiva" description={'Acompanhe o ambiente de testes da ICON Smile Clinic · ' + dataPorExtenso(today, true) + '.'}
      action={<span className="adm-badge">Dados demonstrativos</span>}/>
    {(canSeeFinance || canSeeAgenda) && <MetricGrid values={canSeeFinance ? [
      { label: 'Recebimentos fictícios · Dez', value: reais.format(latest.received) },
      { label: 'Despesas fictícias · Dez', value: reais.format(latest.spent) },
      { label: 'Resultado ilustrativo · Dez', value: reais.format(latest.received - latest.spent) },
      { label: 'Período da série', value: bars.length + ' meses' },
    ] : [
      { label: 'Consultas de hoje', value: indicators?.consultations ?? '—' }, { label: 'Solicitações pendentes', value: indicators?.pending ?? '—' },
      { label: 'Na recepção', value: receptionMetrics?.waiting ?? '—' }, { label: 'Em atendimento', value: receptionMetrics?.inProgress ?? '—' },
    ]}/>}
    {canSeeReception && <section aria-label="Indicadores operacionais persistidos">
      <h2>Operação de hoje</h2>
      <MetricGrid values={[
        {label:'Aguardando chegada',value:receptionMetrics?.confirmed ?? '—'},
        {label:'Na recepção',value:receptionMetrics?.waiting ?? '—'},
        {label:'Em atendimento',value:receptionMetrics?.inProgress ?? '—'},
        {label:'Concluídos',value:receptionMetrics?.completed ?? '—'},
        {label:'Não compareceram',value:receptionMetrics?.absent ?? '—'},
        {label:'Espera média realizada',value:receptionMetrics?.averageWait == null ? '—' : receptionMetrics.averageWait+' min'},
      ]}/>
    </section>}
    {canSeeFinance && <section className="adm-card adm-chart" aria-labelledby="admin-chart-title">
      <h2 id="admin-chart-title">Evolução financeira <span>· Série ilustrativa</span></h2>
      <div className="adm-chart-legend"><span>Recebimentos</span><span>Despesas</span></div>
      <div className="adm-chart-plot" aria-hidden="true">
        <div className="adm-chart-axis">{axis.map((tick) => <span key={tick}>{tick ? 'R$ ' + tick / 1000 + ' mil' : 'R$ 0'}</span>)}</div>
        <div className="adm-chart-bars">{bars.map(({ month, received, spent }) => <div key={month}>
          <div><i style={{ height: received / axis[0] * 100 + '%' }}/><i style={{ height: spent / axis[0] * 100 + '%' }}/></div><small>{month}</small>
        </div>)}</div>
      </div>
      <details className="adm-chart-data">
        <summary>Ver valores fictícios em reais</summary>
        <AdminTable caption="Série financeira demonstrativa" columns={['Mês', 'Recebimentos', 'Despesas']}
          rows={bars.map(({ month, received, spent }) => ({ id: month, cells: [month, reais.format(received), reais.format(spent)] }))}/>
      </details>
    </section>}
    <div className="adm-split">
      {canSeeAgenda && <section className="adm-card adm-dashboard-list">
        <h2>Agenda de hoje</h2>
        <p className="adm-caption">Dados fictícios persistidos.</p>
        {events.length ? <ul>{events.slice(0, 5).map((event) => <li key={event.id}>
          <div><strong>{timeInSaoPaulo(event.startsAt)} · {event.title}</strong><small>{event.service}</small></div>
          <StatusTag status={statusOf(event.status)}/>
        </li>)}</ul> : <AdminEmpty title={data ? "Nenhum atendimento hoje" : "Agenda indisponível"} description={data ? "Consulte outros dias na Agenda Pro." : "A agenda está indisponível. Tente novamente na Agenda Pro."}/>}
        <Link className="adm-inline-link" href="/admin/agenda">Abrir Agenda Pro <Icon name="arrow" size={15}/></Link>
      </section>}
      <section className="adm-card adm-dashboard-list">
        <h2>Central de atenção</h2>
        {canSeeRequests || canSeeReception || canSeeWaiting ? <ul>
          {canSeeReception && <>
            <li><strong>{receptionMetrics?.waitAlert ?? '—'} pacientes aguardando 15 min ou mais</strong><Link className="adm-button adm-secondary" href="/admin/recepcao">Recepção</Link></li>
            <li><strong>{receptionMetrics?.runningOver ?? '—'} atendimentos além da duração prevista</strong><Link className="adm-button adm-secondary" href="/admin/recepcao">Operação</Link></li>
          </>}
          {canSeeRequests && <li><strong>{requestMetrics?.pending ?? '—'} solicitações pendentes recebidas hoje</strong>
            <Link className="adm-button adm-secondary" href="/admin/solicitacoes">Abrir</Link></li>}
          {canSeeWaiting && <li><strong>{waitingMetrics?.active ?? '—'} entradas ativas na lista</strong>
            <Link className="adm-button adm-secondary" href="/admin/lista-de-espera">Abrir</Link></li>}
          {canSeeSuggestions && <li><strong>{suggestionMetrics?.suggestions ?? '—'} opções de encaixe hoje</strong>
            <Link className="adm-button adm-secondary" href="/admin/lista-de-espera?encaixes=1">Consultar</Link></li>}
        </ul> : <AdminEmpty title="Nenhuma ação pendente" description="Os avisos pertinentes ao seu perfil aparecerão aqui."/>}
        {links.length > 0 && <div className="adm-shortcuts" aria-label="Atalhos autorizados">
          {links.map((item) => <Link className="adm-button adm-secondary" key={item.path} href={adminHref(item.path)}>{item.name}<Icon name="arrow" size={15}/></Link>)}
        </div>}
      </section>
    </div>
  </>;
}
