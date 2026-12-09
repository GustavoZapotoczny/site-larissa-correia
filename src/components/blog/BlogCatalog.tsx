'use client';

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { categoriasBlog, type ArtigoPesquisavel, type CategoriaBlog } from '@/content/blog/types';
import { Icon } from '@/components/home/Icon';
import { ArticleCard } from './ArticleCard';

type Filtro = 'todos' | CategoriaBlog;

const filtros: readonly [Filtro, string][] = [
  ['todos', 'Todos'],
  ...Object.entries(categoriasBlog) as [CategoriaBlog, string][],
];
const limite = 3;
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export function BlogCatalog({ artigos, destaque }: { artigos: readonly ArtigoPesquisavel[]; destaque?: string }) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [pagina, setPagina] = useState(1);
  const reduzir = useReducedMotion();
  const termos = normalizar(busca).trim().split(/\s+/u).filter(Boolean);
  const filtrando = termos.length > 0 || filtro !== 'todos';
  const resultados = artigos.filter((artigo) => {
    if (!filtrando) return artigo.slug !== destaque;
    return (filtro === 'todos' || artigo.categoria === filtro) &&
      termos.every((termo) => normalizar(artigo.textoPesquisa).includes(termo));
  });
  const total = resultados.length;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const atuais = resultados.slice((pagina - 1) * limite, pagina * limite);

  function limpar() {
    setBusca('');
    setFiltro('todos');
    setPagina(1);
  }

  return (
    <section className="blog-catalog" aria-labelledby="blog-catalog-title">
      <h2 id="blog-catalog-title">{destaque && !filtrando ? 'Mais artigos' : 'Artigos'}</h2>
      <form role="search" className="blog-filter" onSubmit={(event) => event.preventDefault()}>
        <div className="blog-search">
          <label htmlFor="buscar-artigos">Buscar artigos</label>
          <div className="blog-search-field">
            <Icon name="search" size={19}/>
            <input id="buscar-artigos" type="search" value={busca} placeholder="Busque por título ou assunto"
              onChange={(event) => {
                setBusca(event.currentTarget.value);
                setPagina(1);
              }}/>
          </div>
        </div>
        <fieldset className="blog-categories">
          <legend>Categorias</legend>
          <div>
            {filtros.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => {
                setFiltro(id);
                setPagina(1);
              }}>{label}</button>
            ))}
          </div>
        </fieldset>
      </form>
      <p className="blog-count" role="status">{total === 1 ? '1 artigo' : `${total} artigos`}
        {paginas > 1 ? ` · Página ${pagina} de ${paginas}` : ''}
      </p>

      <ul className="blog-grid">
        <AnimatePresence initial={false} mode="popLayout">
          {atuais.map((artigo) => (
            <motion.li key={artigo.slug} layout={reduzir ? false : 'position'}
              initial={reduzir ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              exit={reduzir ? undefined : { opacity: 0, y: 6 }} transition={{ duration: reduzir ? 0 : .28 }}>
              <ArticleCard artigo={artigo}/>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {total === 0 && (
        <div className="blog-empty">
          <h3>{filtrando ? 'Nenhum artigo encontrado' : 'O artigo disponível está em destaque'}</h3>
          {filtrando && (
            <>
              <p>Experimente outro termo ou categoria.</p>
              <button className="button secondary" type="button" onClick={limpar}>Limpar filtros</button>
            </>
          )}
        </div>
      )}

      {paginas > 1 && (
        <nav className="blog-pagination" aria-label="Paginação dos artigos">
          <button type="button" className="button secondary" aria-disabled={pagina === 1}
            onClick={() => setPagina((atual) => Math.max(1, atual - 1))}>
            <span><Icon name="arrow" size={17}/></span> Anterior
          </button>
          <span>{pagina} / {paginas}</span>
          <button type="button" className="button secondary" aria-disabled={pagina === paginas}
            onClick={() => setPagina((atual) => Math.min(paginas, atual + 1))}>
            Próxima <Icon name="arrow" size={17}/>
          </button>
        </nav>
      )}
    </section>
  );
}
