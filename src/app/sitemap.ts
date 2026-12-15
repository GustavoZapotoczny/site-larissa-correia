import type { MetadataRoute } from 'next';
import { artigoHref } from '@/content/blog/types';
import { artigosPublicados, blogHref, dataEditorial, origemEditorial } from '@/lib/blog';
import { indexingApproved } from '@/lib/institutional-seo';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const origem = origemEditorial();
  const artigos = artigosPublicados();
  if (!origem || !indexingApproved) return [];

  return [
    ...['/', '/sobre', '/contato', '/simulador', ...(artigos.length ? [blogHref] : [])]
      .map((path) => ({url:new URL(path,origem).href})),
    ...artigos.map((artigo) => ({
      url: new URL(artigoHref(artigo.slug), origem).href,
      lastModified: dataEditorial(artigo.dataAtualizacao) ?? dataEditorial(artigo.dataPublicacao) ?? undefined,
    })),
  ];
}
