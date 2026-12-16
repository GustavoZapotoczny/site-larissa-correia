import { z } from 'zod';
import { diaSchema } from '@/lib/agendamento/protocolo-api';

const uuid = z.uuid();
const time = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const version = z.iso.datetime({ offset: true });
const destination = { professionalId: uuid, date: diaSchema, time };
const reference = { id: uuid, version };
const name = z.string().trim().min(5).max(100).refine((value) => value.includes(' '));
const phone = z.string().regex(/^\+55[1-9][0-9]{9,10}$/);
export const waitingReasons = z.enum(['desistencia','solicitacao-resolvida','ajuste-administrativo']);
export const departureReasons = z.enum(['desistencia','reagendamento-necessario','motivo-administrativo']);
export const correctionReasons = z.enum(['erro-de-registro', 'ajuste-de-horario']);
export const journeyMilestoneLabels = { arrival: 'Chegada', started: 'Início', finished: 'Término', departure: 'Saída' } as const;
export const journeyMilestone = z.enum(['arrival', 'started', 'finished', 'departure']);
export const localJourneyTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/);
const contact = z.union([z.strictObject({ name, phone }), z.strictObject({ patientId: uuid })]);
const adjustedDuration = z.number().int().min(10).max(240);
const preferences = {
  serviceId: uuid, professionalId: uuid.nullable(), flexible: z.boolean(),
  from: diaSchema, through: diaSchema, weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  timeFrom: time, timeThrough: time, priority: z.number().int().min(0).max(2),
};
export const persistedStatuses = ['solicitado', 'confirmado', 'concluido', 'bloqueado', 'cancelado', 'nao-compareceu', 'recepcao', 'atendimento', 'saiu-sem-atendimento', 'recusado', 'expirado'] as const;

export const agendaQuery = z.strictObject({
  from: diaSchema.optional(),
  through: diaSchema.optional(),
  profissional: uuid.optional(),
  status: z.enum(persistedStatuses).optional(),
});

export const hoursTarget = z.union([
  z.strictObject({ date: diaSchema }),
  z.strictObject({ weekday: z.number().int().min(0).max(6) }),
]);
const hoursWindows = z.array(z.strictObject({
  start: z.number().int().min(0).max(1439),
  end: z.number().int().min(1).max(1440),
})).max(8);
export const agendaHours = z.object({ windows: hoursWindows, version: uuid.nullable() });

export const agendaCommand = z.union([
  z.strictObject({ op: z.literal('create'), ...destination, serviceId: uuid, duration:adjustedDuration.optional(), ...contact.options[0].shape }),
  z.strictObject({ op: z.literal('create'), ...destination, serviceId: uuid, duration:adjustedDuration.optional(), ...contact.options[1].shape }),
  z.strictObject({ op: z.literal('move'), ...destination, ...reference, via: z.enum(['painel', 'arraste']) }),
  z.strictObject({ op: z.literal('confirm'), ...reference }),
  z.strictObject({ op: z.literal('cancel'), ...reference }),
  z.strictObject({ op: z.literal('block'), ...destination, end: time, reason: z.enum(['folga', 'ferias', 'indisponibilidade']) }),
  z.strictObject({ op: z.literal('unblock'), ...reference }),
  z.strictObject({ op: z.literal('hours-save'), professionalId: uuid, target: hoursTarget,
    version: uuid.nullable(), windows: hoursWindows.nullable() }),
  z.strictObject({ op: z.enum(['arrive','start','finish','depart','no-show']), ...reference }),
  z.strictObject({ op: z.literal('depart-early'), ...reference, reason: departureReasons }),
  z.strictObject({ op: z.literal('journey-correct'), ...reference,
    milestone: journeyMilestone, reason: correctionReasons, localTime: localJourneyTime }),
  z.strictObject({ op: z.literal('wait-create'), ...preferences, ...contact.options[0].shape }),
  z.strictObject({ op: z.literal('wait-create'), ...preferences, ...contact.options[1].shape }),
  z.strictObject({ op: z.literal('wait-update'), ...reference, ...preferences }),
  z.strictObject({ op: z.enum(['wait-cancel','wait-close']), ...reference, reason: waitingReasons }),
  z.strictObject({ op: z.literal('wait-match'), ...reference, ...destination }),
]);

export const commandPermissions = {
  create: 'agenda.create',
  move: 'agenda.reschedule',
  confirm: 'agenda.confirm',
  cancel: 'agenda.cancel',
  block: 'agenda.blocks',
  unblock: 'agenda.unblock',
  'hours-save': 'admin.settings',
  arrive: 'reception.arrive', start: 'reception.start', finish: 'reception.finish', depart: 'reception.leave',
  'depart-early': 'reception.leave', 'no-show': 'reception.absence',
  'journey-correct': 'reception.correct',
  'wait-create': 'waiting.create', 'wait-update': 'waiting.update', 'wait-cancel': 'waiting.close',
  'wait-close': 'waiting.close', 'wait-match': 'waiting.match',
} as const;

export const agendaOperation = z.enum(Object.keys(commandPermissions) as [keyof typeof commandPermissions, ...(keyof typeof commandPermissions)[]]);
export const pendingAgendaAttempt = z.strictObject({ key: uuid, operation: agendaOperation, startedAt: version });
const receipt = z.object({ id: uuid, operation: agendaOperation, status: z.string(), appointmentId: uuid.nullable().optional() });
export const agendaRecovery = z.discriminatedUnion('state', [
  z.object({ state: z.literal('committed'), result: receipt }),
  z.object({ state: z.literal('closed') }),
  z.object({ state: z.literal('unknown') }),
]);

export const agendaRequest = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('command'), key: uuid, command: agendaCommand }),
  pendingAgendaAttempt.extend({ kind: z.literal('recover') }),
  z.strictObject({ kind: z.literal('availability'), serviceId: uuid, professionalId: uuid, date: diaSchema, eventId: uuid.optional(),
    duration:adjustedDuration.optional() }).refine(({eventId,duration})=>!eventId||duration===undefined),
  z.strictObject({ kind: z.literal('hours'), professionalId: uuid, target: hoursTarget }),
]);

export const journeyTimes = z.object({ arrival: version.nullable(), started: version.nullable(),
  finished: version.nullable(), departure: version.nullable(), reason: departureReasons.nullable() });

export const appointmentRecord = z.object({
  id: uuid, version, professionalId: uuid.nullable(), serviceId: uuid.nullable(), startsAt: version, endsAt: version,
  reservedStart: version, reservedEnd: version, title: z.string(), service: z.string(), status: z.enum(persistedStatuses),
  source: z.string(), protocol: z.string().nullable(), kind: z.enum(['appointment', 'block']), journey: journeyTimes.optional(),
});

export const operationalAgenda = z.object({
  source: z.literal('persistido'), today: diaSchema, now: z.number(),
  hoursThrough: diaSchema.optional(),
  customDuration:z.boolean().optional(),
  events: z.array(appointmentRecord),
  professionals: z.array(z.object({ id: uuid, label: z.string() })),
  services: z.array(z.object({ id: uuid, label: z.string(), duration: z.number(), before: z.number(), after: z.number(), professionals: z.array(uuid) })),
  windows: z.array(z.object({ date: diaSchema, professionalId: uuid, start: z.number(), end: z.number() })),
  metrics: z.object({ consultations: z.number(), pending: z.number(), reception: z.number().nullable(), inProgress: z.number().nullable() }),
});

export type AgendaCommand = z.input<typeof agendaCommand>;
export type AgendaHoursTarget = z.infer<typeof hoursTarget>;
export type AgendaHours = z.infer<typeof agendaHours>;
export type AppointmentRecord = z.output<typeof appointmentRecord>;
export type OperationalAgenda = z.output<typeof operationalAgenda>;
export type PendingAgendaAttempt = z.output<typeof pendingAgendaAttempt>;
export type AgendaRecovery = z.output<typeof agendaRecovery>;
