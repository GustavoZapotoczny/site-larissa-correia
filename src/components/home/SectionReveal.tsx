'use client';

import { useEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function SectionReveal() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      document.querySelectorAll<HTMLElement>('#conteudo [data-reveal]').forEach((element) => {
        gsap.from(element, {
          opacity: .72,
          y: 14,
          duration: .52,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: element, start: 'top 90%', once: true },
        });
      });
    });
    return () => media.revert();
  }, []);

  return null;
}
