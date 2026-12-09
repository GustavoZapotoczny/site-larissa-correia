import Image from 'next/image';
import Link from 'next/link';
import { ArticleCard } from '@/components/blog/ArticleCard';
import { BlogCatalog } from '@/components/blog/BlogCatalog';
import { Icon } from '@/components/home/Icon';
import { Breadcrumb } from '@/components/tratamentos/Breadcrumb';
import { clinica } from '@/content/clinica';
import { artigosVisiveis, dadosEstruturadosBlog, imagemBlog, metadadosBlog, resumoArtigo, textoArtigo } from '@/lib/blog';

export const metadata = metadadosBlog();

export default function BlogPage() {
  const artigos = artigosVisiveis().map((artigo) => ({ ...resumoArtigo(artigo), textoPesquisa: textoArtigo(artigo) }));
  const destaque = artigos[0];
  const dados = dadosEstruturadosBlog();

  return (
    <>
      {dados && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, '\\u003c') }}/>}
      <section className="blog-hero" aria-labelledby="blog-title">
        <div className="frame">
          <Breadcrumb items={[{ label: 'Início', href: '/' }, { label: 'Blog' }]}/>
          <div className="blog-hero-grid">
            <div>
              <p className="eyebrow">Editorial {clinica.marca}</p>
              <h1 id="blog-title">Conhecimento para cuidar do seu sorriso</h1>
              <p className="blog-intro">Informação sobre saúde bucal, prevenção e tratamentos odontológicos para apoiar suas conversas e decisões na clínica.</p>
            </div>
            <div className="blog-hero-image">
              <Image src={imagemBlog.src} alt={imagemBlog.alt} fill priority sizes="(max-width: 760px) 92vw, 50vw"/>
            </div>
          </div>
        </div>
      </section>

      <div className="frame blog-listing">
        {destaque ? (
          <>
            <section className="blog-feature" aria-labelledby="blog-feature-title">
              <h2 id="blog-feature-title">Em destaque</h2>
              <ArticleCard artigo={destaque} destaque/>
            </section>
            <BlogCatalog artigos={artigos} destaque={destaque.slug}/>
          </>
        ) : (
          <div className="blog-empty">
            <h2>Ainda não há artigos publicados</h2>
            <p>Os conteúdos aparecerão aqui após a revisão clínica.</p>
          </div>
        )}
      </div>
      <section className="blog-invitation" aria-labelledby="blog-treatments-title">
        <div className="frame blog-invitation-layout">
          <div>
            <h2 id="blog-treatments-title">Conheça os tratamentos</h2>
            <p>Explore as opções de cuidado e veja o que conversar em uma avaliação.</p>
          </div>
          <Link className="button" href="/tratamentos">Ver tratamentos <Icon name="arrow" size={18}/></Link>
        </div>
      </section>
    </>
  );
}
