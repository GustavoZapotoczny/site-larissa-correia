import type { AgendaStatus } from './agenda';

export function agendaIndicators(events: { date: string; status: AgendaStatus }[], today: string) {
  const todayEvents = events.filter(({ date }) => date === today);
  return {
    consultations: todayEvents.filter(({ status }) => status !== 'bloqueado' && status !== 'cancelado' && status !== 'faltou').length,
    pending: events.filter(({ status }) => status === 'solicitado').length,
    reception: todayEvents.filter(({ status }) => status === 'recepcao').length,
    inProgress: todayEvents.filter(({ status }) => status === 'atendimento').length,
  };
}
