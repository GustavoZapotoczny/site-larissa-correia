import type { ReactNode } from 'react';
import { Header } from '@/components/home/Header';
import { Footer } from '@/components/home/Footer';
import './tratamentos.css';

export default function TreatmentLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header/>
      <main id="conteudo" tabIndex={-1}>{children}</main>
      <Footer/>
    </>
  );
}
