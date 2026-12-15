'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { formatHour, minutesFromTime } from '@/lib/admin/agenda';
import { agendaHours, type AgendaHours as Hours, type AgendaHoursTarget } from '@/lib/admin/agenda-contract';
import { diaDaSemana } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import { AdminButton, AdminField, AdminNotice } from './Primitives';
import { agendaErrorMessage, agendaPost } from './useAgendaData';
import type { AgendaCommandController } from './useAgendaCommand';

const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];

type WindowFields = { key: number; start: string; end: string };
type Selection = { professionalId: string; target: AgendaHoursTarget };

export function AgendaHours({initialDate, initialProfessional, quick, today, through, professionals, command}: {
  initialDate: DateKey; initialProfessional: string; quick: boolean; today: DateKey; through: DateKey;
  professionals: { id: string; label: string }[]; command: AgendaCommandController;
}) {
  const [mode, setMode] = useState<'weekly' | 'exception'>(quick ? 'exception' : 'weekly');
  const [professionalId, setProfessional] = useState(initialProfessional || professionals[0]?.id || '');
  const [date, setDate] = useState<DateKey>(initialDate < today || initialDate > through ? today : initialDate);
  const [weekday, setWeekday] = useState(diaDaSemana(initialDate));
  const selection: Selection = { professionalId, target: mode === 'weekly' ? {weekday} : {date} };
  const requestKey = JSON.stringify(selection);
  const locked = command.busy || Boolean(command.waiting);

  return <div className="adm-auth-form">
    <p className="adm-caption">Horários exclusivos da Agenda Pro. Bloqueios explícitos continuam valendo.</p>
    <AdminField label="Tipo de jornada"><select value={mode} disabled={locked} onChange={(event) => setMode(event.target.value === 'weekly' ? 'weekly' : 'exception')}>
      <option value="weekly">Jornada semanal</option><option value="exception">Horário excepcional</option>
    </select></AdminField>
    <AdminField label="Profissional da jornada"><select value={professionalId} disabled={locked} onChange={(event) => setProfessional(event.target.value)}>
      {professionals.map(({id,label}) => <option key={id} value={id}>{label}</option>)}
    </select></AdminField>
    {mode === 'weekly'
      ? <AdminField label="Dia da semana"><select value={weekday} disabled={locked} onChange={(event) => setWeekday(Number(event.target.value))}>
        {weekdayOrder.map((day) => <option value={day} key={day}>{weekdays[day]}</option>)}
      </select></AdminField>
      : <AdminField label="Data da exceção"><input type="date" value={date} min={today} max={through}
        disabled={locked} onChange={(event) => setDate(event.target.value as DateKey)}/></AdminField>}
    {professionalId && (mode === 'weekly' || (date >= today && date <= through)) &&
      <HoursEditor key={requestKey} requestKey={requestKey} quick={quick && mode === 'exception'} command={command}/>}
  </div>;
}

function HoursEditor({requestKey, quick, command}: {requestKey: string; quick: boolean; command: AgendaCommandController}) {
  const [loaded, setLoaded] = useState<Hours>();
  const [error, setError] = useState('');
  const [invalid, setInvalid] = useState('');
  const [rows, setRows] = useState<WindowFields[]>([]);
  const [revision, setRevision] = useState(0);
  const locked = command.busy || Boolean(command.waiting);

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const selection = JSON.parse(requestKey) as Selection;
        const data = agendaHours.parse(await agendaPost({kind:'hours', ...selection},abort.signal));
        if (abort.signal.aborted) return;
        setLoaded(data);
        const windows = quick && !data.version && !data.windows.length ? [{start: 540,end: 720}] : data.windows;
        setRows(windows.map(({start,end},key) => ({key,start:formatHour(start),end:formatHour(end % 1440)})));
      } catch (issue) {
        if (!abort.signal.aborted) setError(agendaErrorMessage(issue,'Não foi possível carregar os horários.'));
      }
    }
    void load();
    return () => abort.abort();
  }, [requestKey, quick, revision]);

  function reload() {
    setError('');
    setInvalid('');
    setLoaded(undefined);
    command.clearMessage();
    setRevision((value) => value + 1);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const windows = rows.map(({start,end}) => ({start: minutesFromTime(start),end: end === '00:00' ? 1440 : minutesFromTime(end)}))
      .sort((a,b) => a.start - b.start);
    if (windows.some(({start,end},index) => start >= end || (index > 0 && windows[index-1].end > start))) {
      setInvalid('Confira o início e o fim das faixas. Os horários não podem se sobrepor.');
      return;
    }
    setInvalid('');
    save(windows);
  }

  function save(windows: Hours['windows'] | null) {
    if (!loaded) return;
    const selection = JSON.parse(requestKey) as Selection;
    void command.send({op:'hours-save', ...selection, version:loaded.version, windows});
  }

  const editingDate = 'date' in (JSON.parse(requestKey) as Selection).target;

  if (error) return <><AdminNotice kind="error">{error}</AdminNotice><AdminButton onClick={reload}>Recarregar horários</AdminButton></>;
  if (!loaded) return <p role="status">Carregando horários…</p>;
  return <form className="adm-auth-form" onSubmit={submit} aria-busy={command.busy}>
    {editingDate && <p className="adm-caption">As faixas abaixo definem todos os horários da data selecionada.</p>}
    {rows.map(({key,start,end},index) => <fieldset key={key} className="adm-clinical-question">
      <legend>Faixa {index + 1}</legend>
      <div className="adm-agenda-fields">
        <AdminField label="Início"><input type="time" value={start} required disabled={locked}
          onChange={(event) => setRows((current) => current.map((row) => row.key === key ? {...row,start:event.target.value} : row))}/></AdminField>
        <AdminField label="Fim"><input type="time" value={end} required disabled={locked}
          onChange={(event) => setRows((current) => current.map((row) => row.key === key ? {...row,end:event.target.value} : row))}/></AdminField>
      </div>
      <div className="adm-auth-actions"><AdminButton disabled={locked} onClick={() => setRows((current) => current.filter((row) => row.key !== key))}
        aria-label={'Remover faixa ' + (index + 1)}>Remover faixa</AdminButton></div>
    </fieldset>)}
    <p className="adm-caption">{rows.length ? 'Use 00:00 em Fim para encerrar à meia-noite.' : 'Sem faixas, o dia fica fechado na Agenda Pro.'}</p>
    {(invalid || command.message) && <AdminNotice kind="error">{invalid || command.message}</AdminNotice>}
    {command.message && !command.waiting && <AdminButton onClick={reload}>Recarregar horários</AdminButton>}
    <div className="adm-auth-actions">
      <AdminButton type="submit" tone="primary" disabled={locked}>{command.busy ? 'Salvando…' : 'Salvar jornada'}</AdminButton>
      {rows.length < 8 && <AdminButton disabled={locked}
        onClick={() => setRows((current) => [...current,{key:(current.at(-1)?.key ?? -1) + 1,start:'',end:''}])}>Adicionar faixa</AdminButton>}
      {loaded.version && <AdminButton disabled={locked} onClick={() => save(null)}>
        {editingDate ? 'Remover exceção' : 'Restaurar jornada original'}</AdminButton>}
    </div>
  </form>;
}
