import type { Metadata } from 'next';
import { clinica } from '@/content/clinica';
import { indexingApproved, siteOrigin } from '@/lib/institutional-seo';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/cormorant-garamond/wght.css';
import './globals.css';
import './institucional.css';
import './blog/blog.css';

const title = clinica.marca + ' | Odontologia em ' + clinica.cidade;
const description = 'Odontologia estética e preventiva em ' + clinica.cidade + ', com cuidado, informação e atenção individual.';
export const metadata: Metadata = {
  title,
  description,
  applicationName: clinica.marca,
  ...(siteOrigin && {metadataBase:new URL(siteOrigin)}),
  robots: {index:indexingApproved,follow:indexingApproved},
  openGraph: { title, description, siteName: clinica.marca, type: 'website', locale: 'pt_BR' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
