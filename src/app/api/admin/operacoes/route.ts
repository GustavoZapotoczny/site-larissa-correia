import { agendaResponse } from '@/lib/admin/agenda-server';
import { adminError, readAdminBody } from '@/lib/admin/http';
import { modulePermissions, operationsRequest } from '@/lib/admin/operations';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'erro') return adminError(503, 'A autorização está indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Sua sessão expirou. Entre novamente.');
  if (access.kind !== 'autorizado' || !permits(access.profile, 'agenda.read')) return adminError(403, 'Sessão sem autorização.');
  if (request.headers.get('origin') !== access.config.origin || new URL(request.url).search ||
    ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) {
    return adminError(403, 'Origem da solicitação inválida.');
  }
  const requestData = await readAdminBody(request, operationsRequest);
  if (!requestData) return adminError(400, 'Confira os filtros informados.');
  if (!permits(access.profile, modulePermissions[requestData.module])) return adminError(403, 'Sessão sem autorização.');
  const client = authClient(access.config, access.token);
  const result = requestData.kind === 'history'
    ? await client.rpc('admin_operational_history', { p_kind: requestData.module, p_id: requestData.id })
    : await client.rpc('admin_operational_read', { p_module: requestData.module, p_filters: requestData.filters });
  return agendaResponse(result.data, result.error, {
    operation: requestData.kind + ':' + requestData.module, remote: !!access.config.remote,
  });
}
