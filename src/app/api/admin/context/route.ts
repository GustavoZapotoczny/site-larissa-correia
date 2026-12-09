import { adminError, adminJson } from '@/lib/admin/http';
import { getAccess } from '@/lib/admin/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const access = await getAccess();
  if (access.kind === 'fechado') return adminError(404, 'Área indisponível.');
  if (access.kind === 'erro') return adminError(503, 'A autorização está indisponível.');
  if (access.kind === 'login' || access.kind === 'expirado') return adminError(401, 'Entre para continuar.');
  if (access.kind !== 'autorizado') return adminError(403, 'Sessão sem autorização.');
  if (new URL(request.url).search) return adminError(400, 'Consulta inválida.');
  return adminJson({ perfil: access.profile.perfil, permissoes: access.profile.permissoes });
}
