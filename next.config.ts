import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  logging: { incomingRequests: { ignore: [/^\/(?:api\/)?admin(?:[/?]|$)/, /^\/portal(?:[/?]|$)/] } },
  serverExternalPackages: ['pdfkit'],
  outputFileTracingIncludes: {
    '/portal/api/data': ['./src/lib/admin/assets/*.ttf', './public/images/icon-smile-clinic.svg'],
    '/api/admin/portal-homologacao': ['./src/lib/admin/assets/*.ttf', './public/images/icon-smile-clinic.svg'],
    '/api/admin/indicadores': ['./src/lib/admin/assets/*.ttf', './public/images/icon-smile-clinic.svg'],
    '/api/admin/controladoria': ['./src/lib/admin/assets/*.ttf', './public/images/icon-smile-clinic.svg'],
    '/api/admin/orcamentos/*/pdf': ['./src/lib/admin/assets/*.ttf','./public/images/icon-smile-clinic.svg'],
    '/api/admin/documentos/*/pdf': ['./src/lib/admin/assets/*.ttf','./public/images/icon-smile-clinic.svg'],
  },
  images: { formats: ['image/avif', 'image/webp'] },
  async headers() {
    const privateHeaders = [
      { key: 'Cache-Control', value: 'private, no-store' },
      { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'" },
    ];
    return ['/admin/:path*', '/api/admin/:path*', '/portal/:path*'].map((source) => ({ source, headers: privateHeaders }));
  },
};

export default nextConfig;
