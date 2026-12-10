'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef } from 'react';
import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

const linksInstitucionais = [
  ['Início', '/#inicio'],
  ['Tratamentos', '/tratamentos'],
  ['Simulador', '/simulador'],
  ['Sobre a ICON', '/sobre'],
  ['Dúvidas', '/contato#duvidas'],
  ['Contato', '/contato'],
];

export function Brand({ home = false }: { home?: boolean }) {
  return (
    <a className="brand" href={home ? '#inicio' : '/#inicio'} aria-label={clinica.marca + ' — início'}>
      <Image src="/images/icon-smile-clinic.svg" alt="" width={205} height={66} unoptimized/>
    </a>
  );
}

export function HeaderNavigation({ home = false, active, blogDisponivel, bookingHref, patientPortal }: {
  home?: boolean;
  active?: string;
  blogDisponivel: boolean;
  bookingHref: string;
  patientPortal?: boolean;
}) {
  const institutional = blogDisponivel
    ? [...linksInstitucionais.slice(0, 3), ['Blog', '/blog'], ...linksInstitucionais.slice(3)]
    : linksInstitucionais;
  const links = patientPortal ? [...institutional, ['Portal do Paciente', '/portal']] : institutional;
  const activeHref = active ?? (home ? '/#inicio' : '/tratamentos');
  const navHref = (href: string) => home && href.startsWith('/#') ? href.slice(1) : href;
  const menu = useRef<HTMLDialogElement>(null);

  return (
    <header className="topbar">
      <div className="frame navigation">
        <Brand home={home}/>
        <nav className="navlinks" data-blog={blogDisponivel || undefined} aria-label="Navegação principal">
          {links.map(([label, id]) => <Link key={id} href={navHref(id)} aria-current={id === activeHref ? 'location' : undefined}>{label}</Link>)}
        </nav>
        <Link className="button header-cta" href={bookingHref}><Icon name="calendar" size={20}/> Agendar avaliação</Link>
        <button className="menu-button" type="button" aria-label="Abrir menu" aria-haspopup="dialog" aria-controls="mobile-navigation"
          onClick={() => menu.current?.showModal()}><Icon name="menu"/></button>
        <dialog id="mobile-navigation" ref={menu} className="mobile-menu" aria-label="Menu de navegação">
          <div className="mobile-menu-heading">
            <strong>Menu</strong>
            <button className="menu-button" type="button" aria-label="Fechar menu"
              onClick={() => menu.current?.close()}><Icon name="close"/></button>
          </div>
          <nav aria-label="Navegação móvel">
            {links.map(([label, id]) =>
              <Link key={id} href={navHref(id)} aria-current={id === activeHref ? 'location' : undefined} onClick={() => menu.current?.close()}>{label}</Link>
            )}
          </nav>
          <Link className="button" href={bookingHref} onClick={() => menu.current?.close()}>
            <Icon name="calendar" size={20}/> Agendar avaliação
          </Link>
        </dialog>
      </div>
    </header>
  );
}
