import { hojePaulista, somarDias } from '@/lib/agendamento/calendar';
import { agendaQuery, agendaRequest, commandPermissions } from '@/lib/admin/agenda-contract';
import { mondayOf } from '@/lib/admin/agenda';
import { agendaResponse } from '@/lib/admin/agenda-server';
import { adminError, readAdminBody } from '@/lib/admin/http';
import { permits, permitsAgendaHours } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

async function accessAgenda() {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'erro') return adminError(503, 'A autorização está indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Sua sessão expirou. Entre novamente.');
  if (access.kind !== 'autorizado' || !permits(access.profile, 'agenda.read')) return adminError(403, 'Sessão sem autorização.');
  return access;
}

export async function GET(request: Request) {
  const access = await accessAgenda();
  if (access instanceof Response) return access;
  const params = new URL(request.url).searchParams;
  const query = agendaQuery.safeParse(Object.fromEntries(params));
  if (!query.success || params.size !== new Set(params.keys()).size || Boolean(query.data.from) !== Boolean(query.data.through)) {
    return adminError(400, 'Filtro inválido.');
  }
  const { from, through, profissional, status } = query.data;
  const first = mondayOf(hojePaulista());
  const result = await authClient(access.config, access.token).rpc('admin_agenda_read', {
    p_from: from ?? first, p_through: through ?? somarDias(first, 6), p_professional: profissional, p_status: status,
  });
  return agendaResponse(result.data, result.error, { operation: 'read', remote: !!access.config.remote });
}

export async function POST(request: Request) {
  const access = await accessAgenda();
  if (access instanceof Response) return access;
  if (request.headers.get('origin') !== access.config.origin ||
    ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '') || new URL(request.url).search) {
    return adminError(403, 'Origem da solicitação inválida.');
  }
  const data = await readAdminBody(request, agendaRequest);
  if (!data) return adminError(400, 'Confira os campos da agenda.');
  const client = authClient(access.config, access.token);
  const remote = !!access.config.remote;
  if (data.kind === 'hours') {
    if (!permitsAgendaHours(access.profile)) return adminError(403, 'Sessão sem autorização.');
    const result = await client.rpc('admin_agenda_hours', { p_professional: data.professionalId, p_target: data.target });
    return agendaResponse(result.data, result.error, { operation: 'hours', remote });
  }
  if (data.kind === 'availability') {
    if (!permits(access.profile, data.eventId ? 'agenda.reschedule' : 'agenda.create')) return adminError(403, 'Sessão sem autorização.');
    const args={p_service:data.serviceId,p_professional:data.professionalId,p_date:data.date};
    const result=data.duration===undefined
      ? await client.rpc('admin_agenda_availability',{...args,p_event:data.eventId})
      : await client.rpc('admin_agenda_adjusted_availability',{...args,p_duration:data.duration});
    return agendaResponse(result.data, result.error, { operation: 'availability', remote });
  }
  if (data.kind === 'recover') {
    if (!(data.operation === 'hours-save' ? permitsAgendaHours(access.profile) : permits(access.profile, commandPermissions[data.operation]))) {
      return adminError(403, 'Sessão sem autorização.');
    }
    const result = await client.rpc('admin_agenda_recover', {
      p_key: data.key, p_operation: data.operation, p_started_at: data.startedAt,
    });
    return agendaResponse(result.data, result.error, { operation: 'recover:' + data.operation, remote });
  }
  if (!(data.command.op === 'hours-save' ? permitsAgendaHours(access.profile) : permits(access.profile, commandPermissions[data.command.op]))) {
    return adminError(403, 'Sessão sem autorização.');
  }
  const result = await client.rpc('admin_agenda_command', { p_key: data.key, p_payload: data.command });
  return agendaResponse(result.data, result.error, { operation: data.command.op, remote });
}
