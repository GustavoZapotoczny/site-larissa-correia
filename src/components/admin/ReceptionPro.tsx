'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { AdminProfile } from '@/lib/admin/permissions';
import { permits } from '@/lib/admin/permissions';
import { agendaStatus, statusOf, timeInSaoPaulo } from '@/lib/admin/agenda';
import { operationsAppointments } from '@/lib/admin/operations';
import { dataPorExtenso, somarDias } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTitle, MetricGrid } from './Primitives';
import { AdminDrawer } from './Drawer';
import { StatusTag } from './AgendaPanel';
import { JourneyDetails, journeyTiming } from './Journey';
import { OperationRecovery, OperationsIssue, Pager, titleValue, useOperationalCommand, useOperations, useServerClock } from './OperationsUI';

const stages = [
  { label: 'Aguardando chegada', status: ['confirmado'] },
  { label: 'Na recepção', status: ['recepcao'] },
  { label: 'Em atendimento', status: ['atendimento'] },
  { label: 'Concluídos', status: ['concluido'] },
  { label: 'Outras situações', status: ['solicitado','cancelado','nao-compareceu','saiu-sem-atendimento','recusado','expirado'] },
];

export function ReceptionPro({ today, profile, scope }: { today: DateKey; profile: AdminProfile; scope: string }) {
  const [day, setDay] = useState(today);
  const [professional, setProfessional] = useState(profile.profissionalId ?? '');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [state, setState] = useState('');
  const [active, setActive] = useState(0);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string>();
  const { data, lastData, refresh, error, denied } = useOperations('reception', {
    from: day, professional: professional || undefined, search: term || undefined, state: state || undefined, page,
  }, operationsAppointments);
  const reference = useServerClock(data?.now);
  const { command, notice } = useOperationalCommand(scope, refresh, () => setSelected(undefined));
  const record = data?.rows.find(({ id }) => id===selected);
  const metrics = data?.metrics;
  function selectDay(next: DateKey) { setDay(next); setPage(0); setSelected(undefined); }
  return <div className="adm-ops">
    <AdminTitle title="Reception Pro" description="Acompanhe a chegada, a espera e o atendimento com dados fictícios."
      action={<div className="adm-auth-actions">
        {permits(profile,'waiting.suggest') && <Link className="adm-button adm-secondary" href="/admin/lista-de-espera?encaixes=1">Consultar encaixes</Link>}
        {permits(profile,'agenda.create') && <Link className="adm-button adm-primary" href={'/admin/agenda?data='+day+'&nova=1'}>Atendimento sem agendamento</Link>}
      </div>}/>
    <OperationRecovery command={command}/>
    {notice && <AdminNotice kind="success">{notice}</AdminNotice>}
    <div className="adm-ops-dates">
      <AdminButton aria-label="Dia anterior" onClick={()=>selectDay(somarDias(day,-1))}>‹</AdminButton>
      <AdminButton onClick={()=>selectDay(data?.today ?? today)}>Hoje</AdminButton>
      <AdminButton aria-label="Próximo dia" onClick={()=>selectDay(somarDias(day,1))}>›</AdminButton>
      <strong>{dataPorExtenso(day,true)}</strong>
      {data && <span className="adm-caption">Atualizado às {timeInSaoPaulo(data.now)} · horário de Brasília</span>}
    </div>
    <MetricGrid values={[
      { label:'Aguardando chegada',value:titleValue(metrics?.confirmed) }, { label:'Na recepção',value:titleValue(metrics?.waiting) },
      { label:'Em atendimento',value:titleValue(metrics?.inProgress) }, { label:'Concluídos',value:titleValue(metrics?.completed) },
      { label:'Com atraso',value:titleValue(metrics?.late) }, { label:'Espera média realizada',value:titleValue(metrics?.averageWait,' min') },
    ]}/>
    <form className="adm-card adm-ops-filters" aria-label="Filtros da recepção" onSubmit={(event)=>{
      event.preventDefault(); setTerm(search.trim()); setPage(0);
    }}>
      <AdminField label="Data operacional"><input type="date" value={day} onChange={(e)=>{ if(e.target.value) selectDay(e.target.value as DateKey); }}/></AdminField>
      <AdminField label="Profissional"><select aria-label="Profissional" value={professional} onChange={(e)=>{setProfessional(e.target.value);setPage(0);}}>
        {!profile.profissionalId && <option value="">Todos os profissionais</option>}
        {lastData?.professionals.map(({id,label})=><option key={id} value={id}>{label}</option>)}
      </select></AdminField>
      <AdminField label="Situação"><select aria-label="Situação" value={state} onChange={(e)=>{
        setState(e.target.value); setPage(0);
        const index=stages.findIndex(({status})=>status.includes(e.target.value));
        if(index>=0) setActive(index);
      }}><option value="">Todas</option>
        {stages.flatMap(({status})=>status).map((value)=><option key={value} value={value}>{agendaStatus[statusOf(value as Parameters<typeof statusOf>[0])].label}</option>)}
      </select></AdminField>
      <AdminField label="Buscar paciente"><input type="search" value={search} maxLength={80} onChange={(e)=>setSearch(e.target.value)}/></AdminField>
      <AdminButton type="submit">Buscar</AdminButton>
    </form>
    <OperationsIssue hasData={!!data} issue={error} retry={refresh}/>
    {data && <>
      <div className="adm-ops-stage-select" role="group" aria-label="Etapas da recepção">
        {stages.map(({label},index)=><AdminButton key={label} aria-pressed={active===index} onClick={()=>setActive(index)}>{label}</AdminButton>)}
      </div>
      <div className="adm-reception-board">
        {stages.map(({label,status},index)=>{
          const rows=data.rows.filter((row)=>status.includes(row.status));
          return <section className="adm-reception-column" key={label} data-active={active===index}>
            <h2>{label} <span>{rows.length}</span></h2>
            {!rows.length && <p className="adm-caption">Nenhum atendimento nesta etapa.</p>}
            {rows.map((item)=>{
              const timing=journeyTiming(item,reference);
              return <article className="adm-card adm-ops-record" key={item.id}>
                <div><b>{timeInSaoPaulo(item.startsAt)}</b><StatusTag status={statusOf(item.status)}/></div>
                <h3>{item.title}</h3>
                <p>{item.service}<br/>{item.professional} · {(Date.parse(item.endsAt)-Date.parse(item.startsAt))/60000} min</p>
                {item.journey.arrival && <p className="adm-caption">
                  Chegada {timeInSaoPaulo(item.journey.arrival)} · {item.status==='recepcao' ? 'Aguardando há' : 'Espera de'} {timing.waiting ?? '—'} min
                  {item.journey.started && <><br/>Início {timeInSaoPaulo(item.journey.started)}</>}
                  {item.journey.finished && <> · Término {timeInSaoPaulo(item.journey.finished)}</>}
                  {item.journey.departure && <> · Saída {timeInSaoPaulo(item.journey.departure)}</>}
                </p>}
                {!!timing.alerts.length && <ul className="adm-ops-alerts">{timing.alerts.map((alert)=><li key={alert}>{alert}</li>)}</ul>}
                <div className="adm-auth-actions">
                  <AdminButton onClick={()=>{command.clearMessage();setSelected(item.id);}}>Detalhes e ações</AdminButton>
                  {item.journey.started && permits(profile,'clinical.read') &&
                    <Link prefetch={false} className="adm-button" href={'/admin/prontuarios/atendimento/'+item.id}>Abrir prontuário</Link>}
                </div>
              </article>;
            })}
          </section>;
        })}
      </div>
      <Pager page={page} more={data.more} select={setPage}/>
      <div className="adm-ops-summary adm-card">
        {titleValue(metrics?.departed)} saídas · {titleValue(metrics?.absent)} faltas · Maior espera atual {titleValue(metrics?.maxWait,' min')}
        {' · '}Duração média efetiva {titleValue(metrics?.averageDuration,' min')}
      </div>
    </>}
    <AdminDrawer title={record?.title ?? 'Atendimento'} open={!!selected&&!denied} close={()=>{if(!command.busy)setSelected(undefined);}}>
      {record ? <>
        <StatusTag status={statusOf(record.status)}/>
        <p>{record.service} · {record.professional}</p>
        <JourneyDetails record={record} profile={profile} command={command} reference={reference} writes={!error}/>
        {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
      </> : <AdminEmpty title="Atendimento fora deste filtro" description="Atualize o período ou feche o painel."/>}
    </AdminDrawer>
  </div>;
}
