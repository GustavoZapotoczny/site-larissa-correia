import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { artigoHref, categoriasBlog, type ArtigoResumo } from '@/content/blog/types';

export function ArticleCard({ artigo, destaque = false }: { artigo: ArtigoResumo; destaque?: boolean }) {
  return (
    <Link className={`blog-card${destaque ? ' blog-card-feature' : ''}`} href={artigoHref(artigo.slug)}>
      <div className="blog-card-image">
        <Image src={artigo.imagem.src} alt={artigo.imagem.alt} fill
          sizes={destaque ? '(max-width: 760px) 92vw, 56vw' : '(max-width: 530px) 92vw, (max-width: 850px) 45vw, 29vw'}/>
      </div>
      <div className="blog-card-copy">
        <div className="blog-card-meta">
          <span>{categoriasBlog[artigo.categoria]}</span>
          <span>{artigo.minutos} min de leitura</span>
          {artigo.rascunho && <span className="blog-draft-tag">Rascunho</span>}
        </div>
        <h3>{artigo.titulo}</h3>
        <p>{artigo.resumo}</p>
        <span className="blog-card-link" aria-hidden="true">Ler artigo <Icon name="arrow" size={18}/></span>
      </div>
    </Link>
  );
}
