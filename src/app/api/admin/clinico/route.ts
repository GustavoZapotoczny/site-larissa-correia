import { z } from 'zod';
import { clinicalPatient, clinicalRequest, clinicalWritePermission } from '@/lib/admin/clinical';
import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Sessão encerrada. Entre novamente.');
  if (access.kind !== 'autorizado' || !permits(access.profile, 'clinical.read')
    || request.headers.get('origin') !== access.config.origin
    || ![null, 'same-origin'].includes(request.headers.get('sec-fetch-site'))) {
    return adminError(403, 'Acesso clínico não autorizado.');
  }
  const input = await readAdminBody(request, clinicalRequest, 52000);
  if (!input) return adminError(400, 'Confira os campos informados.');
  const client = authClient(access.config, access.token);
  if ('query' in input) {
    const { data, error } = await client.rpc('admin_clinical_list', { p_query: input.query });
    if (error?.code === '42501') return adminError(403, 'Acesso clínico não autorizado.');
    const parsed = z.array(clinicalPatient).safeParse(data);
    return parsed.success ? adminJson({ patients: parsed.data }) : adminError(503, 'Busca indisponível. Tente novamente.');
  }
  if (!permits(access.profile, clinicalWritePermission[input.data.op])) {
    return adminError(403, 'Operação clínica não autorizada.');
  }
  const { data, error } = await client.rpc('admin_clinical_write', {
    p_patient: input.patient, p_key: input.key, p_data: input.data,
  });
  if (!error && data) return adminJson({ id: data });
  switch (error?.code) {
    case '42501': return adminError(403, 'Operação clínica não autorizada.');
    case 'BK009': return adminError(404, 'O paciente, atendimento ou registro não está disponível no seu escopo.');
    case 'BK004': case 'BK010': return adminError(409, 'O registro mudou. Atualize a página e revise a versão mais recente.');
    case 'BK008': return adminError(422, 'O atendimento vinculado a esta evolução ainda não foi iniciado. Confira a consulta no prontuário e o início registrado na Recepção.');
    case 'BK022': return adminError(422, 'O registro finalizado é imutável. Use um adendo ou uma nova evolução.');
    case 'BK005': return adminError(422, 'Confira os campos, o vínculo e o estado do registro antes de salvar.');
    default: return adminError(503, 'Não foi possível confirmar a gravação. Tente novamente com os mesmos dados.');
  }
}
