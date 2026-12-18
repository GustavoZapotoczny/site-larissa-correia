import { z } from 'zod';
import { adminConfig } from '@/lib/admin/config';
import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { authClient, clearSession, getAccess, readAdminContext, saveSession, sessionTokens } from '@/lib/admin/session';
import { revokeAdminSession } from '@/lib/admin/logout';
import { safePreviewAuthSettings } from '@/lib/admin/remote-preview';
import { remainingMfaSession } from '@/lib/admin/session-age';

export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
}).strict();
const verifySchema = z.object({ factor: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).strict();

function authError(status?: number) {
  return status === 429 ? adminError(429, 'Muitas tentativas. Aguarde alguns instantes e tente novamente.')
    : status === undefined || status >= 500 ? adminError(503, 'A autenticação está indisponível. Tente novamente.')
    : null;
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const config = adminConfig();
  if (!config || request.headers.get('host') !== config.host) return adminError(404, 'Área indisponível.');
  if (request.headers.get('origin') !== config.origin || ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '')
    || new URL(request.url).search) return adminError(403, 'Origem da solicitação inválida.');

  try {
    const { action } = await params;
    if (action === 'login') {
      const payload = await readAdminBody(request, loginSchema);
      if (!payload) return adminError(400, 'Confira o e-mail e a senha informados.');
      if (config.remote || config.privateOperations) {
        const settings = await fetch(config.url + '/auth/v1/settings', {
          headers: { apikey: config.publishable }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
        });
        if (!settings.ok || !safePreviewAuthSettings(await settings.json())) {
          return adminError(503, 'A configuração de autenticação está indisponível.');
        }
      }
      const client = authClient(config);
      const { data, error } = await client.auth.signInWithPassword(payload);
      if (error || !data.session || !data.user) return authError(error?.status) ?? adminError(401, 'E-mail ou senha inválidos.');
      const decision = await readAdminContext(config, data.session.access_token, data.user.id);
      if (decision.kind !== 'ok') {
        await client.auth.signOut({ scope: 'local' });
        await clearSession(config);
        return decision.kind === 'negado' ? adminError(401, 'E-mail ou senha inválidos.')
          : adminError(503, 'A autorização está indisponível. Tente novamente.');
      }
      // Password login is only an entry point to the second-factor flow.
      if (decision.context.estado !== 'mfa') return adminError(403, 'Inicie uma nova sessão de autenticação.');
      await saveSession(config, data.session, false);
      return adminJson({ destino: '/admin/mfa' });
    }

    if (action === 'logout') {
      const tokens = await sessionTokens(config);
      let estado;
      try {
        estado = await revokeAdminSession(tokens, (token) => authClient(config, token).auth.admin.signOut(token, 'local'));
      } finally {
        await clearSession(config);
      }
      const evento = { acao: 'admin.logout', resultado: estado };
      if (estado === 'local') console.warn(evento);
      else console.info(evento);
      return adminJson({ estado, destino: '/admin/login?sessao=' + estado });
    }

    if (action === 'refresh') {
      const { refresh_token } = await sessionTokens(config);
      const expired = () => adminError(401, 'Sua sessão terminou. Entre novamente e confirme o segundo fator.');
      if (!refresh_token) return expired();
      const { data, error } = await authClient(config).auth.refreshSession({ refresh_token });
      if (error || !data.session || !data.user) return authError(error?.status) ?? expired();
      if (!(Number(remainingMfaSession(data.session.access_token)) > 0)) return expired();
      const decision = await readAdminContext(config, data.session.access_token, data.user.id);
      if (decision.kind === 'erro') return adminError(503, 'Não foi possível validar a sessão agora.');
      if (decision.kind !== 'ok' || decision.context.estado !== 'autorizado') return expired();
      await saveSession(config, data.session, true);
      return adminJson({ estado: 'renovada' });
    }

    if (action !== 'enroll' && action !== 'verify') return adminError(404, 'Operação indisponível.');
    const access = await getAccess();
    if (access.kind === 'erro') return adminError(503, 'A autenticação está indisponível. Tente novamente.');
    if (access.kind !== 'mfa') return adminError(401, 'A sessão de verificação expirou ou já foi encerrada.');

    const client = authClient(config);
    const { error: sessionError } = await client.auth.setSession(await sessionTokens(config));
    if (sessionError) return authError(sessionError.status) ?? adminError(401, 'A sessão de verificação expirou.');

    if (action === 'enroll') {
      if (access.user.factors?.some((factor) => factor.factor_type === 'totp' && factor.status === 'verified')) {
        return adminError(409, 'Já existe um autenticador cadastrado. Reabra a tela para usar o código.');
      }
      for (const factor of access.user.factors ?? []) {
        if (factor.factor_type === 'totp' && factor.status === 'unverified' && factor.friendly_name === 'ICON Management') {
          const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
          if (error) return authError(error.status) ?? adminError(409, 'Não foi possível reiniciar a configuração. Reabra esta tela.');
        }
      }
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ICON Management', issuer: 'ICON Smile Clinic' });
      if (error || !data) return authError(error?.status) ?? adminError(409, 'A configuração ficou incompleta. Tente reabrir esta tela.');
      const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '');
      return adminJson({ factor: data.id, qr: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'), secret: data.totp.secret });
    }

    const payload = await readAdminBody(request, verifySchema);
    if (!payload) return adminError(400, 'Digite os seis dígitos do autenticador.');
    if (!access.user.factors?.some((factor) => factor.factor_type === 'totp' && factor.id === payload.factor)) {
      return adminError(403, 'Autenticador indisponível para esta sessão.');
    }
    const { data, error } = await client.auth.mfa.challengeAndVerify({ factorId: payload.factor, code: payload.code });
    if (error || !data) return authError(error?.status) ?? adminError(422, 'Código inválido ou expirado. Use um código atual do autenticador.');
    const decision = await readAdminContext(config, data.access_token, access.user.id);
    if (decision.kind !== 'ok' || decision.context.estado !== 'autorizado') {
      await clearSession(config);
      return adminError(403, 'Não foi possível autorizar esta sessão. Entre novamente.');
    }
    const audit = await authClient(config, data.access_token).rpc('admin_register_access');
    if (audit.error || audit.data !== true) {
      await clearSession(config);
      return adminError(503, 'Não foi possível registrar a sessão. Entre novamente.');
    }
    await saveSession(config, data, true);
    return adminJson({ destino: '/admin' });
  } catch {
    return adminError(503, 'A autenticação está indisponível. Tente novamente.');
  }
}
