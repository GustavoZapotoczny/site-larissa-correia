import { cookies } from 'next/headers';
import { AdminShell } from '@/components/admin/Shell';
import { requireAdmin } from '@/lib/admin/session';

export default async function AuthenticatedAdmin({ children }: { children: React.ReactNode }) {
  const [{ profile }, jar] = await Promise.all([requireAdmin(), cookies()]);
  return <AdminShell profile={profile} initialTheme={jar.get('icon_admin_theme')?.value === 'escuro' ? 'escuro' : 'claro'}
    initialCollapsed={jar.get('icon_admin_menu')?.value === 'recolhido'}>{children}</AdminShell>;
}
