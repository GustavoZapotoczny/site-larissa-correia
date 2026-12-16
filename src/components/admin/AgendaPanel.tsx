'use client';

import Link from 'next/link';

import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@/components/home/Icon';
import { dataPorExtenso, hojePaulista } from '@/lib/agendamento/calendar';
import { digitosNacionais } from '@/lib/agendamento/validation';
import type { DateKey } from '@/lib/agendamento/types';
import { agendaReference, agendaStatus, canMove, formatHour, minutesFromTime, statusOf, timeInSaoPaulo, type Destination } from '@/lib/admin/agenda';
import { agendaCommand, commandPermissions, type AppointmentRecord, type OperationalAgenda } from '@/lib/admin/agenda-contract';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { JourneyDetails } from './Journey';
import { AdminButton, AdminField, AdminNotice } from './Primitives';
import { ExistingPatientPicker, PatientForm } from './Patients';
import type { PatientChoice } from '@/lib/admin/patients';
import { agendaPost } from './useAgendaData';
import type { AgendaCommandController } from './useAgendaCommand';

export type AgendaPanelState = { kind: 'create' | 'block'; target: Destination } |
  { kind: 'event'; record: AppointmentRecord } |
  { kind: 'move'; record: AppointmentRecord; target: Destination; via: 'painel' | 'arraste' } |
  { kind: 'info' };

export function StatusTag({ status }: { status: keyof typeof agendaStatus }) {
  return <span className="adm-status" data-status={status}><Icon name={agendaStatus[status].icon} size={12}/>{agendaStatus[status].label}</span>;
}

export function originalDestination(record: AppointmentRecord): Destination {
  return { date: hojePaulista(new Date(record.startsAt)), professionalId: record.professionalId ?? '', time: timeInSaoPaulo(record.startsAt) };
}

function useSlots(serviceId: string, professionalId: string, date: string, eventId?: string, duration?:number) {
  const [result, setResult] = useState<{ selection: string; slots?: string[]; error?: string }>();
  const selection = [serviceId,professionalId,date,eventId,duration].join('/');
  useEffect(() => {
    if (!serviceId || !professionalId || !date) return;
    const request = new AbortController();
    async function load() {
      try {
        const value = await agendaPost({ kind: 'availability', serviceId, professionalId, date, eventId, duration }, request.signal);
        if (!request.signal.aborted) setResult({ selection, slots: Array.isArray(value) ? value : [] });
      } catch (error) {
        if (!request.signal.aborted) setResult({ selection, error: error instanceof Error ? error.message : 'Falha ao consultar horários.' });
      }
    }
    void load();
    return () => request.abort();
  }, [serviceId, professionalId, date, eventId, selection,duration]);
  return result?.selection === selection ? result : undefined;
}

type AgendaFormData = Pick<OperationalAgenda, 'today' | 'professionals' | 'customDuration'> & {
  services: (Omit<OperationalAgenda['services'][number], 'before' | 'after'> & { before?: number; after?: number })[];
};

export function OperationForm({ panel, data, command, close, canLink = false, canRegister=false, initialPatient }: {
  panel: Extract<AgendaPanelState, { kind: 'create' | 'move' | 'block' }>; data: AgendaFormData;
  command: AgendaCommandController; close: () => void; canLink?: boolean; canRegister?:boolean; initialPatient?:PatientChoice;
}) {
  const isMove = panel.kind === 'move';
  const isBlock = panel.kind === 'block';
  const [professionalId, setProfessional] = useState(panel.target.professionalId || data.professionals[0]?.id || '');
  const [serviceId, setService] = useState(isMove ? panel.record.serviceId ?? '' : '');
  const [durationInput,setDurationInput]=useState('');
  const [date, setDate] = useState<string>(panel.target.date);
  const [time, setTime] = useState(panel.target.time);
  const [end, setEnd] = useState('');
  const [invalid, setInvalid] = useState('');
  const [patient,setPatient] = useState(initialPatient);
  const [register,setRegister] = useState(false);
  const [minimal,setMinimal] = useState(!canLink);
  const record = isMove ? panel.record : undefined;
  const service = data.services.find((item) => item.id === serviceId);
  const adjustable=data.customDuration&&panel.kind==='create';
  const requested=adjustable&&durationInput?Number(durationInput):undefined;
  const validDuration=requested===undefined||(Number.isInteger(requested)&&requested>=10&&requested<=240);
  const availability = useSlots(serviceId, isBlock||!validDuration ? '' : professionalId, date, record?.id, requested);
  const duration = record ? (Date.parse(record.endsAt) - Date.parse(record.startsAt)) / 60000 : requested??service?.duration;
  const finish = time && duration ? formatHour(minutesFromTime(time) + duration) : '—';
  const original = record ? originalDestination(record) : undefined;
  const professionals = isMove ? data.professionals.filter(({ id }) => service?.professionals.includes(id)) : data.professionals;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const destination = { professionalId, date, time };
    const input = panel.kind === 'move'
      ? { op: 'move', ...destination, id: panel.record.id, version: panel.record.version, via: panel.via }
      : panel.kind === 'block' ? { op: 'block', ...destination, end, reason: fields.get('reason') }
        : { op: 'create', ...destination, serviceId, duration:requested, ...(patient ? {patientId:patient.id}
          : {name:fields.get('name'),phone:'+55'+digitosNacionais(String(fields.get('phone') ?? ''))}) };
    const result = agendaCommand.safeParse(input);
    if (!result.success) {
      setInvalid(!isMove&&!isBlock&&!patient&&!minimal?'Selecione um paciente ou informe o contato mínimo.':'Confira os campos preenchidos. Use somente dados fictícios.');
      return;
    }
    setInvalid('');
    void command.send(result.data);
  }

  return <>
    {register&&<PatientForm compact close={()=>setRegister(false)} onSaved={(entry)=>{setPatient(entry);setRegister(false);}}/>}
    <div hidden={register}><form className="adm-auth-form adm-agenda-form" onSubmit={submit} aria-busy={command.busy}>
    <AdminNotice>Use somente dados fictícios.</AdminNotice>
    {original && <p><strong>Horário original</strong><br/>{dataPorExtenso(original.date)} · {original.time} · {
      data.professionals.find(({ id }) => id === original.professionalId)?.label ?? 'Profissional do registro'}</p>}
    {panel.kind === 'move' && <p><strong>Horário proposto</strong><br/>{date ? dataPorExtenso(date as DateKey) : 'Selecione a data'} · {time || '—'} · {
      data.professionals.find(({ id }) => id === professionalId)?.label ?? 'Selecione o profissional'}</p>}
    {!isMove && !isBlock && canLink && <>
      <ExistingPatientPicker selected={patient} select={setPatient} initiallyOpen/>
      {canRegister&&!patient&&<AdminButton onClick={()=>setRegister(true)}>Cadastrar paciente</AdminButton>}
    </>}
    {!isMove && !isBlock && !patient && <details className="adm-easy-details" open={minimal} onToggle={(event)=>setMinimal(event.currentTarget.open)}>
      <summary>Usar contato mínimo</summary>
      <AdminField label="Nome do contato fictício"><input name="name" required={minimal} minLength={5} maxLength={100} autoComplete="off"/></AdminField>
      <AdminField label="Telefone fictício com DDD"><input name="phone" type="tel" required={minimal} maxLength={22} autoComplete="off"/></AdminField>
    </details>}
    <AdminField label="Profissional"><select aria-label="Profissional" value={professionalId} required onChange={(event) => {
      setProfessional(event.target.value);
      if (!isMove && service && !service.professionals.includes(event.target.value)) {setService('');setDurationInput('');}
    }}>
      <option value="">Selecione</option>{professionals.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </select></AdminField>
    {!isBlock && (record ? <p><strong>Serviço</strong> {record.service}</p> :
      <AdminField label="Serviço"><select aria-label="Serviço" value={serviceId} required onChange={(event) => {setService(event.target.value);setDurationInput('');}}>
        <option value="">Selecione</option>
        {data.services.filter(({ professionals }) => professionals.includes(professionalId)).map(({ id, label, duration }) =>
          <option key={id} value={id}>{label} ({duration} min)</option>)}
      </select></AdminField>)}
    <div className="adm-agenda-fields">
      <AdminField label="Data"><input type="date" required min={data.today} value={date} onChange={(event) => setDate(event.target.value)}/></AdminField>
      <AdminField label="Horário inicial"><input type="time" required value={time} onChange={(event) => setTime(event.target.value)}/></AdminField>
    </div>
    {adjustable&&service&&<details className="adm-easy-details"><summary>Opções adicionais</summary>
      <AdminField label="Duração do atendimento em minutos"><input type="number" min={10} max={240} step={1}
        placeholder={String(service.duration)} value={durationInput} onChange={(event)=>setDurationInput(event.target.value)}/></AdminField>
      <p className="adm-caption">Sugestão do serviço: {service.duration} min. Preparo e finalização ocupam horários adicionais.</p>
    </details>}
    {isBlock ? <>
      <AdminField label="Horário final"><input type="time" required value={end} onChange={(event) => setEnd(event.target.value)}/></AdminField>
      <AdminField label="Motivo administrativo"><select name="reason" defaultValue="indisponibilidade">
        <option value="indisponibilidade">Indisponibilidade</option><option value="folga">Folga</option><option value="ferias">Férias</option>
      </select></AdminField>
    </> : <>
      {duration && <p className="adm-caption">Duração de {duration} min · Término previsto às {finish}.
        {!!(service?.before || service?.after) && <> Preparo {service?.before} min · Finalização {service?.after} min.</>}</p>}
      {availability?.error && <AdminNotice kind="error">{availability.error}</AdminNotice>}
      {availability?.slots && <>
        <p className="adm-caption" role="status">{availability.slots.includes(time) ? 'Horário disponível para confirmação.'
          : availability.slots.length ? 'O horário escolhido não consta entre as vagas atuais.' : 'Nenhum horário disponível para esta seleção.'}</p>
        {availability.slots.length > 0 && <AdminField label="Escolher entre horários disponíveis">
          <select value={availability.slots.includes(time) ? time : ''} onChange={(event) => setTime(event.target.value)}>
            <option value="">Escolha um horário</option>
            {availability.slots.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </AdminField>}
      </>}
    </>}
    {(invalid || command.message) && <AdminNotice kind="error">{invalid || command.message}</AdminNotice>}
    <div className="adm-auth-actions">
      <AdminButton type="submit" tone="primary" disabled={command.busy||!validDuration}>{command.busy ? 'Processando…'
        : isMove ? 'Confirmar remarcação' : isBlock ? 'Confirmar bloqueio' : 'Criar consulta'}</AdminButton>
      <AdminButton disabled={command.busy} onClick={close}>{isMove ? 'Cancelar remarcação' : 'Voltar'}</AdminButton>
    </div>
    </form></div>
  </>;
}

export function AgendaPanel({ panel, data, profile, move, command, close, initialPatient }: {
  panel: AgendaPanelState; data: OperationalAgenda; profile: AdminProfile; move: (record: AppointmentRecord) => void;
  command: AgendaCommandController; close: () => void; initialPatient?:PatientChoice;
}) {
  if (panel.kind === 'info') return null;
  if (panel.kind !== 'event') return <OperationForm panel={panel} data={data} command={command} close={close}
    initialPatient={panel.kind==='create'?initialPatient:undefined}
    canRegister={permits(profile,'patients.write')} canLink={permits(profile,'patients.read') && permits(profile,'patients.link')}/>;
  return <AppointmentDetails record={panel.record} data={data} profile={profile} move={move} command={command}/>;
}

function AppointmentDetails({ record, data, profile, move, command }: {
  record: AppointmentRecord; data: OperationalAgenda; profile: AdminProfile; move: (record: AppointmentRecord) => void;
  command: AgendaCommandController;
}) {
  const [action, setAction] = useState<'confirm' | 'cancel' | 'unblock'>();
  const start = originalDestination(record);
  const duration = (Date.parse(record.endsAt) - Date.parse(record.startsAt)) / 60000;
  const block = record.kind === 'block';
  const actionLabel = { confirm: 'Confirmar solicitação', cancel: 'Cancelar consulta', unblock: 'Liberar bloqueio' };
  const possible = [
    ...(record.status === 'solicitado' ? ['confirm' as const] : []),
    ...(canMove(record) ? ['cancel' as const] : []),
    ...(block && record.professionalId ? ['unblock' as const] : []),
  ].filter((item) => permits(profile, commandPermissions[item]));

  return <>
    <StatusTag status={statusOf(record.status)}/>
    <dl className="adm-facts">
      <div><dt>Referência de auditoria</dt><dd className="adm-internal-id">{agendaReference(record.id)}</dd></div>
      <div><dt>Data</dt><dd>{dataPorExtenso(start.date)}</dd></div>
      <div><dt>Horário</dt><dd>{start.time} – {timeInSaoPaulo(record.endsAt)} · {duration} min</dd></div>
      <div><dt>{block ? 'Motivo' : 'Serviço'}</dt><dd>{record.service}</dd></div>
      <div><dt>Profissional</dt><dd>{data.professionals.find(({ id }) => id === record.professionalId)?.label ?? 'Clínica'}</dd></div>
      {!block && <>
        <div><dt>Origem</dt><dd>{record.source === 'web-teste' ? 'Solicitação do site' : record.source === 'seed-teste' ? 'Base fictícia inicial' : 'Operação administrativa'}</dd></div>
        {record.source === 'web-teste' && <div><dt>Protocolo público</dt><dd className="adm-internal-id">{record.protocol}</dd></div>}
        {(record.startsAt !== record.reservedStart || record.endsAt !== record.reservedEnd) &&
          <div><dt>Período reservado</dt><dd>{timeInSaoPaulo(record.reservedStart)} – {timeInSaoPaulo(record.reservedEnd)}</dd></div>}
      </>}
    </dl>
    {!action ? <div className="adm-auth-actions">
      {!block && (permits(profile,'documents.clinical') || permits(profile,'documents.attendance')) &&
        <Link prefetch={false} className="adm-button" href={'/admin/documentos-clinicos?atendimento=' + record.id}>Documentos do atendimento</Link>}
      {!block && permits(profile, 'clinical.read') && ['confirmado','concluido','recepcao','atendimento'].includes(record.status) &&
        <Link prefetch={false} className="adm-button" href={'/admin/prontuarios/atendimento/' + record.id}>Abrir prontuário</Link>}
      {canMove(record) && permits(profile, 'agenda.reschedule') && <AdminButton onClick={() => move(record)}>Remarcar</AdminButton>}
      {possible.map((item) => <AdminButton key={item} onClick={() => setAction(item)}>{actionLabel[item]}</AdminButton>)}
    </div> : <>
      <AdminNotice>Confirme a operação no registro de {dataPorExtenso(start.date)} às {start.time}.</AdminNotice>
      <div className="adm-auth-actions">
        <AdminButton tone="primary" disabled={command.busy} onClick={() => void command.send({ op: action, id: record.id, version: record.version })}>
          {command.busy ? 'Processando…' : action === 'cancel' ? 'Confirmar cancelamento' : actionLabel[action]}
        </AdminButton>
        <AdminButton disabled={command.busy} onClick={() => setAction(undefined)}>Voltar</AdminButton>
      </div>
    </>}
    {!block && <JourneyDetails record={record} profile={profile} command={command} reference={Date.parse(data.today+'T03:00:00Z')+data.now*60000}/>}
    {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
  </>;
}
