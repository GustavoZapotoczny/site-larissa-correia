import type { Metadata } from 'next';
import { clinica } from '@/content/clinica';

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

export function treatmentMetadata(pageTitle: string, description: string, pathname: string, image: string, alt: string): Metadata {
  const title = pageTitle + ' | ' + clinica.marca;
  return {
    title,
    description,
    // Public indexing requires clinical review and confirmation of availability.
    robots: { index: false, follow: true },
    ...(siteUrl ? {
      metadataBase: new URL(siteUrl),
      alternates: { canonical: pathname },
    } : {}),
    openGraph: {
      type: 'website',
      siteName: clinica.marca,
      locale: 'pt_BR',
      title,
      description,
      ...(siteUrl ? { url: pathname } : {}),
      images: [{ url: siteUrl ? '/images/' + image + '.webp' : 'http://localhost:3000/images/' + image + '.webp', alt }],
    },
  };
}
