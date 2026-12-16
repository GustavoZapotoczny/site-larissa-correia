import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { StatusTag } from '@/components/admin/AgendaPanel';
import { AdminEmpty, AdminTitle, MetricGrid } from '@/components/admin/Primitives';
import { dataPorExtenso, hojePaulista } from '@/lib/agendamento/calendar';
import { statusOf, timeInSaoPaulo } from '@/lib/admin/agenda';
import { operationalAgenda } from '@/lib/admin/agenda-contract';
import { operationsAppointments, operationsWaiting } from '@/lib/admin/operations';
import { crmResults } from '@/lib/admin/crm';
import { financeCash } from '@/lib/admin/finance';
import { money, simpleDate } from '@/lib/admin/treatment';
import { permits, type Permission } from '@/lib/admin/permissions';
import { authClient, requireAdmin } from '@/lib/admin/session';

export const metadata = { title: 'Visão geral' };

export default async function AdminDashboard() {
  const { profile, config, token }=await requireAdmin();
  const today=hojePaulista();
  const can=(permission:Permission)=>permits(profile,permission);
  const seeAgenda=can('agenda.read'), seeReception=can('reception.read'), seeRequests=can('requests.read');
  const seeWaiting=can('waiting.read'), seeFinance=can('finance.read'), seeTasks=can('crm.read');
  const db=authClient(config,token);
  const [agenda,reception,requests,waiting,finance,tasks]=await Promise.all([
    seeAgenda?db.rpc('admin_agenda_read',{p_from:today,p_through:today}):null,
    seeReception?db.rpc('admin_operational_read',{p_module:'reception',p_filters:{from:today}}):null,
    seeRequests?db.rpc('admin_operational_read',{p_module:'requests',p_filters:{from:today,through:today}}):null,
    seeWaiting?db.rpc('admin_operational_read',{p_module:'waiting',p_filters:{}}):null,
    seeFinance?db.rpc('admin_finance_query',{p_data:{op:'cash',from:today,to:today}}):null,
    seeTasks?db.rpc('admin_crm_query',{p_data:{op:'tasks',state:'open',page:0}}):null,
  ]);
  const data=operationalAgenda.safeParse(agenda?.data).data;
  const metrics=operationsAppointments.safeParse(reception?.data).data?.metrics;
  const pending=operationsAppointments.safeParse(requests?.data).data?.metrics.pending;
  const waitingCount=operationsWaiting.safeParse(waiting?.data).data?.metrics.active;
  const cash=financeCash.safeParse(finance?.data).data;
  const reminders=crmResults.tasks.safeParse(tasks?.data).data;
  const next=data?.events.filter(({status,startsAt})=>['solicitado','confirmado','recepcao','atendimento'].includes(status)
    && (Date.parse(startsAt)>=Date.now()||status==='recepcao'||status==='atendimento')).slice(0,6);
  const quick=[
    {show:seeAgenda&&can('agenda.create'),label:'Nova consulta',href:'/admin/agenda?nova=1',icon:'calendar'},
    {show:can('patients.read')&&can('patients.write'),label:'Novo paciente',href:'/admin/pacientes?novo=1',icon:'heart'},
    {show:can('budgets.read')&&can('budgets.write'),label:'Novo orçamento',href:'/admin/orcamentos?novo=1',icon:'plan'},
    {show:can('finance.receive')&&(seeFinance||can('finance.receivables')),label:'Registrar recebimento',href:'/admin/financeiro/contas-a-receber',icon:'arrow'},
    {show:seeFinance&&can('finance.create'),label:'Registrar despesa',href:'/admin/financeiro/contas-a-pagar?nova=1',icon:'plus'},
  ].filter(({show})=>show);
  const panels=[
    ...(seeAgenda?[{label:'Consultas de hoje',value:data?.metrics.consultations??'—',icon:'calendar'}]:[]),
    ...(seeReception?[{label:'Na recepção',value:metrics?.waiting??'—',icon:'clock'},{label:'Em atendimento',value:metrics?.inProgress??'—',icon:'tooth'}]:[]),
    ...(seeRequests?[{label:'A confirmar hoje',value:pending??'—',icon:'plan'}]:[]),
    ...(seeFinance?[{label:'Recebimentos do dia',value:cash?money(cash.receipts):'—',icon:'diamond'}]:[]),
  ];

  return <div className="adm-ops adm-dashboard">
    <AdminTitle title="Visão geral" description={dataPorExtenso(today,true)}/>
    {panels.length>0&&<MetricGrid values={panels}/>}
    {quick.length>0&&<nav className="adm-dashboard-actions" aria-label="Ações rápidas">
      {quick.map(({label,href,icon},index)=><Link className={'adm-button '+(index===0?'adm-primary':'adm-secondary')}
        href={href} key={href} prefetch={false}><Icon name={icon} size={17}/>{label}</Link>)}
    </nav>}
    <div className="adm-dashboard-grid">
      {seeAgenda&&<section className="adm-card adm-dashboard-list">
        <h2>Próximos atendimentos</h2>
        {next?.length?<ul>{next.map((event)=><li key={event.id}>
          <div><Link href={'/admin/agenda?data='+today+'&atendimento='+event.id} prefetch={false}>
            <strong>{timeInSaoPaulo(event.startsAt)} · {event.title}</strong></Link><small>{event.service}</small></div>
          <StatusTag status={statusOf(event.status)}/>
        </li>)}</ul>:<AdminEmpty title={data?'Nenhum atendimento a seguir':'Agenda indisponível'} description="Consulte outros horários na Agenda Pro."/>}
        <Link className="adm-inline-link" href="/admin/agenda">Ver agenda completa <Icon name="arrow" size={15}/></Link>
      </section>}
      {(seeReception||seeRequests||seeWaiting)&&<section className="adm-card adm-dashboard-list">
        <h2>Pendências da operação</h2>
        <ul>
          {seeReception&&<li><strong>Espera acima de 15 min · {metrics?.waitAlert??'—'}</strong><Link href="/admin/recepcao">Recepção</Link></li>}
          {seeRequests&&<li><strong>Solicitações a confirmar · {pending??'—'}</strong><Link href="/admin/solicitacoes">Solicitações</Link></li>}
          {seeWaiting&&<li><strong>Lista de espera · {waitingCount??'—'}</strong><Link href="/admin/lista-de-espera">Ver lista</Link></li>}
          {seeWaiting&&can('waiting.suggest')&&<li><strong>Oportunidades na agenda</strong><Link href="/admin/lista-de-espera?encaixes=1">Ver encaixes</Link></li>}
        </ul>
      </section>}
      {seeTasks&&<section className="adm-card adm-dashboard-list">
        <h2>Tarefas de acompanhamento</h2>
        {reminders?.length?<ul>{reminders.slice(0,5).map(({id,title,due})=><li key={id}>
          <strong>{title}</strong><time dateTime={due}>{simpleDate(due)}</time>
        </li>)}</ul>:<AdminEmpty title={reminders?'Nenhuma tarefa aberta':'Tarefas indisponíveis'} description="O histórico está na área de acompanhamento."/>}
        <Link className="adm-inline-link" href="/admin/crm/follow-up">Abrir tarefas <Icon name="arrow" size={15}/></Link>
      </section>}
    </div>
  </div>;
}
