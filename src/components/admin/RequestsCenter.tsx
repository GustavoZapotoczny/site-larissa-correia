'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { dataPorExtenso, hojePaulista, somarDias } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import { agendaReference, statusOf, timeInSaoPaulo } from '@/lib/admin/agenda';
import { commandPermissions } from '@/lib/admin/agenda-contract';
import { operationsAppointments, operationsFilter, type OperationsFilters } from '@/lib/admin/operations';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTitle, MetricGrid } from './Primitives';
import { AdminDrawer } from './Drawer';
import { OperationForm, originalDestination, StatusTag } from './AgendaPanel';
import { OperationRecovery, OperationsIssue, Pager, titleValue, useOperationalCommand, useOperations } from './OperationsUI';

export function RequestsCenter({ today, profile, scope }: { today: DateKey; profile: AdminProfile; scope: string }) {
  const initial = { from: somarDias(today,-30), through: today };
  const [filters,setFilters] = useState<OperationsFilters>(initial);
  const [selected,setSelected] = useState<string>();
  const [action,setAction] = useState<'confirm'|'cancel'|'move'>();
  const [invalid,setInvalid] = useState('');
  const { data, lastData, refresh, error, denied, expired } = useOperations('requests',filters,operationsAppointments);
  const { command, notice } = useOperationalCommand(scope,refresh,close);
  const record = data?.rows.find(({id})=>id===selected);
  const metrics = data?.metrics;
  function close(){ setAction(undefined); setSelected(undefined); }
  function apply(event: FormEvent<HTMLFormElement>){
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    const next=operationsFilter.safeParse(Object.fromEntries(Object.entries(values).filter(([,value])=>value!=='')));
    if(!next.success){setInvalid('Confira o período e o protocolo completo.');return;}
    setInvalid('');close();setFilters(next.data);
  }
  return <div className="adm-ops">
    <AdminTitle title="Central de Solicitações" description="Acompanhe pedidos do site usando o mesmo protocolo da Agenda Pro."/>
    <OperationRecovery command={command}/>
    {notice && <AdminNotice kind="success">{notice}</AdminNotice>}
    <MetricGrid values={[
      {label:'Pendentes',value:titleValue(metrics?.pending)},{label:'Confirmadas',value:titleValue(metrics?.requestsConfirmed)},
      {label:'Remarcadas',value:titleValue(metrics?.rescheduled)},{label:'Canceladas',value:titleValue(metrics?.cancelled)},
      {label:'Próximas 24 h',value:titleValue(metrics?.near)},{label:'Horário ultrapassado',value:titleValue(metrics?.overdue)},
    ]}/>
    <form className="adm-ops-filters adm-card" onSubmit={apply} aria-label="Filtros das solicitações">
      <AdminField label="Recebidas desde"><input type="date" name="from" defaultValue={initial.from}/></AdminField>
      <AdminField label="Recebidas até"><input type="date" name="through" defaultValue={initial.through}/></AdminField>
      <AdminField label="Data agendada"><input type="date" name="scheduled"/></AdminField>
      <AdminField label="Profissional"><select name="professional" defaultValue={profile.profissionalId ?? ''}><option value="">Todos</option>
        {lastData?.professionals.map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></AdminField>
      <AdminField label="Serviço"><select name="service"><option value="">Todos</option>
        {lastData?.services.map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></AdminField>
      <AdminField label="Situação"><select name="state"><option value="">Todas</option><option value="solicitado">Pendente</option>
        <option value="confirmado">Confirmada</option><option value="cancelado">Cancelada</option>
        <option value="recusado">Recusada</option><option value="expirado">Expirada</option></select></AdminField>
      <AdminField label="Origem"><select name="origin"><option value="">Solicitações públicas</option><option value="web-teste">Site de testes</option></select></AdminField>
      <AdminField label="Protocolo"><input type="search" name="protocol" maxLength={36} placeholder="TST-…" autoComplete="off"/></AdminField>
      <AdminField label="Nome do paciente"><input type="search" name="search" maxLength={80} autoComplete="off"/></AdminField>
      <div className="adm-auth-actions"><AdminButton type="submit">Buscar</AdminButton>
        <AdminButton type="reset" onClick={()=>{setInvalid('');close();setFilters(initial);}}>Limpar</AdminButton></div>
    </form>
    {invalid && <AdminNotice kind="error">{invalid}</AdminNotice>}
    <OperationsIssue hasData={!!data} issue={error} retry={refresh}/>
    {expired && <Link className="adm-button adm-secondary" href="/admin/login?sessao=expirada">Entrar novamente</Link>}
    {data && <>
      <p className="adm-caption">Tempo médio até a primeira confirmação {titleValue(metrics?.averageConfirmation,' min')}.</p>
      {!data.rows.length && <AdminEmpty title="Nenhuma solicitação encontrada" description="Ajuste os filtros ou confira o protocolo completo."/>}
      <div className="adm-ops-list">
        {data.rows.map((item)=><article className="adm-card adm-ops-record" key={item.id}>
          <div><span className="adm-caption">{dataPorExtenso(hojePaulista(new Date(item.startsAt)))} · {timeInSaoPaulo(item.startsAt)}</span>
            <StatusTag status={statusOf(item.status)}/></div>
          <h3>{item.title}</h3><p>{item.service} · {item.professional}</p>
          <p className="adm-caption">Recebida em {dataPorExtenso(hojePaulista(new Date(item.receivedAt)))} às {timeInSaoPaulo(item.receivedAt)}.
            {item.rescheduled && ' · Remarcada'}</p>
          <code className="adm-internal-id adm-ops-protocol">{item.protocol}</code>
          <div className="adm-auth-actions"><AdminButton onClick={()=>{command.clearMessage();setAction(undefined);setSelected(item.id);}}>Abrir solicitação</AdminButton>
            <Link className="adm-button adm-secondary" href={'/admin/agenda?data='+hojePaulista(new Date(item.startsAt))}>Ver na agenda</Link></div>
        </article>)}
      </div>
      <Pager page={filters.page ?? 0} more={data.more} select={(page)=>setFilters({...filters,page})}/>
    </>}
    <AdminDrawer open={!!selected&&!denied} title={record?.title ?? 'Solicitação'} close={()=>{if(!command.busy) close();}}>
      {record && data && (action==='move'
        ? <OperationForm panel={{kind:'move',record,target:originalDestination(record),via:'painel'}} data={data} command={command} close={()=>setAction(undefined)}/>
        : <>
          <StatusTag status={statusOf(record.status)}/>
          <dl className="adm-facts">
            <div><dt>Serviço</dt><dd>{record.service}</dd></div><div><dt>Profissional</dt><dd>{record.professional}</dd></div>
            <div><dt>Protocolo público</dt><dd className="adm-internal-id adm-ops-protocol">{record.protocol}</dd></div>
            <div><dt>Referência de auditoria</dt><dd className="adm-internal-id">{agendaReference(record.id)}</dd></div>
          </dl>
          {action ? <>
            <AdminNotice>A operação mantém o histórico e a referência da solicitação.</AdminNotice>
            <div className="adm-auth-actions"><AdminButton tone="primary" disabled={command.busy || !!error}
              onClick={()=>void command.send({op:action,id:record.id,version:record.version})}>
              {action==='confirm' ? 'Confirmar solicitação' : 'Confirmar cancelamento'}</AdminButton>
              <AdminButton onClick={()=>setAction(undefined)} disabled={command.busy}>Voltar</AdminButton></div>
          </> : <div className="adm-auth-actions">
            {record.status==='solicitado' && permits(profile,commandPermissions.confirm) && <AdminButton disabled={!!error} onClick={()=>setAction('confirm')}>Confirmar</AdminButton>}
            {['solicitado','confirmado'].includes(record.status) && permits(profile,commandPermissions.move) &&
              <AdminButton disabled={!!error} onClick={()=>setAction('move')}>Remarcar</AdminButton>}
            {['solicitado','confirmado'].includes(record.status) && permits(profile,commandPermissions.cancel) &&
              <AdminButton disabled={!!error} onClick={()=>setAction('cancel')}>Cancelar solicitação</AdminButton>}
          </div>}
          {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
        </>)}
    </AdminDrawer>
  </div>;
}
