import { z } from 'zod';
import { diaSchema } from '@/lib/agendamento/protocolo-api';
import { appointmentRecord, journeyMilestone, journeyTimes, type AgendaCommand } from './agenda-contract';

const uuid = z.uuid();
const instant = z.iso.datetime({ offset: true });
export const modulePermissions = {
  reception: 'reception.read', requests: 'requests.read', waiting: 'waiting.read', suggestions: 'waiting.suggest',
} as const;

export const operationsFilter = z.strictObject({
  from: diaSchema.optional(), through: diaSchema.optional(), scheduled: diaSchema.optional(),
  professional: uuid.optional(), service: uuid.optional(), entry: uuid.optional(),
  state: z.string().max(26).optional(), origin: z.literal('web-teste').optional(),
  search: z.string().trim().max(80).optional(), protocol: z.string().trim().toUpperCase().regex(/^TST-[A-F0-9]{32}$/).optional(),
  page: z.number().int().min(0).max(199).optional(),
});
export const operationsRequest = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('read'), module: z.enum(['reception','requests','waiting','suggestions']), filters: operationsFilter }),
  z.strictObject({ kind: z.literal('history'), module: z.enum(['reception','waiting']), id: uuid }),
]);

const response = z.object({
  now: instant, today: diaSchema, more: z.boolean(), metrics: z.record(z.string(), z.number().nullable()),
  professionals: z.array(z.object({ id: uuid, label: z.string() })),
  services: z.array(z.object({ id: uuid, label: z.string(), duration: z.number(), professionals: z.array(uuid) })),
});
export const operationalAppointment = appointmentRecord.extend({
  journey: journeyTimes, professional: z.string(), receivedAt: instant, confirmedAt: instant.nullable(),
  bookingStatus: z.string(), rescheduled: z.boolean(),
});
export const waitingEntry = z.object({
  id: uuid, version: instant, title: z.string(), serviceId: uuid, service: z.string(), professionalId: uuid.nullable(),
  professional: z.string().nullable(), flexible: z.boolean(), from: diaSchema, through: diaSchema, weekdays: z.array(z.number()),
  timeFrom: z.string(), timeThrough: z.string(), priority: z.number(), createdAt: instant, matchedAt: instant.nullable(),
  reason: z.string().nullable(), appointmentId: uuid.nullable(), appointmentStart: instant.nullable(),
  status: z.enum(['aguardando','encaixado','cancelado','encerrado','expirado']),
});
export const suggestion = z.object({
  id: uuid, version: instant, title: z.string(), serviceId: uuid, service: z.string(), professionalId: uuid,
  professional: z.string(), date: diaSchema, startsAt: instant, endsAt: instant, time: z.string(), duration: z.number(),
  before: z.number(), after: z.number(), createdAt: instant, preferred: z.boolean(), flexible: z.boolean(), priority: z.number(),
});
export const operationsAppointments = response.extend({ rows: z.array(operationalAppointment) });
export const operationsWaiting = response.extend({ rows: z.array(waitingEntry) });
export const operationsSuggestions = response.extend({ rows: z.array(suggestion) });
export const operationalHistory = z.array(z.object({ key: z.string(), date: instant, operation: z.string(),
  previous: z.string().nullable(), status: z.string(), reason: z.string().nullable(),
  milestone: journeyMilestone.nullish(), before: instant.nullish(), after: instant.nullish() }));

export type OperationsFilters = z.infer<typeof operationsFilter>;
export type OperationalAppointment = z.infer<typeof operationalAppointment>;
export type WaitingEntry = z.infer<typeof waitingEntry>;
export type Suggestion = z.infer<typeof suggestion>;

export const operationLabels: Record<AgendaCommand['op'], string> = {
  create: 'Criação de consulta', confirm: 'Confirmação', move: 'Remarcação',
  cancel: 'Cancelamento de consulta', block: 'Criação de bloqueio', unblock: 'Liberação de bloqueio',
  'hours-save': 'Configuração de jornada',
  arrive: 'Registro de chegada', start: 'Início do atendimento', finish: 'Conclusão do atendimento',
  depart: 'Registro de saída', 'depart-early': 'Saída sem atendimento', 'no-show': 'Registro de não comparecimento',
  'journey-correct': 'Correção administrativa de horário',
  'wait-create': 'Inclusão na lista de espera', 'wait-update': 'Alteração de preferências', 'wait-cancel': 'Cancelamento na lista',
  'wait-close': 'Encerramento na lista', 'wait-match': 'Confirmação de encaixe',
};
