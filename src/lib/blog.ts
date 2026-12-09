import 'server-only';
import type { Metadata } from 'next';
import { artigos } from '@/content/blog/artigos';
import { artigoHref, type Artigo, type ArtigoResumo } from '@/content/blog/types';
import { clinica } from '@/content/clinica';

export const blogHref = '/blog';
export const criterioRevisao = 'Rascunho sujeito à revisão clínica. Visualização disponível em desenvolvimento.';
export const imagemBlog = {
  src: '/images/icon-blog-editorial.webp',
  alt: 'Livro aberto e peça de porcelana sobre travertino, sob luz natural',
};

export function dataEditorial(data: string | null) {
  if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  const date = new Date(data + 'T03:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === data ? date : null;
}

export function artigoPublicado(artigo: Artigo) {
  const data = dataEditorial(artigo.dataPublicacao);
  return artigo.revisao === 'aprovada' && artigo.publicacao === 'publicado' && data !== null && data.getTime() <= Date.now();
}

export function artigosPublicados() {
  return artigos.filter(artigoPublicado).sort((a, b) => (b.dataPublicacao ?? '').localeCompare(a.dataPublicacao ?? ''));
}

export function artigosVisiveis() {
  if (process.env.NODE_ENV !== 'development') return artigosPublicados();
  return artigos;
}

export function textoArtigo(artigo: Artigo) {
  return [
    artigo.titulo, artigo.resumo,
    ...artigo.secoes.flatMap(({ titulo, paragrafos, lista }) => [titulo, ...paragrafos, ...(lista ?? [])]),
    ...artigo.perguntas.flatMap(({ pergunta, resposta }) => [pergunta, resposta]),
  ].join(' ');
}

export function resumoArtigo(artigo: Artigo): ArtigoResumo {
  const { slug, titulo, resumo, categoria, imagem } = artigo;
  const palavras = textoArtigo(artigo).trim().split(/\s+/g).length;
  return { slug, titulo, resumo, categoria, imagem, minutos: Math.max(1, Math.ceil(palavras / 190)), rascunho: !artigoPublicado(artigo) };
}

export function artigosRelacionados(artigo: Artigo) {
  const relacionados = artigosVisiveis().filter((item) => item.slug !== artigo.slug);
  return [
    ...relacionados.filter((item) => item.categoria === artigo.categoria),
    ...relacionados.filter((item) => item.categoria !== artigo.categoria),
  ].slice(0, 3);
}

export function origemEditorial() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '');
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : undefined;
  } catch {
    return undefined;
  }
}

export function metadadosBlog(artigo?: Artigo): Metadata {
  const titulo = (artigo?.seo?.titulo ?? artigo?.titulo ?? 'Blog odontológico') + ' | ' + clinica.marca;
  const descricao = artigo?.seo?.descricao ?? artigo?.resumo ??
    'Artigos sobre prevenção, estética e tratamentos odontológicos com informação para cuidar do seu sorriso.';
  const visivelAoPublico = artigo ? artigoPublicado(artigo) : artigosPublicados().length > 0;
  const caminho = artigo ? artigoHref(artigo.slug) : blogHref;
  const origem = origemEditorial();
  const capa = artigo?.imagem ?? imagemBlog;
  const og = {
    title: titulo, description: descricao, siteName: clinica.marca, locale: 'pt_BR',
    ...(origem ? { url: new URL(caminho, origem), images: [{ url: new URL(capa.src, origem), alt: capa.alt }] } : {}),
  };
  return {
    title: titulo,
    description: descricao,
    robots: { index: visivelAoPublico, follow: !artigo || visivelAoPublico },
    ...(origem && visivelAoPublico ? { alternates: { canonical: new URL(caminho, origem) } } : {}),
    openGraph: artigo ? {
      ...og, type: 'article', authors: [clinica.marca],
      ...(visivelAoPublico && artigo.dataPublicacao ? { publishedTime: artigo.dataPublicacao } : {}),
      ...(visivelAoPublico && dataEditorial(artigo.dataAtualizacao) && artigo.dataAtualizacao ? { modifiedTime: artigo.dataAtualizacao } : {}),
    } : { ...og, type: 'website' },
  };
}

export function dadosEstruturadosBlog(artigo?: Artigo) {
  const origem = origemEditorial();
  if (!origem || (artigo ? !artigoPublicado(artigo) : !artigosPublicados().length)) return null;
  const caminho = artigo ? artigoHref(artigo.slug) : blogHref;
  const trilha = [
    { nome: 'Início', caminho: '/' },
    { nome: 'Blog', caminho: blogHref },
    ...(artigo ? [{ nome: artigo.titulo, caminho }] : []),
  ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: trilha.map(({ nome, caminho }, index) => ({
          '@type': 'ListItem', position: index + 1, name: nome, item: new URL(caminho, origem).href,
        })),
      },
      ...(artigo ? [{
        '@type': 'Article', headline: artigo.titulo, description: artigo.resumo,
        image: [new URL(artigo.imagem.src, origem).href], inLanguage: 'pt-BR', datePublished: artigo.dataPublicacao,
        ...(dataEditorial(artigo.dataAtualizacao) ? { dateModified: artigo.dataAtualizacao } : {}),
        author: { '@type': 'Organization', name: clinica.marca, url: origem },
        publisher: { '@type': 'Organization', name: clinica.marca, url: origem },
        mainEntityOfPage: new URL(caminho, origem).href,
      }] : []),
    ],
  };
}
