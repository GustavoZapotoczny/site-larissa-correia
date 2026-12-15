import 'server-only';
import { z } from 'zod';
import type { AdminProfile } from './permissions';
import { privateEditionGrants } from './private-grants.mjs';
import { homologationGrants } from './homologation-grants.mjs';

export const homologationDatabase = 'https://iqthqceiwjhxgdhbbroi.supabase.co';

export function remotePreview() {
  if (process.env.NODE_ENV !== 'production' || process.env.VERCEL !== '1'
    || process.env.VERCEL_ENV !== 'preview' || process.env.APP_ENV !== 'homologation'
    || process.env.ICON_REMOTE_PREVIEW_ENABLED !== 'true'
    || process.env.VERCEL_GIT_PROVIDER !== 'github'
    || process.env.VERCEL_GIT_REPO_OWNER?.toLowerCase() !== 'gustavozapotoczny'
    || process.env.VERCEL_GIT_REPO_SLUG !== 'site-larissa-correia'
    || process.env.VERCEL_GIT_COMMIT_REF !== 'feature/v25-total-assurance'
    || process.env.SUPABASE_URL !== homologationDatabase) return null;

  const host = process.env.VERCEL_BRANCH_URL;
  if (!host || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/.test(host)
    || process.env.ICON_REMOTE_PREVIEW_ORIGIN !== 'https://' + host) return null;

  const ids = z.object({ owner: z.uuid(), dentist: z.uuid(), professional: z.uuid(), clinic: z.uuid() }).safeParse({
    owner: process.env.ICON_HOMOLOGATION_OWNER_ID,
    dentist: process.env.ICON_HOMOLOGATION_DENTIST_ID,
    professional: process.env.ICON_HOMOLOGATION_PROFESSIONAL_ID,
    clinic: process.env.ICON_HOMOLOGATION_CLINIC_ID,
  });
  if (!ids.success || ids.data.owner.toLowerCase() === ids.data.dentist.toLowerCase()) return null;
  return {
    host, origin: 'https://' + host, owner: ids.data.owner.toLowerCase(), dentist: ids.data.dentist.toLowerCase(),
    professional: ids.data.professional.toLowerCase(), clinic: ids.data.clinic.toLowerCase(),
    publicBookingClosed: process.env.BOOKING_TEST_ENABLED === 'false',
  };
}

export function permitsPreviewProfile(config: NonNullable<ReturnType<typeof remotePreview>>, user: string, profile: AdminProfile) {
  if (profile.homologacao) {
    return user === config.owner && profile.perfil === 'administrador' && profile.profissionalId === null
      && profile.homologacao.clinica === config.clinic && profile.homologacao.profissional === config.professional
      && config.publicBookingClosed
      && profile.permissoes.every((grant) => privateEditionGrants.owner.includes(grant) || homologationGrants.includes(grant));
  }
  if (user === config.owner) {
    return profile.perfil === 'administrador' && profile.profissionalId === null
      && profile.permissoes.every((permission) => privateEditionGrants.owner.includes(permission));
  }
  return user === config.dentist && profile.perfil === 'dentista' && profile.profissionalId === config.professional
    && profile.permissoes.every((permission) => privateEditionGrants.dentist.includes(permission));
}

export function safePreviewAuthSettings(value: unknown) {
  return z.object({ disable_signup: z.literal(true),
    external: z.object({ email: z.literal(true), anonymous_users: z.literal(false) }),
  }).safeParse(value).success;
}
