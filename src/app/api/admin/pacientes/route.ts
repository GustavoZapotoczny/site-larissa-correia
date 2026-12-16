import { agendaResponse } from '@/lib/admin/agenda-server';
import { adminError, readAdminBody } from '@/lib/admin/http';
import { patientRequest } from '@/lib/admin/patients';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'erro') return adminError(503, 'A autorização está indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Sua sessão expirou.');
  if (access.kind !== 'autorizado' || !permits(access.profile,'patients.read')) return adminError(403, 'Sessão sem autorização.');
  if (request.headers.get('origin') !== access.config.origin || new URL(request.url).search
    || ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) {
    return adminError(403, 'Origem da solicitação inválida.');
  }
  const input = await readAdminBody(request, patientRequest);
  if (!input) return adminError(400, 'Confira os campos do cadastro.');
  const client = authClient(access.config, access.token);
  if (input.kind === 'profile') {
    const result = await client.rpc('admin_patient_profile',{p_id:input.id});
    return agendaResponse(result.data,result.error);
  }
  if (input.kind === 'list') {
    const result = await client.rpc('admin_patient_list', { p_search:input.search, p_state:input.state, p_page:input.page });
    return agendaResponse(result.data,result.error);
  }
  if (!permits(access.profile,'patients.write')) return adminError(403, 'Sessão sem autorização.');
  const result = await client.rpc('admin_patient_save',{
    p_key:input.key, p_data:{ ...input.registration, ...input.target, allowDuplicate:input.allowDuplicate },
  });
  if (result.error?.code === 'BK023') return adminError(409, 'O CPF já pertence a outro cadastro. Revise os perfis antes de continuar.');
  if (result.error?.code === 'BK010') return adminError(409, 'O cadastro mudou em outra sessão. Atualize o perfil antes de salvar.');
  if (result.error?.code === 'BK005') return adminError(400, 'Confira data de nascimento, CPF, CEP e responsável legal. Menores precisam de responsável.');
  return agendaResponse(result.data,result.error);
}
