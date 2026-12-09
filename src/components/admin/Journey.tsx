'use client';

import { useState } from 'react';
import { agendaReference, timeInSaoPaulo } from '@/lib/admin/agenda';
import { commandPermissions, correctionReasons, departureReasons, journeyMilestone, journeyMilestoneLabels,
  localJourneyTime, type AppointmentRecord } from '@/lib/admin/agenda-contract';
import { permits, type AdminProfile } from '@/lib/admin/permissions';
import { hojePaulista } from '@/lib/agendamento/calendar';
import { AdminButton, AdminField, AdminNotice } from './Primitives';
import { OperationHistory } from './OperationsUI';
import type { AgendaCommandController } from './useAgendaCommand';

const actions = {
  arrive: 'Registrar chegada', start: 'Iniciar atendimento', finish: 'Concluir atendimento',
  depart: 'Registrar saída', 'depart-early': 'Registrar saída sem atendimento', 'no-show': 'Registrar não comparecimento',
  'journey-correct': 'Corrigir horário',
} as const;
type Action = keyof typeof actions;
const confirmations: Record<Action,string> = {
  arrive:'Confirmar chegada', start:'Confirmar início', finish:'Confirmar conclusão',
  depart:'Confirmar saída', 'depart-early':'Confirmar saída sem atendimento', 'no-show':'Confirmar não comparecimento',
  'journey-correct': 'Salvar correção',
};
const time = (value?: string | null) => value ? timeInSaoPaulo(value) : '—';
const delta = (a: string | undefined | null, b?: number) => a && b != null ? Math.max(0, Math.floor((b-Date.parse(a))/60000)) : null;

export function journeyTiming(record: AppointmentRecord, reference?: number) {
  const hours = record.journey;
  const start = hours?.started ? Date.parse(hours.started) : undefined;
  const arrival = hours?.arrival ? Date.parse(hours.arrival) : undefined;
  const waiting = delta(hours?.arrival, start ?? (hours?.departure ? Date.parse(hours.departure) : reference));
  const duration = delta(hours?.started, hours?.finished ? Date.parse(hours.finished) : undefined);
  const scheduled = Date.parse(record.startsAt);
  const alerts = [
    ...(arrival !== undefined && arrival < scheduled ? ['Chegada antecipada'] : []),
    ...(arrival !== undefined && arrival > scheduled ? ['Atraso de chegada · ' + Math.ceil((arrival-scheduled)/60000) + ' min'] : []),
    ...(start !== undefined && start > scheduled ? ['Início após o horário · ' + Math.ceil((start-scheduled)/60000) + ' min'] : []),
    ...(reference !== undefined && reference > scheduled && record.status === 'confirmado' ? ['Horário previsto ultrapassado · sem chegada'] : []),
    ...(reference !== undefined && reference > scheduled && record.status === 'recepcao' ? ['Aguardando além do horário previsto'] : []),
    ...(reference !== undefined && reference > Date.parse(record.endsAt) && record.status === 'atendimento' ? ['Duração prevista ultrapassada'] : []),
  ];
  return { waiting, duration, alerts };
}

export function JourneyFacts({ record, reference }: { record: AppointmentRecord; reference?: number }) {
  const { waiting, duration, alerts } = journeyTiming(record, reference);
  const hours = record.journey;
  const facts = [
    ['Agendamento',time(record.startsAt)], ['Chegada',time(hours?.arrival)], ['Início',time(hours?.started)],
    ['Término',time(hours?.finished)], ['Saída',time(hours?.departure)],
    ['Espera',waiting==null ? '—' : waiting+' min'], ['Duração efetiva',duration==null ? '—' : duration+' min'],
  ];
  return <>
    <dl className="adm-facts adm-journey-facts">{facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {!!alerts.length && <ul className="adm-ops-alerts">{alerts.map((message)=><li key={message}>{message}</li>)}</ul>}
    {hours?.reason && <p className="adm-caption">Saída sem atendimento registrada com motivo administrativo.</p>}
  </>;
}

export function JourneyDetails({ record, profile, command, reference, writes = true }: {
  record: AppointmentRecord; profile: AdminProfile; command: AgendaCommandController; reference?: number; writes?: boolean;
}) {
  const [confirm, setConfirm] = useState<Action>();
  if (!permits(profile,'reception.read') || record.kind !== 'appointment') return null;
  const choices: Action[] = record.status==='confirmado'
    ? [...(reference !== undefined && hojePaulista(new Date(reference))===hojePaulista(new Date(record.startsAt)) ? ['arrive' as const] : []),
      ...(reference !== undefined && reference>=Math.max(Date.parse(record.startsAt)+(profile.noShowGraceMinutes ?? 15)*60000,Date.parse(record.reservedEnd)) ? ['no-show' as const] : [])]
    : record.status==='recepcao' ? ['start','depart-early']
      : record.status==='atendimento' ? ['finish'] : record.status==='concluido' && !record.journey?.departure ? ['depart'] : [];
  const milestones = journeyMilestone.options.filter((key) => record.journey?.[key]);
  if (milestones.length) choices.push('journey-correct');
  return <section className="adm-journey">
    <h3>Jornada operacional</h3>
    <p className="adm-caption">Referência <span className="adm-internal-id">{agendaReference(record.id)}</span></p>
    <JourneyFacts record={record} reference={reference}/>
    {confirm ? <form className="adm-auth-form" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const target = { id: record.id, version: record.version };
      if (confirm==='journey-correct') {
        const milestone = journeyMilestone.safeParse(fields.get('milestone'));
        const reason = correctionReasons.safeParse(fields.get('reason'));
        const localTime = localJourneyTime.safeParse(fields.get('localTime'));
        if (milestone.success && reason.success && localTime.success) {
          void command.send({ op: confirm, ...target, milestone: milestone.data, reason: reason.data, localTime: localTime.data });
        }
      } else if (confirm==='depart-early') {
        const reason = departureReasons.safeParse(fields.get('reason'));
        if (reason.success) void command.send({ op: confirm, ...target, reason: reason.data });
      } else void command.send({ op: confirm, ...target });
    }}>
      <AdminNotice>{confirm === 'journey-correct'
        ? 'Informe o horário de Brasília. O histórico preservará os valores anterior e corrigido.'
        : 'Confirme a operação para este atendimento. O horário efetivo será registrado pelo servidor.'}</AdminNotice>
      {confirm==='journey-correct' && <>
        <AdminField label="Marco da jornada"><select name="milestone" required>
          {milestones.map((key) => <option key={key} value={key}>{journeyMilestoneLabels[key]} · {time(record.journey?.[key])}</option>)}
        </select></AdminField>
        <AdminField label="Data e horário corrigidos (Brasília)"><input type="datetime-local" name="localTime" required/></AdminField>
        <AdminField label="Motivo da correção"><select name="reason" defaultValue="" required>
          <option value="">Selecione</option><option value="erro-de-registro">Erro de registro</option>
          <option value="ajuste-de-horario">Ajuste de horário verificado</option>
        </select></AdminField>
      </>}
      {confirm==='depart-early' && <AdminField label="Motivo administrativo"><select name="reason" required defaultValue="">
        <option value="">Selecione</option><option value="desistencia">Desistência</option>
        <option value="reagendamento-necessario">Reagendamento necessário</option><option value="motivo-administrativo">Motivo administrativo</option>
      </select></AdminField>}
      <div className="adm-auth-actions"><AdminButton type="submit" tone="primary" disabled={!writes || command.busy}>
        {command.busy ? 'Processando…' : confirmations[confirm]}
      </AdminButton><AdminButton onClick={() => setConfirm(undefined)} disabled={command.busy}>Voltar</AdminButton></div>
    </form> : <div className="adm-auth-actions">{choices.filter((action) => permits(profile,commandPermissions[action])).map((action) =>
      <AdminButton key={action} onClick={() => setConfirm(action)} disabled={!writes || command.busy}>{actions[action]}</AdminButton>)}</div>}
    <OperationHistory id={record.id} module="reception"/>
  </section>;
}
