import { diaDaSemana, hojePaulista, somarDias } from '@/lib/agendamento/calendar';
import type { DateKey } from '@/lib/agendamento/types';
import type { AppointmentRecord, OperationalAgenda } from './agenda-contract';

export const agendaStatus = {
  solicitado: { label: 'Solicitado', icon: 'plan' },
  confirmado: { label: 'Confirmado', icon: 'check' },
  recepcao: { label: 'Na recepção', icon: 'clock' },
  atendimento: { label: 'Em atendimento', icon: 'tooth' },
  concluido: { label: 'Concluído', icon: 'check' },
  bloqueado: { label: 'Bloqueado', icon: 'info' },
  cancelado: { label: 'Cancelado', icon: 'close' },
  faltou: { label: 'Não compareceu', icon: 'info' },
  recusado: { label: 'Recusado', icon: 'close' },
  'saiu-sem-atendimento': { label: 'Saiu sem atendimento', icon: 'arrow' },
  expirado: { label: 'Expirado', icon: 'clock' },
} as const;

export type AgendaStatus = keyof typeof agendaStatus;
export type VisualEvent = {
  record: AppointmentRecord; date: DateKey; start: number; end: number; reservedStart: number; reservedEnd: number;
};
export type Destination = { date: DateKey; professionalId: string; time: string };
export type Column = { date: DateKey; id: string; label: string };
export type Window = OperationalAgenda['windows'][number];

const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const formatHour = (minute: number) => [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, '0')).join(':');
export const timeInSaoPaulo = (value: string) => timeFormatter.format(new Date(value));
export const minutesFromTime = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
export const statusOf = (status: AppointmentRecord['status']): AgendaStatus => status === 'nao-compareceu' ? 'faltou' : status;
export const canMove = ({ status }: AppointmentRecord) => status === 'solicitado' || status === 'confirmado';
export const blocksCapacity = (record: AppointmentRecord) => canMove(record) || record.kind === 'block' ||
  record.status === 'recepcao' || record.status === 'atendimento' || record.status === 'saiu-sem-atendimento' ||
  (record.status === 'concluido' && Boolean(record.journey?.arrival));

export function mondayOf(date: DateKey) {
  return somarDias(date, -((diaDaSemana(date) + 6) % 7));
}

export function minuteInDay(value: string, day: DateKey) {
  const instant = new Date(value);
  const local = hojePaulista(instant);
  if (local < day) return 0;
  if (local > day) return 1440;
  return minutesFromTime(timeFormatter.format(instant));
}

export function eventOnDay(record: AppointmentRecord, date: DateKey): VisualEvent | null {
  const start = minuteInDay(record.startsAt, date);
  const end = minuteInDay(record.endsAt, date);
  if (end <= start) return null;
  return { record, date, start, end,
    reservedStart: minuteInDay(record.reservedStart, date), reservedEnd: minuteInDay(record.reservedEnd, date) };
}

export const agendaReference = (id: string) => id.replaceAll('-', '').slice(0, 12);
