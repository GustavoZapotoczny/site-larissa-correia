import type { ReactNode } from 'react';
import { Header } from '@/components/home/Header';
import { Footer } from '@/components/home/Footer';

export default function BlogLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
      <Header active="/blog"/>
      <main id="conteudo" tabIndex={-1} className="editorial-blog">{children}</main>
      <Footer/>
    </>
  );
}
