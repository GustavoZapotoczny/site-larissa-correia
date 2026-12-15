import type { Metadata } from 'next';
import { clinica } from '@/content/clinica';

const configured = process.env.NEXT_PUBLIC_SITE_URL;
export const siteOrigin = configured ? new URL(configured).origin : undefined;
export const indexingApproved = Boolean(siteOrigin && process.env.ICON_PUBLIC_APPROVED === 'true');

export function siteMetadata(path: string, title: string, description: string, image: string, canIndex = true): Metadata {
  const canonical = siteOrigin ? new URL(path, siteOrigin) : undefined;
  return {
    ...(canonical && {alternates:{canonical}}),
    robots: {index:indexingApproved && canIndex,follow:indexingApproved},
    openGraph: {
      type:'website',siteName:clinica.marca,locale:'pt_BR',title,description,
      ...(canonical && {url:canonical,images:[new URL(image,canonical)]}),
    },
  };
}
