import type { Metadata } from 'next';
import { clinica } from '@/content/clinica';
import '@fontsource-variable/figtree/wght.css';
import '@fontsource-variable/cormorant-garamond/wght.css';
import './globals.css';

export const metadata: Metadata = {
  title: clinica.marca + ' | Odontologia em ' + clinica.cidade,
  description: clinica.marca + ' · Odontologia estética e preventiva em ' + clinica.cidade + ' com ' + clinica.nomeExibicao + '.',
  applicationName: clinica.marca,
  openGraph: { siteName: clinica.marca, type: 'website', locale: 'pt_BR' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
