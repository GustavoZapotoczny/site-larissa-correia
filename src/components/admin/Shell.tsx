'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/home/Icon';
import { adminHref, adminNavigation } from '@/lib/admin/navigation';
import { canOpenAdminModule } from '@/lib/admin/module-access';
import { adminRelease } from '@/lib/admin/release';
import { adminProfileLabel, permits, type AdminProfile } from '@/lib/admin/permissions';
import { LogoutButton } from './AuthForms';
import { AdminDrawer } from './Drawer';
import { AdminButton, AdminEmpty, AdminMark, AdminNotice } from './Primitives';
import { adminSessionExpired } from '@/lib/admin/client-session';
import { UniversalSearch } from './UniversalSearch';

export type Theme = 'claro' | 'escuro';
type Preferences = { theme: Theme; collapsed: boolean; toggleTheme: () => void; toggleMenu: () => void };
const PreferencesContext = createContext<Preferences | null>(null);

function SessionNotice() {
  const [expired,setExpired] = useState(false);
  useEffect(() => {
    const end = () => setExpired(true);
    window.addEventListener(adminSessionExpired,end);
    return () => window.removeEventListener(adminSessionExpired,end);
  }, []);
  return expired && <AdminNotice kind="error">A sessão terminou. <Link prefetch={false} href="/admin/login?sessao=expirada">Entrar novamente</Link></AdminNotice>;
}

export function useAdminPreferences() {
  const preferences = useContext(PreferencesContext);
  if (!preferences) throw new Error('Preferências administrativas indisponíveis.');
  return preferences;
}

function persist(name: string, value: string) {
  const transport = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = name + '=' + value + '; Path=/admin; Max-Age=31536000; SameSite=Lax' + transport;
}

function Sidebar({ profile, close }: { profile: AdminProfile; close?: () => void }) {
  const pathname = usePathname();
  return <nav className="adm-navigation" aria-label="Menu administrativo">
    {adminNavigation.map(({ label, items }) => {
      const visible = items.filter((item)=>canOpenAdminModule(profile,item));
      if (!visible.length) return null;
      return <div className="adm-nav-group" key={label}>
        <p>{label}</p>
        <ul>{visible.map(({ path, name, icon, plan }) => {
          const href = adminHref(path);
          return <li key={path}><Link href={href} prefetch={false} aria-current={pathname === href ? 'page' : undefined}
            title={plan ? name + ' · Planejado' : name} aria-label={name} onClick={close}>
            <Icon name={icon} size={17}/><span>{name}</span>{plan && <i className="adm-planned-dot" aria-hidden="true" title="Planejado"/>}
          </Link></li>;
        })}</ul>
      </div>;
    })}
  </nav>;
}

export function AdminShell({ children, profile, initialTheme, initialCollapsed, environment }: {
  children: ReactNode; profile: AdminProfile; initialTheme: Theme; initialCollapsed: boolean; environment: string;
}) {
  const [theme, setTheme] = useState(initialTheme);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobile, setMobile] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [read, setRead] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setReady(true);
    const onHide = (event: PageTransitionEvent) => {
      if (event.persisted && shell.current) shell.current.style.visibility = 'hidden';
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pagehide', onHide);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);
  const notices = [
    ...(permits(profile, 'agenda.read') ? [
      { id: 'agenda', title: 'Agenda da semana', origin: 'Agenda Pro · Fictício', text: 'A semana demonstrativa tem horários com diferentes durações.' },
    ] : []),
    ...(permits(profile, 'admin.plan.operations') ? [
      { id: 'recepcao', title: 'Operação da clínica', origin: environment, text: 'A Visão executiva reúne alertas da recepção, das solicitações e dos encaixes.' },
    ] : []),
  ];
  const unread = notices.filter(({ id }) => !read.includes(id)).length;

  function toggleTheme() {
    const value = theme === 'claro' ? 'escuro' : 'claro';
    persist('icon_admin_theme', value);
    setTheme(value);
  }
  function toggleMenu() {
    persist('icon_admin_menu', collapsed ? 'expandido' : 'recolhido');
    setCollapsed(!collapsed);
  }

  return <PreferencesContext.Provider value={{ theme, collapsed, toggleTheme, toggleMenu }}>
    <div ref={shell} className="adm-shell" data-theme={theme} data-collapsed={collapsed}>
      <a className="adm-skip" href="#admin-main">Pular para o conteúdo</a>
      <aside className="adm-sidebar" id="admin-sidebar"><AdminMark/><Sidebar profile={profile}/></aside>
      <div className="adm-workspace">
        <header className="adm-topbar">
          <div className="adm-top-start">
            <AdminButton aria-controls="admin-sidebar" aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              aria-expanded={!collapsed} className="adm-desktop-menu" onClick={toggleMenu}><Icon name="menu" size={18}/></AdminButton>
            <AdminButton aria-label="Abrir menu" aria-expanded={mobile} className="adm-mobile-menu" disabled={!ready}
              onClick={() => setMobile(true)}><Icon name="menu" size={18}/></AdminButton>
            <span className="adm-clinic-name">ICON Smile Clinic</span>
          </div>
          <div className="adm-top-end">
            <UniversalSearch/>
            <span className="adm-badge adm-env">{adminRelease} · {environment}</span>
            <AdminButton aria-label={theme === 'claro' ? 'Ativar tema escuro' : 'Ativar tema claro'}
              onClick={toggleTheme}><Icon name={theme === 'claro' ? 'sparkle' : 'sun'} size={17}/></AdminButton>
            <AdminButton aria-label={'Notificações, ' + unread + ' não lidas'} aria-haspopup="dialog" disabled={!ready} onClick={() => setNotifications(true)}>
              <Icon name="info" size={17}/>{unread > 0 && <span aria-hidden="true">{unread}</span>}
            </AdminButton>
            <details className="adm-profile" onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}>
              <summary aria-label={'Perfil · '+adminProfileLabel(profile)}>
                <span className="adm-profile-role">{adminProfileLabel(profile)}</span>
                <span className="adm-profile-short" aria-hidden="true">Perfil</span>
                <Icon name="chevron" size={14}/>
              </summary>
              <div>
                <span className="adm-profile-menu-role">{adminProfileLabel(profile)}</span>
                {permits(profile, 'admin.settings') && <Link href="/admin/configuracoes" prefetch={false}>Configurações</Link>}
                <LogoutButton/>
              </div>
            </details>
          </div>
        </header>
        <main id="admin-main" className="adm-content" tabIndex={-1}><SessionNotice/>{children}
          <footer className="adm-footer">{adminRelease} · ICON Management · {environment}</footer>
        </main>
      </div>
      <AdminDrawer title="Menu administrativo" open={mobile} close={() => setMobile(false)}>
        <div className="adm-drawer-nav"><Sidebar profile={profile} close={() => setMobile(false)}/></div>
      </AdminDrawer>
      <AdminDrawer title="Notificações" open={notifications} close={() => setNotifications(false)}>
        {!notices.length ? <AdminEmpty title="Nenhuma notificação" description="Os alertas disponíveis aparecerão aqui."/>
          : <ul className="adm-notifications">{notices.map((notice) => <li key={notice.id} className="adm-card">
            <small>{notice.origin}</small><strong>{notice.title}</strong><p>{notice.text}</p>
            {read.includes(notice.id) ? <span className="adm-caption">Lida</span> : <AdminButton
              onClick={() => setRead((current) => [...current, notice.id])}>Marcar como lida</AdminButton>}
          </li>)}</ul>}
      </AdminDrawer>
    </div>
  </PreferencesContext.Provider>;
}

export function SettingsPreferences() {
  const { theme, collapsed, toggleTheme, toggleMenu } = useAdminPreferences();
  return <section className="adm-card adm-settings">
    <h2>Preferências deste navegador</h2>
    <dl className="adm-facts">
      <div><dt>Tema</dt><dd>{theme === 'claro' ? 'Claro' : 'Escuro'} <AdminButton onClick={toggleTheme}>Alternar tema</AdminButton></dd></div>
      <div><dt>Menu no desktop</dt><dd>{collapsed ? 'Recolhido' : 'Expandido'} <AdminButton onClick={toggleMenu}>Alternar menu</AdminButton></dd></div>
    </dl>
  </section>;
}
