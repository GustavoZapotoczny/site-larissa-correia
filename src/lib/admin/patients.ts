import { z } from 'zod';
import { diaSchema } from '@/lib/agendamento/protocolo-api';
import { journeyTimes } from './agenda-contract';

export const patientId = z.uuid();
const instant = z.iso.datetime({ offset: true });
const phone = z.string().regex(/^\+55[1-9]\d{9,10}$/);
const optional = (max: number) => z.string().trim().max(max);
export const contactPreferences = {
  none: 'Sem preferência', phone: 'Telefone', whatsapp: 'WhatsApp', email: 'E-mail',
} as const;

function validCpf(value: string) {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  const digits = [...value].map(Number);
  return [9, 10].every((index) => {
    const total = digits.slice(0, index).reduce((sum, digit, pos) => sum + digit * (index + 1 - pos), 0);
    return (total * 10 % 11) % 10 === digits[index];
  });
}

export const patientRegistration = z.strictObject({
  name: z.string().trim().min(5).max(100).refine((value) => value.includes(' '), 'Informe nome e sobrenome.'),
  socialName: optional(100), birthDate: diaSchema,
  cpf: z.string().refine((value) => !value || validCpf(value), 'Confira os dígitos do CPF.'),
  phone, email: z.union([z.literal(''), z.email().max(180)]),
  address: optional(220), postalCode: z.string().regex(/^(?:\d{8})?$/),
  guardianName: optional(100), guardianPhone: z.union([z.literal(''), phone]),
  contactPreference: z.enum(['none','phone','whatsapp','email']),
  administrativeNotes: optional(500), active: z.boolean(),
}).refine((data) => !data.guardianPhone || !!data.guardianName, 'Informe o nome do responsável legal.')
  .refine((data) => data.contactPreference !== 'email' || !!data.email, 'Informe o e-mail para essa preferência.');

export const patientRequest = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('list'), search: optional(80), state: z.enum(['','active','inactive','incomplete']),
    page: z.number().int().min(0).max(199) }),
  z.strictObject({ kind: z.literal('profile'), id:patientId }),
  z.strictObject({ kind: z.literal('save'), key: patientId, registration: patientRegistration,
    target: z.strictObject({ id: patientId, version: instant }).optional(), allowDuplicate: z.boolean() }),
]);

export const patientSummary = z.object({
  id: patientId, name: z.string(), socialName: z.string().nullable(), active: z.boolean(),
  complete: z.boolean(), createdAt: instant, updatedAt: instant,
});
export const patientList = z.object({ rows: z.array(patientSummary), more: z.boolean() });
export const patientSaved = z.discriminatedUnion('state', [
  z.object({ state: z.literal('saved'), id: patientId }),
  z.object({ state: z.literal('duplicates'), rows: z.array(patientSummary.pick({ id:true, name:true, socialName:true, active:true })
    .extend({ sameCpf:z.boolean() })) }),
]);
export const patientProfile = patientSummary.extend({
  details: z.object({
    birthDate: diaSchema.nullable(), cpf: z.string().nullable(), phone: z.string().nullable(), email: z.string().nullable(),
    address: z.string().nullable(), postalCode: z.string().nullable(), guardianName: z.string().nullable(),
    guardianPhone: z.string().nullable(), contactPreference: z.enum(['none','phone','whatsapp','email']),
    administrativeNotes: z.string().nullable(),
  }).optional(),
  appointments: z.array(z.object({
    id: patientId, startsAt: instant, service: z.string(), professional: z.string(), status: z.string(),
    journey: journeyTimes.nullable(), upcoming: z.boolean(),
  })).optional(),
  waiting: z.array(z.object({
    id: patientId, service: z.string(), status: z.string(), createdAt: instant, dateFrom: diaSchema, dateThrough: diaSchema,
  })).optional(),
  audit: z.array(z.object({ id: patientId, date: instant, operation: z.string().nullable(), author: z.string() })).optional(),
});

export type PatientProfile = z.infer<typeof patientProfile>;
export type PatientSummary = z.infer<typeof patientSummary>;
export type PatientChoice = Pick<PatientSummary,'id'|'name'|'socialName'>;
export type PatientRequest = z.infer<typeof patientRequest>;
export type PatientRegistration = z.infer<typeof patientRegistration>;
