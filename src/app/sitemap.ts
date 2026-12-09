import type { MetadataRoute } from 'next';
import { artigoHref } from '@/content/blog/types';
import { artigosPublicados, blogHref, dataEditorial, origemEditorial } from '@/lib/blog';

export default function sitemap(): MetadataRoute.Sitemap {
  const origem = origemEditorial();
  const artigos = artigosPublicados();
  if (!origem || !artigos.length) return [];

  return [
    { url: new URL(blogHref, origem).href },
    ...artigos.map((artigo) => ({
      url: new URL(artigoHref(artigo.slug), origem).href,
      lastModified: dataEditorial(artigo.dataAtualizacao) ?? dataEditorial(artigo.dataPublicacao) ?? undefined,
    })),
  ];
}
