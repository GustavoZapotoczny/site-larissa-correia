'use client';

import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';
import { dataPorExtenso, diaDaSemana, diasDoMes, inicioDoMes, mesDe, nomeDoMes, somarDias, somarMeses } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import { agendaReference, agendaStatus, eventOnDay, mondayOf, type Destination } from '@/lib/admin/agenda';
import { persistedStatuses, type AppointmentRecord, type AgendaCommand, type AgendaRecovery } from '@/lib/admin/agenda-contract';
import { operationLabels } from '@/lib/admin/operations';
import { permits, permitsAgendaHours, type AdminProfile } from '@/lib/admin/permissions';
import type { PatientChoice } from '@/lib/admin/patients';
import { AdminButton, AdminEmpty, AdminField, AdminInput, AdminNotice, AdminTitle, MetricGrid } from './Primitives';
import { AdminDrawer } from './Drawer';
import { AgendaHours } from './AgendaHours';
import { AgendaTimeline } from './AgendaTimeline';
import { AgendaPanel, StatusTag, originalDestination, type AgendaPanelState } from './AgendaPanel';
import { useAgendaCommand } from './useAgendaCommand';
import { useAgendaData } from './useAgendaData';
import { WaitingSuggestions } from './WaitingSuggestions';

type View = 'dia' | 'semana' | 'mes';
type HoursPanel = { kind: 'hours'; date: DateKey; professionalId: string; quick: boolean };
const views = { dia: 'Dia', semana: 'Semana', mes: 'Mês' } as const;
const weekdays = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const shortDate = (date: DateKey) => date.split('-').reverse().join('/');
const mobileQuery = '(max-width: 720px)';
const viewKey = 'icon_admin_agenda_view';

function subscribeMobile(callback: () => void) {
  const media = matchMedia(mobileQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function subscribeView(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

function storedView(): View | null {
  try {
    const value = localStorage.getItem(viewKey);
    return value === 'dia' || value === 'semana' || value === 'mes' ? value : null;
  } catch {
    return null;
  }
}

function monthDates(date: DateKey) {
  const month = mesDe(date);
  const first = inicioDoMes(month);
  const firstCell = mondayOf(first);
  const count = Math.ceil((diasDoMes(month).length + (diaDaSemana(first) + 6) % 7) / 7) * 7;
  return Array.from({ length: count }, (_, index) => somarDias(firstCell, index));
}

function MonthGrid({ dates, date, today, events, selectDay }: {
  dates: DateKey[]; date: DateKey; today: DateKey; events: AppointmentRecord[]; selectDay: (date: DateKey) => void;
}) {
  const month = mesDe(date);
  return <div className="adm-month-scroll" role="region" aria-label="Calendário mensal da agenda" tabIndex={0}>
    <div className="adm-month">
      {[1, 2, 3, 4, 5, 6, 0].map((day) => <span key={day}>{weekdays[day]}</span>)}
      {dates.map((cell) => {
        const total = events.filter((item) => eventOnDay(item, cell)).length;
        const outside = mesDe(cell) !== month;
        return <button key={cell} type="button" aria-current={cell === today ? 'date' : undefined}
          aria-label={dataPorExtenso(cell) + (outside ? ', fora do mês' : '') + (total ? ', ' + total + ' eventos' : '')}
          data-outside={outside} onClick={() => selectDay(cell)}>
          <strong>{cell.slice(-2)}</strong>{total > 0 && <small>{total} {total === 1 ? 'evento' : 'eventos'}</small>}
        </button>;
      })}
    </div>
  </div>;
}

export function Agenda({ today, profile, storageScope, initialDate, openCreate, initialPatient, initialEvent, openHours }: {
  today:DateKey; profile:AdminProfile; storageScope:string; initialDate?:DateKey; openCreate?:boolean;
  initialPatient?:PatientChoice; initialEvent?:string;openHours?:boolean;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, () => matchMedia(mobileQuery).matches, () => false);
  const preference = useSyncExternalStore(subscribeView, storedView, () => null);
  const [selectedView, setSelectedView] = useState<View | undefined>(initialDate ? 'dia' : undefined);
  const view = selectedView ?? preference ?? (mobile ? 'dia' : 'semana');
  const [focusDate, setFocusDate] = useState(initialDate ?? today);
  const dayViewButton = useRef<HTMLButtonElement>(null);
  const [step, setStep] = useState(30);
  const [professional, setProfessional] = useState(profile.profissionalId ?? '');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [explicitPanel, setExplicitPanel] = useState<AgendaPanelState | HoursPanel | undefined>(openCreate
    ? { kind:'create', target:{date:initialDate && initialDate>=today ? initialDate : today,professionalId:profile.profissionalId ?? '',time:''} }
    : openHours?{kind:'hours',date:initialDate??today,professionalId:profile.profissionalId??'',quick:false}:undefined);
  const [linkedEvent,setLinkedEvent]=useState(initialEvent);
  const [announcement, setAnnouncement] = useState<ReactNode>();
  const week = mondayOf(focusDate);
  const weekDays = Array.from({ length: 7 }, (_, index) => somarDias(week, index));
  const dates = view === 'mes' ? monthDates(focusDate) : view === 'dia' ? [focusDate] : weekDays;
  const params = new URLSearchParams({ from: dates[0], through: dates[dates.length - 1] });
  if (professional) params.set('profissional', professional);
  const { data, lastData, error, denied, refresh } = useAgendaData(params.toString());
  const foundEvent=linkedEvent ? data?.events.find(({id})=>id===linkedEvent) : undefined;
  const panel=explicitPanel??(foundEvent?{kind:'event' as const,record:foundEvent}:undefined);
  function setPanel(value:AgendaPanelState | HoursPanel | undefined) {
    setLinkedEvent(undefined);setExplicitPanel(value);
  }
  const currentPanel = panel?.kind === 'event'
    ? { ...panel, record: data?.events.find(({id}) => id===panel.record.id) ?? panel.record }
    : panel;
  const command = useAgendaCommand(storageScope, applied, recovered);
  const profiles = lastData?.professionals ?? [];
  const selected = profiles.filter(({ id }) => !professional || id === professional);
  const windows = data?.windows ?? [];
  const occupied = data?.events ?? [];
  const normalized = query.toLocaleLowerCase('pt-BR');
  const shown = occupied.filter((event) => (!status || event.status === status) &&
    (!normalized || (event.title + ' ' + event.service + ' ' + (event.protocol ?? '')).toLocaleLowerCase('pt-BR').includes(normalized)));
  const columns = dates.flatMap((date) => selected.map(({ id, label }) => ({ date, id, label })));
  const count = view === 'mes' ? dates.reduce((total, date) => total + shown.filter((item) => eventOnDay(item, date)).length, 0) : shown.length;
  const label = view === 'mes' ? nomeDoMes(mesDe(focusDate))
    : view === 'semana' ? shortDate(week) + ' – ' + shortDate(somarDias(week, 6)) : shortDate(focusDate);
  const dateNow = data?.today ?? today;
  const metrics = data?.metrics;
  const writes = Boolean(data && !error);
  const hoursThrough = data?.hoursThrough;
  const canEditHours = Boolean(hoursThrough && writes && selected.length && permitsAgendaHours(profile));

  function chooseView(value: View) {
    setSelectedView(value);
    try { localStorage.setItem(viewKey, value); } catch { /* Preferences for this tab still work. */ }
  }

  function openDay(date: DateKey) {
    dayViewButton.current?.focus();
    setFocusDate(date);
    setSelectedView('dia');
  }

  function movePeriod(amount: number) {
    setFocusDate((date) => view === 'mes' ? inicioDoMes(somarMeses(mesDe(date), amount)) : somarDias(date, amount * (view === 'semana' ? 7 : 1)));
  }

  function startMove(record: AppointmentRecord, target?: Destination) {
    command.clearMessage();
    setPanel({ kind: 'move', record, target: target ?? originalDestination(record), via: target ? 'arraste' : 'painel' });
    setAnnouncement('');
  }

  function startForm(kind: 'create' | 'block', target?: Destination) {
    command.clearMessage();
    setPanel({ kind, target: target ?? { date: focusDate < dateNow ? dateNow : focusDate, professionalId: professional, time: '' } });
    setAnnouncement('');
  }

  function editHours(target?: { date: DateKey; professionalId: string }) {
    command.clearMessage();
    setPanel({kind:'hours',date:target?.date ?? focusDate,professionalId:target?.professionalId ?? professional,quick:!!target});
    setAnnouncement('');
  }

  function applied(command: AgendaCommand) {
    const feedback: Partial<Record<AgendaCommand['op'], string>> = { create: 'Consulta criada.', move: 'Consulta remarcada.', block: 'Bloqueio criado.',
      unblock: 'Bloqueio liberado.', confirm: 'Solicitação confirmada.', cancel: 'Consulta cancelada.',
      'hours-save': 'Jornada atualizada na Agenda Pro.' };
    if ('date' in command) setFocusDate(command.date as DateKey);
    setAnnouncement(feedback[command.op] ?? operationLabels[command.op] + ' · operação registrada.');
    setPanel(undefined);
    refresh();
  }

  function recovered(result: AgendaRecovery) {
    setPanel(undefined);
    setAnnouncement(result.state === 'committed'
      ? <>Operação recuperada. Referência <span className="adm-internal-id">{agendaReference(result.result.id)}</span>.</>
      : 'A tentativa foi encerrada sem gravação. Você pode iniciar uma nova operação.');
    refresh();
  }

  const recovery = command.waiting && !command.busy && <div className="adm-agenda-recovery">
    <AdminNotice>Há uma operação anterior aguardando verificação.</AdminNotice>
    <AdminButton onClick={() => void command.recover()}>Verificar operação anterior</AdminButton>
    {!panel && command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
  </div>;

  return <div className="adm-agenda-page">
    <AdminTitle title="Agenda Pro" description="Organize consultas, remarcações e bloqueios com dados fictícios."
      action={permits(profile, 'agenda.create') && <AdminButton tone="primary" disabled={!writes} onClick={() => startForm('create')}>
        <Icon name="plus" size={17}/> Nova consulta</AdminButton>}/>
    <MetricGrid values={[
      { label: 'Consultas de hoje', value: metrics?.consultations ?? '—', icon:'calendar' },
      { label: 'Solicitações pendentes', value: metrics?.pending ?? '—', icon:'plan' },
      { label: 'Na recepção hoje', value: metrics?.reception ?? '—', icon:'heart' },
      { label: 'Em atendimento hoje', value: metrics?.inProgress ?? '—', icon:'clock' },
    ]}/>
    <p className="adm-caption adm-agenda-scope">Escopo do profissional em São Paulo. Pendências à frente em até 35 dias.</p>
    <section className="adm-agenda" aria-label="Agenda Pro">
      <div className="adm-tools">
        <div className="adm-tools-group">
          <AdminButton aria-label="Período anterior" onClick={() => movePeriod(-1)}><span className="adm-flip"><Icon name="chevron" size={15}/></span></AdminButton>
          <AdminButton onClick={() => setFocusDate(dateNow)}>Hoje</AdminButton>
          <AdminButton aria-label="Próximo período" onClick={() => movePeriod(1)}><Icon name="chevron" size={15}/></AdminButton>
          <strong aria-live="polite" className="adm-period">{label}</strong>
        </div>
        <div className="adm-tools-group" role="group" aria-label="Visualização da agenda">
          {(Object.keys(views) as View[]).map((key) => <AdminButton key={key} ref={key === 'dia' ? dayViewButton : undefined}
            aria-pressed={view === key} onClick={() => chooseView(key)}>{views[key]}</AdminButton>)}
        </div>
      </div>
      <form className="adm-tools adm-filter" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setQuery(search.trim()); }}>
        <AdminField label="Profissional" className="adm-compact"><select aria-label="Profissional" value={professional} onChange={(event) => setProfessional(event.target.value)}>
          <option value="">Todos os profissionais</option>{profiles.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
        </select></AdminField>
        <details className="adm-filter-details" open={!mobile || undefined}>
          <summary>Filtros</summary>
          <div className="adm-filter-options">
            <AdminField label="Intervalo da grade" className="adm-compact"><select aria-label="Intervalo da grade" value={step} onChange={(event) => setStep(Number(event.target.value))} disabled={view === 'mes'}>
              {[15, 30, 60].map((size) => <option key={size} value={size}>{size} min</option>)}
            </select></AdminField>
            <AdminField label="Situação" className="adm-compact"><select aria-label="Situação" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Todas as situações</option>{persistedStatuses.map((item) => <option key={item} value={item}>{agendaStatus[item === 'nao-compareceu' ? 'faltou' : item].label}</option>)}
            </select></AdminField>
            <AdminField label="Buscar na agenda" className="adm-compact adm-search"><AdminInput format="search" aria-label="Buscar na agenda" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={80} placeholder="Nome, serviço ou protocolo"/></AdminField>
            <AdminButton type="submit">Buscar</AdminButton>
            <AdminButton onClick={() => { setSearch(''); setQuery(''); setStatus(''); }}>Limpar</AdminButton>
            {permits(profile, 'agenda.blocks') && <AdminButton disabled={!writes} onClick={() => startForm('block')}>Bloquear horário</AdminButton>}
            {permits(profile, 'waiting.suggest') && <AdminButton onClick={() => setPanel({ kind: 'info' })}>Encaixes</AdminButton>}
          </div>
        </details>
      </form>
      <div className="adm-calendar-label">
        {data && !error && <span role="status">{count} {count === 1 ? 'evento' : 'eventos'} {view === 'mes' ? 'na grade mensal' : 'no período'}</span>}
        {canEditHours && <AdminButton onClick={() => editHours()}><Icon name="clock" size={16}/> Jornadas</AdminButton>}
      </div>
      {announcement && <AdminNotice kind="success">{announcement}</AdminNotice>}
      <details className="adm-easy-details adm-calendar-picker"><summary>Calendário auxiliar</summary>
        <MonthGrid dates={monthDates(focusDate)} date={focusDate} today={dateNow} events={[]} selectDay={openDay}/>
      </details>
      {!panel && recovery}
      {error && <div><AdminNotice kind="error">{error}</AdminNotice><AdminButton onClick={refresh}>Tentar novamente</AdminButton></div>}
      {denied ? null : !data ? !error && <p role="status">Carregando agenda…</p> : <>
          {count === 0 && <AdminEmpty title={query || status ? 'Nenhum resultado' : 'Agenda vazia neste período'}
            description={query || status ? 'Tente outro termo ou limpe os filtros.' : 'Use a grade ou a navegação de datas para consultar horários.'}/>}
          {columns.length > 0 && (view === 'mes'
            ? <MonthGrid dates={dates} date={focusDate} today={dateNow} events={shown} selectDay={openDay}/>
            : <AgendaTimeline columns={columns} events={shown} occupied={occupied} windows={windows} step={step} today={dateNow} now={data.now}
              onSelect={(record) => { command.clearMessage(); setPanel({ kind: 'event', record }); setAnnouncement(''); }}
              empty={writes && permits(profile, 'agenda.create') ? (target) => startForm('create', target) : undefined}
              openHours={canEditHours ? editHours : undefined} hoursThrough={hoursThrough}
              onMove={startMove} allowMove={writes && permits(profile, 'agenda.reschedule')}/>)}
          {!columns.length && <AdminEmpty title="Nenhum profissional ativo" description="Não há recursos ativos para este escopo."/>}
        </>}
      <ul className="adm-calendar-legend" aria-label="Legenda de situações">
        {(Object.keys(agendaStatus) as (keyof typeof agendaStatus)[]).map((item) => <li key={item}><StatusTag status={item}/></li>)}
      </ul>
      <p className="adm-caption">{view === 'mes' ? 'O total soma os eventos de cada dia visível, incluindo datas vizinhas.'
        : (mobile && view === 'semana' ? 'Deslize a grade para ver todos os dias. ' : '') +
          'A linha vermelha marca a hora de São Paulo. Nas vagas livres, use ↑ e ↓. Para remarcar sem arrastar, abra o atendimento.'}</p>
    </section>
    <AdminDrawer open={!!panel && !denied} title={panel?.kind === 'event' ? panel.record.title
      : panel?.kind === 'move' ? 'Remarcar consulta' : panel?.kind === 'create' ? 'Nova consulta'
        : panel?.kind === 'block' ? 'Bloquear horário' : panel?.kind === 'hours' ? 'Jornadas da Agenda' : 'Encaixes'}
      close={() => { if (!command.busy) setPanel(undefined); }}>
      {panel && recovery}
      {currentPanel?.kind === 'hours'
        ? lastData?.hoursThrough && permitsAgendaHours(profile) ? <AgendaHours initialDate={currentPanel.date}
            initialProfessional={currentPanel.professionalId} quick={currentPanel.quick} today={dateNow}
            through={lastData.hoursThrough} professionals={profiles} command={command}/>
          : <AdminNotice>{lastData?'As jornadas precisam estar habilitadas nesta instalação.':'Consultando jornadas…'}</AdminNotice>
        : currentPanel?.kind === 'info' && permits(profile,'waiting.suggest')
          ? <WaitingSuggestions today={dateNow} initialDay={focusDate} professional={professional} profile={profile} command={command}/>
          : currentPanel && lastData && <AgendaPanel key={currentPanel.kind} panel={currentPanel} data={lastData} profile={profile} move={startMove}
              initialPatient={initialPatient}
              command={command} close={() => setPanel(undefined)}/>}
    </AdminDrawer>
  </div>;
}
