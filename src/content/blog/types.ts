export const categoriasBlog = {
  estetica: 'Estética',
  prevencao: 'Prevenção',
  reabilitacao: 'Reabilitação',
  ortodontia: 'Ortodontia',
  'saude-bucal': 'Saúde bucal',
} as const;

export type CategoriaBlog = keyof typeof categoriasBlog;

export interface ImagemEditorial {
  src: string;
  alt: string;
  legenda?: string;
}

export interface SecaoEditorial {
  id: string;
  titulo: string;
  paragrafos: readonly string[];
  lista?: readonly string[];
  imagem?: ImagemEditorial;
}

export interface Artigo {
  slug: string;
  titulo: string;
  resumo: string;
  categoria: CategoriaBlog;
  imagem: ImagemEditorial;
  secoes: readonly SecaoEditorial[];
  perguntas: readonly { pergunta: string; resposta: string }[];
  referencias: readonly { entidade: string; titulo: string; url: string }[];
  revisao: 'pendente' | 'aprovada';
  publicacao: 'rascunho' | 'publicado';
  dataPublicacao: string | null;
  dataAtualizacao: string | null;
  tratamentos: readonly string[];
  seo?: { titulo?: string; descricao?: string };
}

export interface ArtigoResumo {
  slug: string;
  titulo: string;
  resumo: string;
  categoria: CategoriaBlog;
  imagem: ImagemEditorial;
  minutos: number;
  rascunho: boolean;
}

export interface ArtigoPesquisavel extends ArtigoResumo {
  textoPesquisa: string;
}

export function artigoHref(slug: string) {
  return '/blog/' + slug;
}
