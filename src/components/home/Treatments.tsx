'use client';

import Image from 'next/image';
import Link from 'next/link';
import { tratamentoHref } from '@/content/tratamento-links';
import type { Tratamento } from '@/content/tratamentos';
import { Icon } from './Icon';

type Preview = Pick<Tratamento, 'nome' | 'slug' | 'resumo' | 'imagem'>;

export function Treatments({ featured, other }: { featured: Preview[]; other: Preview[] }) {
  return (
    <section className="treatments" id="tratamentos" aria-labelledby="treatments-title">
      <div className="frame">
        <div className="treatments-heading" data-reveal>
          <div>
            <p className="eyebrow">Principais tratamentos</p>
            <h2 id="treatments-title">Cuidado completo<br/> para o seu sorriso</h2>
          </div>
          <p>Conheça as opções de cuidado. A indicação e a disponibilidade são avaliadas em consulta.</p>
        </div>
        <ul className="treatment-grid">
          {featured.map((item) =>
            <li key={item.nome}>
              <Link href={tratamentoHref(item.slug)} className="treatment-card" aria-label={item.nome + '. ' + item.resumo}>
                <span className="treatment-media">
                  <Image src={'/images/' + item.imagem + '.webp'} alt="" fill sizes="(max-width: 600px) 110px, 165px"/>
                </span>
                <strong>{item.nome}</strong>
                <span className="treatment-arrow">
                  <Icon name="arrow" size={17}/>
                </span>
              </Link>
            </li>
          )}
        </ul>
        <details className="more-treatments">
          <summary>Outros cuidados</summary>
          <ul>
            {other.map((item) =>
              <li key={item.slug}>
                <Link href={tratamentoHref(item.slug)} className="other-treatment" aria-label={'Saiba mais sobre ' + item.nome}>
                  <strong>{item.nome}</strong>
                  <p>{item.resumo}</p>
                  <span className="other-treatment-label">Saiba mais <span aria-hidden="true">↗</span></span>
                </Link>
              </li>
            )}
          </ul>
        </details>
      </div>
    </section>
  );
}
