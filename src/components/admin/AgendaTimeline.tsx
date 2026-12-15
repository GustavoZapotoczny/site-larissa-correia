'use client';

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@/components/home/Icon';
import { dataPorExtenso, diaDaSemana } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import { agendaStatus, blocksCapacity, canMove, eventOnDay, formatHour, minutesFromTime, statusOf,
  type Column, type Destination, type Window } from '@/lib/admin/agenda';
import type { AppointmentRecord } from '@/lib/admin/agenda-contract';

const weekdays = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
type Drag = { event: AppointmentRecord; x: number; y: number; moved: boolean };

function stepThroughSlots(event: KeyboardEvent<HTMLButtonElement>) {
  if (!['ArrowUp','ArrowDown'].includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.closest('.adm-cal-track')?.querySelectorAll<HTMLButtonElement>('.adm-cal-cell button') ?? []);
  buttons[buttons.indexOf(event.currentTarget) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
  event.preventDefault();
}

export function AgendaTimeline({ columns, events, occupied, windows, step, today, now, onSelect, empty, openHours, hoursThrough, onMove, allowMove }: {
  columns: Column[]; events: AppointmentRecord[]; occupied: AppointmentRecord[]; windows: Window[]; step: number;
  today: DateKey; now: number; onSelect: (event: AppointmentRecord) => void; empty?: (target: Destination) => void;
  openHours?: (target: { date: DateKey; professionalId: string }) => void; hoursThrough?: DateKey;
  onMove: (item: AppointmentRecord, target?: Destination) => void; allowMove: boolean;
}) {
  const [preview, setPreview] = useState<Destination>();
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const scrollFrame = useRef(0);
  const ignoreClick = useRef(false);
  useEffect(() => () => cancelAnimationFrame(scrollFrame.current), []);
  const visible = columns.flatMap(({ date }) => events.map((event) => eventOnDay(event, date))
    .filter((event) => event !== null).filter((event) => event.record.kind === 'appointment'));
  const opening = Math.floor(Math.min(480, ...windows.map(({ start }) => start), ...visible.map(({ start }) => start)) / step) * step;
  const closing = Math.ceil(Math.max(1080, ...windows.map(({ end }) => end), ...visible.map(({ end }) => end)) / step) * step;
  const hours = closing - opening;
  const slots = Array.from({ length: hours / step }, (_, index) => opening + step * index);
  const measure = (value: number) => (value - opening) / hours * 100 + '%';
  const canScheduleAt = (date:DateKey, time:number) => date > today || (date === today && time >= now);

  function targetAt(x: number, y: number): Destination | undefined {
    const track = document.elementFromPoint(x, y)?.closest<HTMLElement>('.adm-cal-track');
    if (!track?.dataset.date || !track.dataset.professional || !viewport.current?.contains(track)) return;
    const rect = track.getBoundingClientRect();
    const position = Math.floor((y - rect.top) / rect.height * slots.length);
    const date = track.dataset.date as DateKey;
    if (position < 0 || position >= slots.length || !canScheduleAt(date,slots[position])) return;
    return { date, professionalId: track.dataset.professional, time: formatHour(slots[position]) };
  }

  function startDrag(pointer: PointerEvent<HTMLButtonElement>, record: AppointmentRecord) {
    if (!pointer.isPrimary || pointer.button !== 0) return;
    ignoreClick.current = false;
    drag.current = { event: record, x: pointer.clientX, y: pointer.clientY, moved: false };
    pointer.currentTarget.setPointerCapture(pointer.pointerId);
  }

  function trackDrag(pointer: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || (!current.moved && Math.hypot(pointer.clientX - current.x, pointer.clientY - current.y) < 8)) return;
    current.moved = true;
    const {clientX:x, clientY:y} = pointer;
    cancelAnimationFrame(scrollFrame.current);
    setPreview(targetAt(x,y));
    const region = viewport.current;
    if (!region) return;
    const rect = region.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return;
    const distance = Math.min(48, rect.width / 5);
    const direction = x > rect.right - distance ? 1 : x < rect.left + distance ? -1 : 0;
    if (!direction) return;
    const scroll = () => {
      const left = region.scrollLeft;
      region.scrollLeft += direction * 12;
      if (region.scrollLeft === left) return;
      setPreview(targetAt(x,y));
      scrollFrame.current = requestAnimationFrame(scroll);
    };
    scrollFrame.current = requestAnimationFrame(scroll);
  }

  function finishDrag(pointer: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    cancelAnimationFrame(scrollFrame.current);
    setPreview(undefined);
    ignoreClick.current = current.moved;
    if (current.moved) {
      const destination = targetAt(pointer.clientX,pointer.clientY);
      if (destination) onMove(current.event, destination);
    }
  }

  function cancelDrag() {
    if (!drag.current) return;
    ignoreClick.current = drag.current.moved;
    drag.current = null;
    cancelAnimationFrame(scrollFrame.current);
    setPreview(undefined);
  }

  return <div className="adm-cal-scroll" ref={viewport} role="region" aria-label="Grade de horários da agenda" tabIndex={0}
    onKeyDown={(event) => { if (event.key === 'Escape') cancelDrag(); }}>
    <div className="adm-timeline" style={{ '--columns': columns.length, '--timeline-height': 38 * slots.length + 'px' } as CSSProperties}>
      <div className="adm-cal-corner">Hora<br/>BRT</div>
      {columns.map(({ date, id, label }) => {
        const closed = !windows.some((window) => window.date === date && window.professionalId === id);
        return <div key={date + id} className="adm-cal-day" data-today={date === today} data-date={date}>
          <span>{weekdays[diaDaSemana(date)]}</span><b>{date.slice(-2)}</b><small>{label}</small>
          {closed && (openHours && hoursThrough && date >= today && date <= hoursThrough
            ? <button type="button" className="adm-cal-open-hours" aria-label={'Abrir horários em ' + dataPorExtenso(date) + ' · ' + label}
                onClick={() => openHours({date,professionalId:id})}><Icon name="plus" size={13}/> Abrir horários</button>
            : <small>Sem jornada</small>)}
        </div>;
      })}
      <div className="adm-cal-hours">{slots.map((slot) => <span key={slot}>{formatHour(slot)}</span>)}</div>
      {columns.map(({ date, id }) => {
        const overlap = (item: AppointmentRecord) => item.professionalId === null || item.professionalId === id;
        const rows = events.filter(overlap).map((item) => eventOnDay(item, date)).filter((item) => item !== null);
        const reservations = occupied.filter((item) => overlap(item) && blocksCapacity(item))
          .map((item) => eventOnDay(item, date)).filter((item) => item !== null);
        const active = windows.filter((window) => window.professionalId === id && window.date === date);
        const inWindow = (time: number) => active.some((window) => window.start <= time && window.end > time);
        const free = slots.filter((time) => canScheduleAt(date,time) && inWindow(time)
          && !reservations.some(({ reservedStart, reservedEnd }) => time >= reservedStart && time < reservedEnd));
        const overlapsSlot = (time: number, start: number, end: number) => start < time + step && end > time;
        const slotsBesideEvents = empty ? free.filter((time) => rows.some(({ start, end }) => overlapsSlot(time, start, end))) : [];
        const target = preview?.date === date && preview.professionalId === id ? minutesFromTime(preview.time) : undefined;
        const duration = drag.current ? (Date.parse(drag.current.event.endsAt) - Date.parse(drag.current.event.startsAt)) / 60000 : 0;
        const clear = target !== undefined && active.some((window) => window.start <= target && window.end >= target + duration)
          && !reservations.some(({ record, reservedStart, reservedEnd }) =>
            record.id !== drag.current?.event.id && reservedStart < target + duration && target < reservedEnd);
        return <div key={date + id} className="adm-cal-track" data-date={date} data-professional={id}>
          {slots.map((time) => <div className="adm-cal-cell" key={time} data-break={!inWindow(time)} data-slot-beside-event={slotsBesideEvents.includes(time)}>
            {!inWindow(time) && inWindow(time - step) && <span>Fora da jornada / pausa</span>}
            {empty && free.includes(time) && <button type="button" tabIndex={time === free[0] ? 0 : -1}
              onKeyDown={stepThroughSlots} onClick={() => empty({ date, professionalId: id, time: formatHour(time) })}
              aria-label={'Nova consulta em ' + date + ' às ' + formatHour(time)}><Icon name="plus" size={13}/></button>}
          </div>)}
          {date === today && now >= opening && now <= closing && <span className="adm-now-line" aria-hidden="true" style={{ top: measure(now) }}/>}
          {rows.map(({ record, start, end, reservedStart, reservedEnd }) => {
            const status = statusOf(record.status);
            const movable = allowMove && canMove(record);
            return <div key={record.id} className="adm-cal-event" data-status={status} data-id={record.id} data-reserved={blocksCapacity(record)}
              data-slot-beside-event={slotsBesideEvents.some((time) => overlapsSlot(time, start, end))}
              style={{ top: measure(Math.max(opening, start)), height: (Math.min(closing, end) - Math.max(opening, start)) / hours * 100 + '%' }}>
              <button className="adm-event-open" type="button" onClick={() => onSelect(record)}
                aria-label={record.title + ', ' + agendaStatus[status].label + ', ' + formatHour(start) + ' a ' + formatHour(end)}>
                <strong>{record.title}</strong><span>{formatHour(start)}–{formatHour(end)} · {record.service}</span>
                <small>{agendaStatus[status].label}{reservedStart !== start || reservedEnd !== end ? ' · inclui preparo/finalização' : ''}</small>
              </button>
              {movable && <button className="adm-drag-handle" type="button" aria-label={'Arrastar ou remarcar ' + record.title}
                onPointerDown={(event) => startDrag(event, record)} onPointerMove={trackDrag} onPointerUp={finishDrag}
                onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
                onClick={(event) => { if (!ignoreClick.current || event.detail === 0) onMove(record); ignoreClick.current = false; }}>⠿</button>}
            </div>;
          })}
          {target !== undefined && <div className="adm-drag-target" data-clear={clear}
            style={{ top: measure(target), height: Math.min(duration, closing - target) / hours * 100 + '%' }}>
            {formatHour(target)} · {clear ? 'Verificar disponibilidade' : 'Possível conflito'}
          </div>}
        </div>;
      })}
    </div>
  </div>;
}
