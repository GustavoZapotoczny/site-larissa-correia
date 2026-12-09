import type { ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';
import { adminRelease } from '@/lib/admin/release';

export function AdminMark() {
  return <div className="adm-mark" aria-label="ICON Management"><strong>ICON</strong><span>MANAGEMENT SYSTEM</span></div>;
}

export function AuthSurface({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main className="adm-auth">
    <aside className="adm-auth-art" aria-label="ICON Management">
      <AdminMark/>
      <div className="adm-auth-signature"><span>ICON SMILE CLINIC</span><strong>Gestão da clínica</strong></div>
    </aside>
    <section className="adm-auth-body" aria-labelledby="admin-auth-title">
      <div className="adm-auth-content">
        <div className="adm-auth-kicker"><p className="adm-eyebrow">Acesso da equipe</p><span className="adm-badge">Ambiente local</span></div>
        <h1 id="admin-auth-title">{title}</h1><p className="adm-description">{description}</p>
        {children}
        <p className="adm-auth-footer"><Icon name="info" size={15}/> {adminRelease} · ICON Management</p>
      </div>
    </section>
  </main>;
}
