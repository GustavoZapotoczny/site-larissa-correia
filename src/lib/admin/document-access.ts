import 'server-only';
import { redirect } from 'next/navigation';
import { requireAdmin } from './session';
import { permits, type AdminProfile } from './permissions';

export function documentScope(profile:AdminProfile) {
  return {
    clinical:permits(profile,'documents.clinical'), attendance:permits(profile,'documents.attendance'),
    write:permits(profile,'documents.write'), finalize:permits(profile,'documents.finalize'), cancel:permits(profile,'documents.cancel'),
  };
}

export async function requireDocuments() {
  const access = await requireAdmin();
  const scope = documentScope(access.profile);
  if (!scope.clinical && !scope.attendance) redirect('/admin/acesso-negado');
  return { ...access, scope };
}
