'use client';

import type { z } from 'zod';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { dataPorExtenso, hojePaulista, somarDias } from '@/lib/agendamento/calendar';
import { digitosNacionais } from '@/lib/agendamento/validation';
import type { DateKey } from '@/lib/agendamento/types';
import { agendaReference } from '@/lib/admin/agenda';
import { agendaCommand, waitingReasons } from '@/lib/admin/agenda-contract';
import { operationsWaiting, type WaitingEntry } from '@/lib/admin/operations';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { AdminDrawer } from './Drawer';
import { AdminButton, AdminEmpty, AdminField, AdminNotice, AdminTitle, MetricGrid } from './Primitives';
import { OperationHistory, OperationRecovery, OperationsIssue, Pager, titleValue, useOperationalCommand, useOperations } from './OperationsUI';
import { WaitingSuggestions } from './WaitingSuggestions';
import { ExistingPatientPicker } from './Patients';
import type { PatientSummary } from '@/lib/admin/patients';
import type { AgendaCommandController } from './useAgendaCommand';

const statusLabels = {aguardando:'Aguardando',encaixado:'Encaixado',cancelado:'Cancelado',encerrado:'Encerrado',expirado:'Expirado'};
const days = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const priorityLabels = ['Regular','Preferencial','Alta administrativa'];
type WaitingData = z.infer<typeof operationsWaiting>;

function PreferencesForm({ entry, data, command, close, canLink }: {
  entry?: WaitingEntry; data: WaitingData; command: AgendaCommandController; close: () => void; canLink: boolean;
}) {
  const [service,setService] = useState(entry?.serviceId ?? '');
  const [professional,setProfessional] = useState(entry?.professionalId ?? '');
  const [invalid,setInvalid] = useState('');
  const [patient,setPatient] = useState<PatientSummary>();
  const eligible=data.services.find(({id})=>id===service)?.professionals;
  function submit(event: FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const preferences={
      serviceId:service,professionalId:professional || null,flexible:!professional || form.get('flexible')==='on',
      from:form.get('from'),through:form.get('through'),timeFrom:form.get('timeFrom'),timeThrough:form.get('timeThrough'),
      weekdays:form.getAll('weekdays').map(Number),priority:Number(form.get('priority')),
    };
    const input=entry ? {op:'wait-update',id:entry.id,version:entry.version,...preferences}
      : {op:'wait-create',...preferences,...(patient ? {patientId:patient.id}
        : {name:form.get('name'),phone:'+55'+digitosNacionais(String(form.get('phone') ?? ''))})};
    const parsed=agendaCommand.safeParse(input);
    if(!parsed.success){setInvalid('Confira o contato fictício, o período, a faixa horária e os dias preferidos.');return;}
    setInvalid('');void command.send(parsed.data);
  }
  return <form className="adm-auth-form" onSubmit={submit}>
    {!entry && canLink && <ExistingPatientPicker selected={patient} select={setPatient}/>}
    {!entry && !patient && <>
      <AdminNotice>Use apenas dados fictícios. Havendo um único contato com o mesmo nome e telefone, ele será reutilizado.</AdminNotice>
      <AdminField label="Nome do contato fictício"><input name="name" required minLength={5} maxLength={100} autoComplete="off"/></AdminField>
      <AdminField label="Telefone fictício com DDD"><input name="phone" type="tel" required maxLength={20} autoComplete="off"/></AdminField>
    </>}
    <AdminField label="Serviço desejado"><select aria-label="Serviço desejado" required value={service} onChange={(event)=>{setService(event.target.value);setProfessional('');}}>
      <option value="">Selecione</option>{data.services.filter((entry)=>entry.professionals.length>0).map(({id,label,duration})=>
        <option key={id} value={id}>{label} ({duration} min)</option>)}</select></AdminField>
    <AdminField label="Profissional preferencial"><select aria-label="Profissional preferencial" value={professional} onChange={(event)=>setProfessional(event.target.value)}>
      <option value="">Qualquer profissional elegível</option>{data.professionals.filter(({id})=>eligible?.includes(id)).map(({id,label})=>
        <option key={id} value={id}>{label}</option>)}</select></AdminField>
    {professional && <label className="adm-ops-check"><input name="flexible" type="checkbox" defaultChecked={entry?.flexible ?? true}/>Aceita outro profissional elegível</label>}
    <div className="adm-agenda-fields">
      <AdminField label="Data inicial"><input name="from" type="date" min={data.today} required defaultValue={entry && entry.from>=data.today ? entry.from : data.today}/></AdminField>
      <AdminField label="Data final"><input name="through" type="date" min={data.today} required defaultValue={entry && entry.through>=data.today ? entry.through : somarDias(data.today,7)}/></AdminField>
      <AdminField label="Horário desde"><input name="timeFrom" type="time" required defaultValue={entry?.timeFrom ?? '08:00'}/></AdminField>
      <AdminField label="Horário até"><input name="timeThrough" type="time" required defaultValue={entry?.timeThrough ?? '18:00'}/></AdminField>
    </div>
    <fieldset className="adm-ops-days"><legend>Dias preferidos</legend>{days.map((day,index)=>
      <label className="adm-ops-check" key={day}><input type="checkbox" value={index} name="weekdays" defaultChecked={entry?.weekdays.includes(index) ?? (index>0 && index<6)}/>{day}</label>)}</fieldset>
    <AdminField label="Prioridade administrativa"><select aria-label="Prioridade administrativa" name="priority" defaultValue={entry?.priority ?? 0}>
      {priorityLabels.map((label,index)=><option key={label} value={index}>{label}</option>)}</select></AdminField>
    {(invalid || command.message) && <AdminNotice kind="error">{invalid || command.message}</AdminNotice>}
    <div className="adm-auth-actions"><AdminButton type="submit" tone="primary" disabled={command.busy}>{entry ? 'Salvar preferências' : 'Salvar entrada'}</AdminButton>
      <AdminButton onClick={close} disabled={command.busy}>Voltar</AdminButton></div>
  </form>;
}

export function WaitingList({ today, profile, scope, entry, initialSuggestions }: {
  today: DateKey; profile: AdminProfile; scope: string; entry?: string; initialSuggestions?: boolean;
}) {
  const [search,setSearch]=useState('');
  const [term,setTerm]=useState('');
  const [state,setState]=useState('');
  const [service,setService]=useState('');
  const [page,setPage]=useState(0);
  const [entryFilter,setEntryFilter]=useState(entry);
  const [selected,setSelected]=useState<string>();
  const [panel,setPanel]=useState<'new'|'details'|'edit'|'suggestions'|'cancel'|'close'>(initialSuggestions ? 'suggestions' : 'details');
  const [open,setOpen]=useState(!!initialSuggestions);
  const {data,lastData,error,denied,refresh}=useOperations('waiting',{
    search:term || undefined,state:state || undefined,service:service || undefined,entry:entryFilter,page,
  },operationsWaiting);
  const { command, notice }=useOperationalCommand(scope,refresh,()=>setOpen(false));
  const current=data?.rows.find(({id})=>id===selected);
  const metrics=data?.metrics;
  const detailTitle=panel==='suggestions' ? 'Encaixes' : panel==='new' ? 'Nova entrada' : current?.title ?? 'Lista de espera';
  function show(next: typeof panel, record?: WaitingEntry) {
    command.clearMessage();setSelected(record?.id);setPanel(next);setOpen(true);
  }
  const close=()=>{if(!command.busy) setOpen(false);};
  return <div className="adm-ops">
    <AdminTitle title="Smart Waiting List" description="Organize preferências e consulte horários compatíveis · Ambiente local."
      action={<div className="adm-auth-actions">
        {permits(profile,'waiting.suggest') && <AdminButton onClick={()=>show('suggestions')}>Consultar encaixes</AdminButton>}
        {permits(profile,'waiting.create') && <AdminButton tone="primary" disabled={!data || !!error} onClick={()=>show('new')}>Adicionar à lista de espera</AdminButton>}
      </div>}/>
    <OperationRecovery command={command}/>
    {notice && <AdminNotice kind="success">{notice}</AdminNotice>}
    <MetricGrid values={[
      {label:'Entradas ativas',value:titleValue(metrics?.active)},{label:'Encaixadas',value:titleValue(metrics?.matched)},
      {label:'Canceladas',value:titleValue(metrics?.cancelled)},{label:'Encerradas',value:titleValue(metrics?.closed)},
      {label:'Expiradas',value:titleValue(metrics?.expired)},
      {label:'Taxa de aproveitamento',value:metrics?.total ? Math.round((metrics.matched ?? 0)/metrics.total*100)+'%' : '—'},
    ]}/>
    <form className="adm-ops-filters adm-card" onSubmit={(event)=>{event.preventDefault();setTerm(search.trim());setPage(0);}} aria-label="Filtros da lista de espera">
      <AdminField label="Buscar contato"><input type="search" value={search} maxLength={80} onChange={(event)=>setSearch(event.target.value)}/></AdminField>
      <AdminField label="Situação"><select aria-label="Situação" value={state} onChange={(event)=>{setState(event.target.value);setPage(0);}}><option value="">Todas</option>
        {Object.entries(statusLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></AdminField>
      <AdminField label="Serviço"><select value={service} onChange={(event)=>{setService(event.target.value);setPage(0);}}><option value="">Todos</option>
        {lastData?.services.map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></AdminField>
      <div className="adm-auth-actions"><AdminButton type="submit">Buscar</AdminButton><AdminButton onClick={()=>{
        setSearch('');setTerm('');setState('');setService('');setEntryFilter(undefined);setPage(0);
      }}>Limpar filtros</AdminButton></div>
    </form>
    <OperationsIssue hasData={!!data} issue={error} retry={refresh}/>
    {data && <>
      {!data.rows.length && <AdminEmpty title="Nenhuma entrada para este filtro" description="Altere os filtros ou adicione um contato fictício."/>}
      <div className="adm-ops-list">{data.rows.map((item)=><article className="adm-card adm-ops-record" key={item.id}>
        <div><span className="adm-caption">Desde {dataPorExtenso(hojePaulista(new Date(item.createdAt)))}</span><span className="adm-badge">{statusLabels[item.status]}</span></div>
        <h3>{item.title}</h3><p>{item.service} · {item.professional ?? 'Qualquer profissional elegível'}</p>
        <p className="adm-caption">{dataPorExtenso(item.from)} a {dataPorExtenso(item.through)} · {item.timeFrom}–{item.timeThrough}
          <br/>{item.weekdays.map((day)=>days[day]).join(', ')} · {priorityLabels[item.priority]}</p>
        <AdminButton onClick={()=>show('details',item)}>Abrir entrada</AdminButton>
      </article>)}</div>
      <Pager page={page} more={data.more} select={setPage}/>
    </>}
    <AdminDrawer open={open&&!denied} title={detailTitle} close={close}>
      {panel==='suggestions' && open && <WaitingSuggestions key={selected ?? 'all'} today={data?.today ?? today} profile={profile}
        command={command} entry={selected} initialDay={current?.from}/>}
      {(panel==='new' || panel==='edit') && open && data && <PreferencesForm key={current?.id ?? 'new'} entry={panel==='edit' ? current : undefined}
        canLink={permits(profile,'patients.read') && permits(profile,'patients.link')}
        data={data} command={command} close={()=>panel==='new' ? close() : setPanel('details')}/>}
      {open && current && panel==='details' && <>
        <span className="adm-badge">{statusLabels[current.status]}</span>
        <dl className="adm-facts">
          <div><dt>Referência de auditoria</dt><dd className="adm-internal-id">{agendaReference(current.id)}</dd></div>
          <div><dt>Serviço</dt><dd>{current.service}</dd></div>
          <div><dt>Profissional</dt><dd>{current.professional ?? 'Qualquer elegível'}{current.professional && current.flexible && ' · Flexível'}</dd></div>
          <div><dt>Preferências</dt><dd>{dataPorExtenso(current.from)} a {dataPorExtenso(current.through)} · {current.timeFrom}–{current.timeThrough} · {current.weekdays.map((day)=>days[day]).join(', ')}</dd></div>
          <div><dt>Prioridade</dt><dd>{priorityLabels[current.priority]}</dd></div>
          {current.matchedAt && <div><dt>Encaixado em</dt><dd>{dataPorExtenso(hojePaulista(new Date(current.matchedAt)))}</dd></div>}
          {current.appointmentId && <div><dt>Consulta</dt><dd className="adm-internal-id">{agendaReference(current.appointmentId)}</dd></div>}
        </dl>
        {current.appointmentStart && <Link className="adm-button adm-secondary" href={'/admin/agenda?data='+hojePaulista(new Date(current.appointmentStart))}>Abrir consulta na agenda</Link>}
        {['aguardando','expirado'].includes(current.status) && <div className="adm-auth-actions">
          {current.status==='aguardando' && permits(profile,'waiting.suggest') && <AdminButton onClick={()=>show('suggestions',current)}>Consultar encaixes</AdminButton>}
          {permits(profile,'waiting.update') && <AdminButton disabled={!!error} onClick={()=>setPanel('edit')}>Alterar preferências</AdminButton>}
          {permits(profile,'waiting.close') && <>
            <AdminButton disabled={!!error} onClick={()=>setPanel('cancel')}>Cancelar entrada</AdminButton>
            <AdminButton disabled={!!error} onClick={()=>setPanel('close')}>Encerrar entrada</AdminButton>
          </>}
        </div>}
        <OperationHistory id={current.id} module="waiting"/>
      </>}
      {open && current && (panel==='cancel' || panel==='close') && <form className="adm-auth-form" onSubmit={(event)=>{
        event.preventDefault();
        const reason=waitingReasons.safeParse(new FormData(event.currentTarget).get('reason'));
        if(reason.success) void command.send({op:panel==='cancel' ? 'wait-cancel' : 'wait-close',id:current.id,version:current.version,reason:reason.data});
      }}>
        <AdminNotice>O histórico da entrada continuará disponível após a operação.</AdminNotice>
        <AdminField label="Motivo administrativo"><select name="reason" required defaultValue=""><option value="">Selecione</option>
          <option value="desistencia">Desistência</option><option value="solicitacao-resolvida">Solicitação resolvida</option>
          <option value="ajuste-administrativo">Ajuste administrativo</option></select></AdminField>
        <div className="adm-auth-actions"><AdminButton type="submit" tone="primary" disabled={command.busy || !!error}>
          {panel==='cancel' ? 'Confirmar cancelamento' : 'Confirmar encerramento'}</AdminButton>
          <AdminButton onClick={()=>setPanel('details')} disabled={command.busy}>Voltar</AdminButton></div>
        {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
      </form>}
    </AdminDrawer>
  </div>;
}
