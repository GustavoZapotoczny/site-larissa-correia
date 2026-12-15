import type { MetadataRoute } from 'next';
import { indexingApproved, siteOrigin } from '@/lib/institutional-seo';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  if (!indexingApproved || !siteOrigin) return {rules:{userAgent:'*',disallow:'/'}};
  return {
    rules:{userAgent:'*',allow:'/',disallow:['/admin','/portal','/api']},
    sitemap:new URL('/sitemap.xml',siteOrigin).href,
  };
}
