// Contract for a future transactional outbox. Resolve recipients only in an authorized worker.
export type BookingNotificationIntent = {
  eventId: string;
  appointmentId: string;
  kind: 'confirmacao' | 'lembrete' | 'cancelamento' | 'remarcacao' | 'aviso-administrativo';
  channel: 'whatsapp' | 'email' | 'interno';
};
