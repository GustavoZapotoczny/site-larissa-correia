'use client';

import { forwardRef, useState } from 'react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { categorias, type Categoria } from '@/content/tratamentos';
import { TreatmentCard, type TreatmentPreview } from './TreatmentCard';

const filters = [['todos', 'Todos'], ...categorias] as const;
const transition = { duration: .32, ease: [.2, .8, .2, 1] as const };

const CatalogItem = forwardRef<HTMLLIElement, { item: TreatmentPreview; eager: boolean; animate: boolean }>(
  function CatalogItem({ item, eager, animate }, ref) {
    const isPresent = useIsPresent();

    return (
      <motion.li ref={ref} layout={animate ? 'position' : false}
        initial={animate ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        exit={animate ? { opacity: 0, y: -8 } : undefined}
        transition={animate ? transition : { duration: 0 }}
        inert={!isPresent} aria-hidden={isPresent ? undefined : true}>
        <TreatmentCard item={item} eager={eager}/>
      </motion.li>
    );
  }
);

export function Catalog({ items }: { items: TreatmentPreview[] }) {
  const [category, setCategory] = useState<Categoria | 'todos'>('todos');
  const animate = useReducedMotion() === false;
  const visible = category === 'todos' ? items : items.filter((item) => item.categoria === category);

  return (
    <div className="frame catalog-results">
      <fieldset className="catalog-filters">
        <legend>Filtrar por categoria</legend>
        <div>
          {filters.map(([value, label]) =>
            <button type="button" key={value} id={'catalog-filter-' + value} aria-pressed={category === value}
              aria-controls="catalog-results" onClick={() => setCategory(value)}>{label}</button>
          )}
        </div>
      </fieldset>
      <p className="catalog-count" role="status">
        {visible.length === 0 ? 'Nenhum procedimento nesta categoria.' :
          visible.length + (visible.length === 1 ? ' procedimento' : ' procedimentos')}
      </p>
      <div id="catalog-results">
        {visible.length === 0 && (
          <div className="catalog-empty">
            <p>Escolha outra categoria para continuar explorando.</p>
            <button type="button" className="button secondary" onClick={() => {
              setCategory('todos');
              document.getElementById('catalog-filter-todos')?.focus();
            }}>Ver todos os procedimentos</button>
          </div>
        )}
        <ul className="catalog-grid">
          <AnimatePresence initial={false} mode="popLayout">
            {visible.map((item, index) => <CatalogItem key={item.slug} item={item} eager={index === 0} animate={animate}/>)}
          </AnimatePresence>
        </ul>
      </div>
    </div>
  );
}
