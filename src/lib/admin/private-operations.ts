import 'server-only';
import { z } from 'zod';
import type { AdminProfile, Permission } from './permissions';
import { homologationDatabase } from './remote-preview.ts';
import { remainingMfaSession } from './session-age.ts';

const privatePermissions = new Set<Permission>([
  'agenda.read', 'agenda.create', 'agenda.confirm', 'agenda.cancel', 'agenda.reschedule', 'agenda.hours',
  'reception.read', 'reception.arrive', 'reception.start', 'reception.finish', 'reception.leave',
  'patients.read', 'patients.write', 'patients.link',
]);

const deployment = z.object({
  project: z.string().regex(/^prj_[a-zA-Z0-9]+$/),
  branch: z.string().min(1),
  origin: z.url(),
  database: z.string().regex(/^[a-z0-9]{20}$/),
  operator: z.uuid(), clinic: z.uuid(), professional: z.uuid(),
});

export function privateOperationsConfig() {
  if (process.env.NODE_ENV !== 'production' || process.env.APP_ENV !== 'private-production'
    || process.env.ICON_PRIVATE_OPERATIONS_ENABLED !== 'true'
    || process.env.VERCEL !== '1' || process.env.VERCEL_ENV !== 'production'
    || process.env.VERCEL_GIT_PROVIDER !== 'github'
    || process.env.VERCEL_GIT_REPO_OWNER?.toLowerCase() !== 'gustavozapotoczny'
    || process.env.VERCEL_GIT_REPO_SLUG !== 'site-larissa-correia'
    || process.env.ICON_REMOTE_PREVIEW_ENABLED === 'true' || process.env.ADMIN_TEST_ENABLED === 'true'
    || process.env.BOOKING_TEST_ENABLED !== 'false' || process.env.BOOKING_DEMO_ENABLED !== 'false'
    || process.env.PATIENT_TEST_ENABLED !== 'false'
    || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) return null;

  const parsed = deployment.safeParse({
    project: process.env.ICON_PRIVATE_VERCEL_PROJECT_ID, branch: process.env.ICON_PRIVATE_DEPLOY_REF,
    origin: process.env.ICON_PRIVATE_ORIGIN, database: process.env.ICON_PRIVATE_SUPABASE_PROJECT_REF,
    operator: process.env.ICON_PRIVATE_OPERATOR_ID, clinic: process.env.ICON_PRIVATE_CLINIC_ID,
    professional: process.env.ICON_PRIVATE_PROFESSIONAL_ID,
  });
  if (!parsed.success) return null;
  const {project, branch, origin, database, operator, clinic, professional} = parsed.data;
  const address = new URL(origin);
  const url = `https://${database}.supabase.co`;
  if (process.env.VERCEL_PROJECT_ID !== project || process.env.VERCEL_GIT_COMMIT_REF !== branch
    || address.origin !== origin || origin !== `https://${address.hostname}`
    || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(address.hostname)
    || address.hostname.endsWith('.localhost') || address.hostname.endsWith('.local')
    || process.env.SUPABASE_URL !== url || url === homologationDatabase) return null;

  return {origin, host:address.host, url, issuer:url + '/auth/v1', operator:operator.toLowerCase(),
    clinic:clinic.toLowerCase(), professional:professional.toLowerCase()};
}

export type PrivateOperationsConfig = NonNullable<ReturnType<typeof privateOperationsConfig>>;

// O token é obtido ou conferido pelo Supabase Auth antes de consultar este contexto.
export function privateSessionLevel(config: PrivateOperationsConfig, token: string, userId: string) {
  if (userId !== config.operator) return null;
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (claims?.iss !== config.issuer || claims.sub !== userId || claims.role !== 'authenticated'
      || !z.uuid().safeParse(claims.session_id).success) return null;
    if (claims.aal === 'aal1') return 'aal1';
    if (claims.aal === 'aal2' && (remainingMfaSession(token) ?? 0) > 0) return 'aal2';
  } catch {
    return null;
  }
  return null;
}

export function permitsPrivateProfile(config: PrivateOperationsConfig, profile: AdminProfile) {
  return profile.perfil === 'recepcao' && profile.profissionalId === null && !profile.homologacao
    && profile.privateOperations?.clinic === config.clinic && profile.privateOperations.professional === config.professional
    && profile.permissoes.includes('agenda.read') && profile.permissoes.every(grant => privatePermissions.has(grant));
}
