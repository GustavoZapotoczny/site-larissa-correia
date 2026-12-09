import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArticleCard } from '@/components/blog/ArticleCard';
import { Icon } from '@/components/home/Icon';
import { Breadcrumb } from '@/components/tratamentos/Breadcrumb';
import { categoriasBlog, type ImagemEditorial } from '@/content/blog/types';
import { clinica } from '@/content/clinica';
import { agendarHref, avaliacaoHref, tratamentoHref } from '@/content/tratamento-links';
import { tratamentos } from '@/content/tratamentos';
import {
  artigosRelacionados, artigosVisiveis, blogHref, criterioRevisao, dadosEstruturadosBlog,
  dataEditorial, metadadosBlog, resumoArtigo,
} from '@/lib/blog';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return artigosVisiveis().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const artigo = artigosVisiveis().find((item) => item.slug === slug);
  if (!artigo) notFound();
  return metadadosBlog(artigo);
}

function EditorialImage({ imagem, capa = false }: { imagem: ImagemEditorial; capa?: boolean }) {
  return (
    <figure className={`article-figure${capa ? ' article-cover' : ''}`}>
      <div>
        <Image src={imagem.src} alt={imagem.alt} fill priority={capa} sizes={capa ? '(max-width: 760px) 92vw, 44vw' : '720px'}/>
      </div>
      {imagem.legenda && <figcaption>{imagem.legenda}</figcaption>}
    </figure>
  );
}

const dataFormatada = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' });

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const artigo = artigosVisiveis().find((item) => item.slug === slug);
  if (!artigo) notFound();

  const preview = resumoArtigo(artigo);
  const itensRelacionados = artigosRelacionados(artigo);
  const tratamentosRelacionados = artigo.tratamentos.flatMap((id) => tratamentos.filter((item) => item.slug === id));
  const avaliacao = tratamentosRelacionados[0] ? avaliacaoHref(tratamentosRelacionados[0].slug) : agendarHref;
  const publicado = preview.rascunho ? null : dataEditorial(artigo.dataPublicacao);
  const atualizado = preview.rascunho ? null : dataEditorial(artigo.dataAtualizacao);
  const dados = dadosEstruturadosBlog(artigo);
  const indice = [
    ...artigo.secoes.map(({ id, titulo }) => ({ id, titulo })),
    { id: 'perguntas-frequentes', titulo: 'Perguntas frequentes' },
    { id: 'referencias', titulo: 'Referências' },
  ];

  return (
    <>
      {dados && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, '\\u003c') }}/>}
      <article aria-labelledby="article-title">
        <header className="article-header">
          <div className="frame">
            <Breadcrumb items={[{ label: 'Início', href: '/' }, { label: 'Blog', href: blogHref }, { label: artigo.titulo }]}/>
            <div className="article-header-grid">
              <div>
                <p className="eyebrow">{categoriasBlog[artigo.categoria]}</p>
                <h1 id="article-title">{artigo.titulo}</h1>
                <p className="blog-intro">{artigo.resumo}</p>
                <p className="article-meta">{clinica.marca} <span aria-hidden="true">·</span> {preview.minutos} min de leitura</p>
                {publicado && <p className="article-date">Publicado em <time dateTime={artigo.dataPublicacao ?? undefined}>{dataFormatada.format(publicado)}</time></p>}
                {atualizado && <p className="article-date">Atualizado em <time dateTime={artigo.dataAtualizacao ?? undefined}>{dataFormatada.format(atualizado)}</time></p>}
                {preview.rascunho && <p className="article-draft"><Icon name="info" size={19}/>{criterioRevisao}</p>}
              </div>
              <EditorialImage imagem={artigo.imagem} capa/>
            </div>
          </div>
        </header>
        <div className="frame article-layout">
          <aside className="article-aside">
            <nav aria-labelledby="article-index-title">
              <h2 id="article-index-title">Neste artigo</h2>
              <ul>
                {indice.map(({ id, titulo }) => <li key={id}><a href={`#${id}`}>{titulo}</a></li>)}
              </ul>
            </nav>
          </aside>
          <div className="article-copy">
            {artigo.secoes.map(({ id, titulo, paragrafos, lista, imagem }) => (
              <section key={id} id={id} aria-labelledby={id + '-title'}>
                <h2 id={id + '-title'}>{titulo}</h2>
                {paragrafos.map((paragrafo) => <p key={paragrafo}>{paragrafo}</p>)}
                {lista && <ul>{lista.map((item) => <li key={item}>{item}</li>)}</ul>}
                {imagem && <EditorialImage imagem={imagem}/>}
              </section>
            ))}
            <section id="perguntas-frequentes" aria-labelledby="article-faq-title">
              <h2 id="article-faq-title">Perguntas frequentes</h2>
              <div className="faq-items">
                {artigo.perguntas.map(({ pergunta, resposta }) => (
                  <details key={pergunta} name="article-faq">
                    <summary>{pergunta}<span className="faq-toggle"><Icon name="plus" size={17}/></span></summary>
                    <p>{resposta}</p>
                  </details>
                ))}
              </div>
            </section>
            <section id="referencias" aria-labelledby="article-references-title">
              <h2 id="article-references-title">Referências</h2>
              <ul className="article-references">
                {artigo.referencias.map(({ entidade, titulo, url }) => (
                  <li key={url}><span>{entidade}</span><a href={url} lang="en">{titulo} <Icon name="arrow" size={16}/></a></li>
                ))}
              </ul>
              <p className="article-note">Conteúdo educativo. A avaliação clínica orienta as decisões para cada caso.</p>
            </section>
          </div>
        </div>
        <section className="blog-invitation" aria-labelledby="article-evaluation-title">
          <div className="frame blog-invitation-layout">
            <div>
              <h2 id="article-evaluation-title">Vamos conversar sobre o seu sorriso?</h2>
              <p>Uma avaliação ajuda a esclarecer dúvidas e entender as opções de cuidado para o seu caso.</p>
            </div>
            <Link href={avaliacao} className="button"><Icon name="calendar" size={20}/> Agendar avaliação</Link>
          </div>
        </section>
      </article>

      <div className="frame blog-listing article-related">
        {tratamentosRelacionados.length > 0 && (
          <section aria-labelledby="article-treatments-title">
            <h2 id="article-treatments-title">Tratamentos relacionados</h2>
            <ul className="article-treatment-list">
              {tratamentosRelacionados.map((item) => (
                <li key={item.slug}><Link href={tratamentoHref(item.slug)}><Icon name="tooth" size={20}/>{item.nome}<Icon name="arrow" size={18}/></Link></li>
              ))}
            </ul>
          </section>
        )}
        {itensRelacionados.length > 0 && (
          <section aria-labelledby="article-related-title">
            <h2 id="article-related-title">Leia também</h2>
            <ul className="blog-grid">
              {itensRelacionados.map((item) => <li key={item.slug}><ArticleCard artigo={resumoArtigo(item)}/></li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
