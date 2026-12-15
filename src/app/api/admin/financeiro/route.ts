import { adminError, adminJson, readAdminBody } from '@/lib/admin/http';
import { financeRequest, financeResults, financeWriteGrant } from '@/lib/admin/finance';
import { permits } from '@/lib/admin/permissions';
import { authClient, getAccess } from '@/lib/admin/session';

function failure(code?: string) {
  switch (code) {
    case '42501': return adminError(403, 'Acesso negado.');
    case 'BK009': return adminError(404, 'Registro financeiro indisponível.');
    case 'BK004': case 'BK010': return adminError(409, 'A operação já existe, o saldo mudou ou a versão foi substituída. Atualize e confira.');
    case 'BK018': return adminError(422, 'O período financeiro está fechado.');
    case 'BK008': return adminError(422, 'A situação atual impede a operação. Confira o histórico e os estornos.');
    case 'BK005': return adminError(422, 'Confira os campos, os valores e as datas.');
    default: return adminError(503, 'Operação indisponível. Recupere a confirmação antes de registrar novamente.');
  }
}

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Entre novamente.');
  if (access.kind === 'erro') return adminError(503, 'Não foi possível verificar a sessão. Tente novamente.');
  if (access.kind !== 'autorizado' || request.headers.get('origin') !== access.config.origin
    || ![null, 'same-origin'].includes(request.headers.get('sec-fetch-site'))) return failure('42501');

  const input = await readAdminBody(request, financeRequest, 9000);
  if (!input) return adminError(400, 'Confira os campos informados.');
  const profile = access.profile;
  const db = authClient(access.config, access.token);
  const full = permits(profile, 'finance.read');
  const receivables = permits(profile, 'finance.receivables');

  if (input.action === 'write') {
    const receive = input.command.op === 'receive';
    if (!(receive ? receivables : full) || !permits(profile, financeWriteGrant[input.command.op])) return failure('42501');
    const { data, error } = await db.rpc('admin_finance_write', { p_key: input.key, p_data: input.command });
    return error || !data ? failure(error?.code) : adminJson({ id: data });
  }

  const query = input.query;
  const limited = ['detail', 'options'].includes(query.op) || ((query.op === 'titles' || query.op === 'overview') && query.kind === 'receivable');
  const recover = query.op === 'recover' && receivables && permits(profile, 'finance.receive');
  if (!(full || (limited && receivables) || recover)
    || (query.op === 'budgets' && !permits(profile, 'finance.create'))) return failure('42501');
  const { data, error } = await db.rpc('admin_finance_query', { p_data: query });
  if (error) return failure(error.code);
  const parsed = financeResults[query.op].safeParse(data);
  return parsed.success ? adminJson(parsed.data) : failure();
}
