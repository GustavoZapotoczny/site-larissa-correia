import 'server-only';
import { createClient, type Session, type User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import type { Database } from '@/lib/agendamento/server/database.types';
import { adminConfig, type AdminConfig } from './config';
import { adminContextSchema, permits, type AdminProfile, type Permission } from './permissions';
import { permitsPrivateProfile, privateSessionLevel } from './private-operations';
import { permitsPreviewProfile } from './remote-preview';
import { adminMfaSessionSeconds, remainingMfaSession } from './session-age';

function sessionCookieNames(config: AdminConfig) {
  return config.privateOperations
    ? { access: '__Host-icon_private_access', refresh: '__Host-icon_private_refresh' }
    : { access: 'icon_admin_access', refresh: 'icon_admin_refresh' };
}

export function authClient(config: AdminConfig, jwt?: string) {
  return createClient<Database, 'booking_api'>(config.url, config.publishable, {
    db: { schema: 'booking_api' },
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      ...(jwt ? { headers: { Authorization: 'Bearer ' + jwt } } : {}),
      fetch: (target, init) => {
        const timeout = AbortSignal.timeout(8000);
        return fetch(target, {
          ...init, cache: 'no-store', redirect: 'error',
          signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
        });
      },
    },
  });
}

export async function sessionTokens(config: AdminConfig) {
  const jar = await cookies();
  const names = sessionCookieNames(config);
  return {
    access_token: jar.get(names.access)?.value ?? '',
    refresh_token: jar.get(names.refresh)?.value ?? '',
  };
}

export async function saveSession(config: AdminConfig, session: Pick<Session, 'access_token' | 'refresh_token' | 'expires_in'>, aal2: boolean) {
  const jar = await cookies();
  const names = sessionCookieNames(config);
  const remaining = aal2 ? remainingMfaSession(session.access_token) : null;
  const accessAge = Math.min(session.expires_in, aal2 ? (remaining ?? adminMfaSessionSeconds) : 900);
  const options = { httpOnly: true, secure: config.secure, sameSite: 'lax' as const, path: '/' };
  jar.set(names.access, session.access_token, { ...options, maxAge: accessAge });
  jar.set(names.refresh, session.refresh_token, { ...options, maxAge: remaining ?? accessAge });
}

export async function clearSession(config: AdminConfig) {
  const jar = await cookies();
  const names = sessionCookieNames(config);
  const options = { path: '/', maxAge: 0, httpOnly: true, secure: config.secure, sameSite: 'lax' as const };
  jar.set(names.access, '', options);
  jar.set(names.refresh, '', options);
}

export async function portalConfig() {
  const config = adminConfig();
  if (!config || (await headers()).get('host') !== config.host) notFound();
  return config;
}

export async function readAdminContext(config: AdminConfig, token: string, userId: string) {
  if (config.remote && userId !== config.remote.owner && userId !== config.remote.dentist) return { kind: 'negado' } as const;
  const privateLevel = config.privateOperations ? privateSessionLevel(config.privateOperations, token, userId) : null;
  if (config.privateOperations && !privateLevel) return { kind: 'negado' } as const;
  const { data, error } = await authClient(config, token).rpc('admin_context');
  if (error) return { kind: 'erro' } as const;
  if (data === null) return { kind: 'negado' } as const;
  const result = adminContextSchema.safeParse(data);
  if (!result.success) return { kind: 'erro' } as const;
  if (config.privateOperations) {
    const authorized = result.data.estado === 'mfa' ? privateLevel === 'aal1'
      : privateLevel === 'aal2' && permitsPrivateProfile(config.privateOperations, result.data);
    return authorized ? { kind: 'ok', context: result.data } as const : { kind: 'negado' } as const;
  }
  if (result.data.estado === 'autorizado' && (result.data.privateOperations || (!config.remote && result.data.homologacao))) {
    return { kind: 'negado' } as const;
  }
  if (config.remote && result.data.estado === 'autorizado' && !permitsPreviewProfile(config.remote, userId, result.data)) {
    return { kind: 'negado' } as const;
  }
  return { kind: 'ok', context: result.data } as const;
}

type Access =
  | { kind: 'fechado' | 'login' | 'expirado' | 'negado' | 'erro' }
  | { kind: 'mfa'; user: User; config: AdminConfig }
  | { kind: 'autorizado'; profile: AdminProfile; user: User; config: AdminConfig; token: string };

export const getAccess = cache(async (): Promise<Access> => {
  const config = adminConfig();
  if (!config || (await headers()).get('host') !== config.host) return { kind: 'fechado' };
  const tokens = await sessionTokens(config);
  if (!tokens.access_token || !tokens.refresh_token) return { kind: tokens.refresh_token ? 'expirado' : 'login' };
  try {
    const { data: { user }, error } = await authClient(config).auth.getUser(tokens.access_token);
    if (error) return { kind: [400, 401, 403].includes(error.status ?? 0) ? 'expirado' : 'erro' };
    if (!user || remainingMfaSession(tokens.access_token) === 0) return { kind: 'expirado' };
    const decision = await readAdminContext(config, tokens.access_token, user.id);
    if (decision.kind !== 'ok') return decision;
    if (decision.context.estado === 'mfa') return { kind: 'mfa', user, config };
    return { kind: 'autorizado', profile: decision.context, user, config, token: tokens.access_token };
  } catch {
    return { kind: 'erro' };
  }
});

export async function requireAdmin(permission?: Permission) {
  const access = await getAccess();
  switch (access.kind) {
    case 'autorizado':
      if (!permits(access.profile, permission)) redirect('/admin/acesso-negado');
      return access;
    case 'fechado': notFound();
    case 'login': redirect('/admin/login');
    case 'expirado': redirect('/admin/login?sessao=expirada');
    case 'mfa': redirect('/admin/mfa');
    case 'negado': redirect('/admin/acesso-negado');
    default: redirect('/admin/indisponivel');
  }
}
