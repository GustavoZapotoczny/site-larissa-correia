'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef } from 'react';
import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

const links = [
  ['Início', '/#inicio'],
  ['Tratamentos', '/tratamentos'],
  ['Sobre', '/#sobre'],
  ['Dúvidas', '/#duvidas'],
  ['Contato', '/#contato'],
];

export function Brand({ home = false }: { home?: boolean }) {
  return (
    <a className="brand" href={home ? '#inicio' : '/#inicio'} aria-label={clinica.marca + ' — início'}>
      <Image src="/images/icon-smile-studio.svg" alt="" width={205} height={66} unoptimized/>
    </a>
  );
}

export function Header({ home = false, active }: { home?: boolean; active?: string }) {
  const contactHref = home ? '#contato' : '/#contato';
  const activeHref = active ?? (home ? '/#inicio' : '/tratamentos');
  const navHref = (href: string) => home && href.startsWith('/#') ? href.slice(1) : href;
  const menu = useRef<HTMLDialogElement>(null);

  return (
    <header className="topbar">
      <div className="frame navigation">
        <Brand home={home}/>
        <nav className="navlinks" aria-label="Navegação principal">
          {links.map(([label, id]) => <Link key={id} href={navHref(id)} aria-current={id === activeHref ? 'location' : undefined}>{label}</Link>)}
        </nav>
        <a className="button header-cta" href={contactHref}><Icon name="calendar" size={20}/> Agendar avaliação</a>
        <button className="menu-button" type="button" aria-label="Abrir menu" aria-haspopup="dialog" aria-controls="mobile-navigation"
          onClick={() => menu.current?.showModal()}><Icon name="menu"/></button>
        <dialog id="mobile-navigation" ref={menu} className="mobile-menu" aria-label="Menu de navegação">
          <div className="mobile-menu-heading">
            <strong>Menu</strong>
            <button className="menu-button" type="button" aria-label="Fechar menu"
              onClick={() => menu.current?.close()}><Icon name="close"/></button>
          </div>
          <nav aria-label="Navegação móvel">
            {[...links, ['Simulador', '/simulador']].map(([label, id]) =>
              <Link key={id} href={navHref(id)} aria-current={id === activeHref ? 'location' : undefined} onClick={() => menu.current?.close()}>{label}</Link>
            )}
          </nav>
          <a className="button" href={contactHref} onClick={() => menu.current?.close()}>
            <Icon name="calendar" size={20}/> Agendar avaliação
          </a>
        </dialog>
      </div>
    </header>
  );
}
