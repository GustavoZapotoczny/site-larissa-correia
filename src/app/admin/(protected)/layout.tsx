import { cookies } from 'next/headers';
import { AdminShell } from '@/components/admin/Shell';
import { adminEnvironment } from '@/lib/admin/release';
import { requireAdmin } from '@/lib/admin/session';

export default async function AuthenticatedAdmin({ children }: { children: React.ReactNode }) {
  const [{ profile, config }, jar] = await Promise.all([requireAdmin(), cookies()]);
  return <AdminShell profile={profile} initialTheme={jar.get('icon_admin_theme')?.value === 'escuro' ? 'escuro' : 'claro'}
    initialCollapsed={jar.get('icon_admin_menu')?.value === 'recolhido'} environment={adminEnvironment(!!config.remote, !!config.privateOperations)}>{children}</AdminShell>;
}
