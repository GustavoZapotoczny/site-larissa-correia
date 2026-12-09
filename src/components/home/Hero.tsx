'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

const MolarViewport = dynamic(() => import('./MolarViewport'), { ssr: false });

const mobileMolar = '/images/hero-molar.webp';
const desktopMolar = '/images/hero-molar-desktop.webp';
const shades = [
  { name: 'A3', color: '#e3c992', filter: 'sepia(.48) saturate(1.35) brightness(.93)' },
  { name: 'A2', color: '#ecd7aa', filter: 'sepia(.34) saturate(1.23) brightness(.96)' },
  { name: 'A1', color: '#f2e4c4', filter: 'sepia(.24) saturate(1.14) brightness(.98)' },
  { name: 'B1', color: '#f7efdb', filter: 'sepia(.14) saturate(1.06)' },
  { name: 'BL2', color: '#fbf7ee', filter: 'sepia(.06)' },
  { name: 'BL1', color: '#ffffff', filter: 'brightness(1.04)' },
];

const benefits = [
  ['tooth', 'Saúde bucal completa', 'Prevenção e estética para cuidar do sorriso.'],
  ['diamond', 'Tecnologia e conforto', 'Recursos modernos para planejar seu tratamento.'],
  ['heart', 'Atendimento humanizado', 'Escuta e um plano individualizado para você.'],
];

export function Hero({ experimental = false }: { experimental?: boolean }) {
  const [molarReady, setMolarReady] = useState(false);
  const [shade, setShade] = useState(2);
  const selected = shades[shade];
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.hero-copy > *', { y: 12, opacity: .65, stagger: .075, duration: .55, ease: 'power2.out', clearProps: 'opacity,transform' });
    }, node);
    media.add('(min-width: 951px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      const x = gsap.quickTo(node, '--light-x', { duration: .65, ease: 'power2.out' });
      const y = gsap.quickTo(node, '--light-y', { duration: .65, ease: 'power2.out' });
      const move = (event: PointerEvent) => {
        if (event.pointerType !== 'mouse') return;
        const rect = node.getBoundingClientRect();
        x((event.clientX - rect.left) / rect.width * 16 - 8);
        y((event.clientY - rect.top) / rect.height * 10 - 5);
      };
      const reset = () => { x(0); y(0); };
      node.addEventListener('pointermove', move);
      node.addEventListener('pointerleave', reset);
      return () => {
        node.removeEventListener('pointermove', move);
        node.removeEventListener('pointerleave', reset);
        node.style.removeProperty('--light-x');
        node.style.removeProperty('--light-y');
      };
    });
    return () => media.revert();
  }, []);

  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title">
      <div ref={stage} className="hero-stage">
        <Image src="/images/icon-hero-studio.webp" alt="" fill priority sizes="100vw" className="hero-background"/>
        <span className="reflector-glow" aria-hidden="true"/>
        <div className="frame hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">A luz do sorriso</p>
            <h1 id="hero-title">Seu sorriso mais claro e saudável, com quem explica cada passo.</h1>
            <p className="hero-lede">Odontologia estética e preventiva em {clinica.cidade}, com atendimento sem pressa.</p>
            <div className="hero-actions">
              <a className="button" href="#contato"><Icon name="calendar" size={21}/> Agendar avaliação</a>
              <Link className="button secondary" href="/simulador"><Icon name="play" size={21}/> Simular clareamento</Link>
            </div>
          </div>
          <div className="hero-visual" id="simulador">
            <span className="light-orbit" aria-hidden="true"/>
            <span className="root-contact" aria-hidden="true"/>
            <picture className={molarReady ? 'tooth-display molar-still-hidden' : 'tooth-display'}>
              <source media="(min-width: 701px)" srcSet={desktopMolar}/>
              <Image src={mobileMolar} alt={molarReady ? '' : 'Molar de porcelana no tom ' + selected.name}
                fill loading="eager" fetchPriority="high" unoptimized className="tooth-tone"
                data-original-tone={selected.name === 'A1' || undefined}
                style={{ '--tooth-filter': selected.filter } as CSSProperties}/>
            </picture>
            {experimental && (
              <div className="tooth-display molar-slot">
                <MolarViewport color={selected.color} onReady={setMolarReady}/>
                <span className="molar-fallback-message">Imagem estática</span>
              </div>
            )}
            <fieldset className="shade-control" aria-describedby="shade-note">
              <legend>Escala de clareamento</legend>
              <div className="swatches">
                {shades.map(({ name, color }, i) => (
                  <button key={name} type="button" onClick={() => setShade(i)} aria-pressed={shade === i}
                    aria-label={'Tom ' + name} style={{ backgroundColor: color }}>{name}</button>
                ))}
              </div>
              <input aria-label="Tom de clareamento" aria-valuetext={selected.name} type="range" min={0} max={5}
                step={1} value={shade} onChange={(event) => setShade(event.currentTarget.valueAsNumber)}/>
              <span id="shade-note" className="shade-note">Simulação ilustrativa. O resultado varia conforme a avaliação clínica.</span>
            </fieldset>
          </div>
        </div>
      </div>
      <ul className="frame benefits">
        {benefits.map(([icon, title, text]) => <li key={title}>
          <span className="benefit-icon"><Icon name={icon} size={32}/></span>
          <div><strong>{title}</strong><p>{text}</p></div>
        </li>)}
      </ul>
    </section>
  );
}
