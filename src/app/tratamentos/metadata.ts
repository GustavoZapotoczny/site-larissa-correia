import type { Metadata } from 'next';
import { clinica } from '@/content/clinica';
import { siteMetadata } from '@/lib/institutional-seo';

export function treatmentMetadata(pageTitle: string, description: string, pathname: string, image: string, alt: string): Metadata {
  const title = pageTitle + ' | ' + clinica.marca;
  const seo = siteMetadata(pathname,title,description,'/images/' + image + '.webp',false);
  return {
    title,
    description,
    // Indexação depende da revisão clínica e confirmação de disponibilidade.
    ...seo,
    openGraph: {
      ...seo.openGraph,
      ...(seo.alternates && {images:[{url:'/images/' + image + '.webp',alt}]}),
    },
  };
}
