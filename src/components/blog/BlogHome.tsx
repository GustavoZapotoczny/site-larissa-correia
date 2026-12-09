import Link from 'next/link';
import { Icon } from '@/components/home/Icon';
import { artigosPublicados, blogHref, resumoArtigo } from '@/lib/blog';
import { ArticleCard } from './ArticleCard';

export function BlogHome() {
  const artigos = artigosPublicados().slice(0, 3);
  if (!artigos.length) return null;
  return (
    <section className="section blog-home" aria-labelledby="blog-home-title">
      <div className="frame">
        <div className="blog-home-heading">
          <h2 id="blog-home-title">Informação para cuidar melhor do seu sorriso</h2>
          <Link className="button secondary" href={blogHref}>Explore nosso blog <Icon name="arrow" size={18}/></Link>
        </div>
        <ul className="blog-grid">
          {artigos.map((artigo) => <li key={artigo.slug}><ArticleCard artigo={resumoArtigo(artigo)}/></li>)}
        </ul>
      </div>
    </section>
  );
}
