import { z } from 'zod';
import { clinicalPermissions } from './clinical';
import { documentGrants } from './documents';
import { treatmentGrants } from './treatment';
import { controllerGrants } from './controller';
import { biGrants } from './bi';
import { crmGrants } from './crm';
import { labGrants } from './lab';
import { inventoryGrants } from './inventory';
import { financeGrants } from './finance';

export const profileLabels = {
  administrador: 'Administrador', recepcao: 'Recepção', dentista: 'Dentista', financeiro: 'Financeiro',
} as const;

const permissionSchema = z.enum([
  ...clinicalPermissions,
  ...documentGrants,
  ...treatmentGrants,
  ...financeGrants,
  ...inventoryGrants,
  ...labGrants,
  ...crmGrants,
  ...biGrants,
  ...controllerGrants,
  'portal.identity', 'portal.requests', 'portal.publish',
  'intelligence.read', 'intelligence.manage',
  'patients.read', 'patients.write', 'patients.link', 'patients.history',
  'admin.settings', 'admin.audit', 'admin.finance', 'agenda.read',
  'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.status', 'agenda.reschedule', 'agenda.blocks', 'agenda.unblock', 'agenda.hours',
  'reception.read', 'reception.arrive', 'reception.start', 'reception.finish', 'reception.leave', 'reception.absence', 'reception.correct',
  'requests.read', 'waiting.read', 'waiting.create', 'waiting.update', 'waiting.close', 'waiting.suggest', 'waiting.match',
  'admin.plan.operations', 'admin.plan.clinical', 'admin.plan.documents', 'admin.plan.support', 'admin.plan.intelligence',
]);

export const adminContextSchema = z.discriminatedUnion('estado', [
  z.object({ estado: z.literal('mfa') }).strict(),
  z.object({
    estado: z.literal('autorizado'),
    perfil: z.enum(['administrador', 'recepcao', 'dentista', 'financeiro']),
    profissionalId: z.string().uuid().nullable(),
    permissoes: z.array(permissionSchema),
    noShowGraceMinutes: z.number().int().min(0).max(120).optional(),
    homologacao: z.object({ clinica: z.uuid(), profissional: z.uuid() }).strict().optional(),
    privateOperations: z.object({ clinic: z.uuid(), professional: z.uuid() }).strict().optional(),
  }).strict(),
]);
export type Permission = z.infer<typeof permissionSchema>;
export type AdminProfile = Extract<z.infer<typeof adminContextSchema>, { estado: 'autorizado' }>;

export function adminProfileLabel(profile: AdminProfile) {
  return profile.homologacao ? 'Superadministrador de homologação' : profileLabels[profile.perfil];
}

export function permits(profile: AdminProfile, permission?: Permission) {
  return !permission || profile.permissoes.includes(permission);
}

export function permitsAgendaHours(profile: AdminProfile) {
  return permits(profile, profile.privateOperations ? 'agenda.hours' : 'admin.settings');
}
