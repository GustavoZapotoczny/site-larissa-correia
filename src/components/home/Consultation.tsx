'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Icon } from './Icon';

const steps = [
  { icon: 'chat', title: 'Conversa', text: 'Conte o que incomoda e o que deseja para o seu sorriso.' },
  { icon: 'tooth', title: 'Exame completo', text: 'Avaliamos dentes, gengiva e mordida, com fotos quando indicadas.' },
  { icon: 'plan', title: 'Plano de tratamento', text: 'Você recebe opções, prazos e valores por escrito.' },
  { icon: 'check', title: 'Você decide', text: 'Tire suas dúvidas e escolha com tranquilidade.' },
];

export function Consultation() {
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      const timeline = gsap.timeline({
        scrollTrigger: { trigger: section.current, start: 'top 91%', end: 'bottom 52%', scrub: true },
      });
      timeline.fromTo('.step-progress-fill', { '--step-progress': 0 }, { '--step-progress': 1, duration: 1, ease: 'none' });
      timeline.fromTo('.step-icon', { '--step-light': 0 }, {
        '--step-light': 1, duration: .13, stagger: .28, ease: 'none',
      }, 0);
    }, section);
    return () => media.revert();
  }, []);

  return (
    <section ref={section} className="consultation" aria-labelledby="consultation-title">
      <div className="frame consultation-layout">
        <div>
          <p className="eyebrow">Como funciona</p>
          <h2 id="consultation-title">Sua primeira consulta,<br/> passo a passo</h2>
        </div>
        <div className="step-diagram">
          <div className="step-progress" aria-hidden="true"><span className="step-progress-fill"/></div>
          <ol className="steps">
            {steps.map(({ icon, title, text }, index) => <li key={title}>
              <span className="step-icon"><Icon name={icon} size={29}/></span>
              <h3>{index + 1}. {title}</h3>
              <p>{text}</p>
            </li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}
