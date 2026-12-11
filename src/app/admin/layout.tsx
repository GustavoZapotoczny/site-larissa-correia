import type { Metadata } from 'next';
import { portalConfig } from '@/lib/admin/session';
import './admin.css';

export const metadata: Metadata = {
  title: { default: 'ICON Management', template: '%s | ICON Management' },
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const config = await portalConfig();
  return <div className="adm-root">
    {config.remote && <p className="adm-notice">Homologação privada. Use somente dados fictícios.</p>}
    {children}
  </div>;
}
