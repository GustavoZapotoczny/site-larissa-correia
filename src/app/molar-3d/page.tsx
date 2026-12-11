import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from '@/components/home/Header';
import { Hero } from '@/components/home/Hero';
import { Footer } from '@/components/home/Footer';
import { clinica } from '@/content/clinica';
import './molar.css';

export const metadata: Metadata = {
  title: 'Estudo do molar 3D | ' + clinica.marca,
  robots: { index: false, follow: false },
};

export default function MolarStudy() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header active="/molar-3d"/>
      <main id="conteudo" tabIndex={-1}>
        <aside className="molar-study">
          <div className="frame">
            <strong>Estudo experimental do molar 3D</strong>
            <p>Arraste de lado ou use as setas com o foco no molar. A escala altera o material de porcelana.</p>
            <Link href="/">Voltar à Home</Link>
          </div>
        </aside>
        <Hero experimental/>
      </main>
      <Footer/>
    </>
  );
}
