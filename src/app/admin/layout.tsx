import type { Metadata } from 'next';
import { portalConfig } from '@/lib/admin/session';
import './admin.css';

export const metadata: Metadata = {
  title: { default: 'ICON Management', template: '%s | ICON Management' },
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await portalConfig();
  return <div className="adm-root">{children}</div>;
}
