import { fusoAgenda, type DateKey, type MonthKey } from './types';

const ymd = new Intl.DateTimeFormat('en-CA', {
  timeZone: fusoAgenda, year: 'numeric', month: '2-digit', day: '2-digit',
});
const monthLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const dateLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'long' });
const dayLabel = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', dateStyle: 'full' });
const utc = (data: DateKey) => new Date(data + 'T00:00:00Z');
const dateKey = (data: Date) => data.toISOString().slice(0, 10) as DateKey;

export function hojePaulista(agora = new Date()): DateKey {
  const partes = ymd.formatToParts(agora);
  const parte = (tipo: 'year' | 'month' | 'day') => partes.find((item) => item.type === tipo)?.value;
  return `${parte('year')}-${parte('month')}-${parte('day')}` as DateKey;
}

export function mesDe(data: DateKey) {
  return data.slice(0, 7) as MonthKey;
}

export function inicioDoMes(mes: MonthKey): DateKey {
  return `${mes}-01`;
}

export function somarDias(data: DateKey, dias: number) {
  const date = utc(data);
  date.setUTCDate(date.getUTCDate() + dias);
  return dateKey(date);
}

export function somarMeses(mes: MonthKey, meses: number) {
  const date = utc(inicioDoMes(mes));
  date.setUTCMonth(date.getUTCMonth() + meses);
  return mesDe(dateKey(date));
}

export function diasDoMes(mes: MonthKey) {
  const inicio = inicioDoMes(mes);
  const seguinte = inicioDoMes(somarMeses(mes, 1));
  const quantidade = Math.round((utc(seguinte).getTime() - utc(inicio).getTime()) / 86400000);
  return Array.from({ length: quantidade }, (_, indice) => somarDias(inicio, indice));
}

export function diaDaSemana(data: DateKey) {
  return utc(data).getUTCDay();
}

export function nomeDoMes(mes: MonthKey) {
  return monthLabel.format(utc(inicioDoMes(mes)));
}

export function dataPorExtenso(data: DateKey, incluirSemana = false) {
  return (incluirSemana ? dayLabel : dateLabel).format(utc(data));
}
