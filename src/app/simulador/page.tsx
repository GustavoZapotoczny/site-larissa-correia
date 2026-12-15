import type { Metadata } from 'next';
import Image from 'next/image';
import { Header } from '@/components/home/Header';
import { Footer } from '@/components/home/Footer';
import { Icon } from '@/components/home/Icon';
import { Simulator } from '@/components/simulador/Simulator';
import { clinica } from '@/content/clinica';
import { siteMetadata } from '@/lib/institutional-seo';
import './simulador.css';

const title = 'Simulador de clareamento | ' + clinica.marca;
const description = 'Explore tonalidades de clareamento em uma comparação ilustrativa. Sua foto é processada somente no seu dispositivo.';

export const metadata: Metadata = {
  title, description,
  ...siteMetadata('/simulador',title,description,'/images/icon-simulador-estudio.webp'),
};

const steps = [
  ['photo', 'Envie uma foto', 'Use uma foto nítida do seu sorriso.'],
  ['sliders', 'Ajuste a tonalidade', 'Escolha um tom e ajuste a intensidade.'],
  ['eye', 'Visualize o resultado', 'Arraste o divisor para comparar as imagens.'],
];

const points = [
  ['Comparação lado a lado', 'Veja a diferença entre a foto original e a simulação.'],
  ['Tonalidades de referência', 'Explore seis tons ilustrativos, de A3 a BL1.'],
  ['Orientação personalizada', 'Converse sobre as opções para seu sorriso em uma avaliação.'],
];

function StillLife({ hero = false }: { hero?: boolean }) {
  return (
    <div className="whitening-still" aria-hidden="true">
      <Image src="/images/icon-simulador-estudio.webp" alt="" fill priority={hero} sizes={hero ? '100vw' : '(max-width: 710px) 92vw, 50vw'}/>
      <span><Image src="/images/hero-molar-desktop.webp" alt="" fill sizes="240px"/></span>
    </div>
  );
}

export default function SimulatorPage() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header active="/simulador"/>
      <main id="conteudo" tabIndex={-1} className="whitening-page">
        <section className="whitening-hero">
          <StillLife hero/>
          <div className="frame whitening-intro">
            <p className="eyebrow">{clinica.marca}</p>
            <h1>Explore as tonalidades do seu sorriso</h1>
            <p>Veja, de forma ilustrativa, como a tonalidade dos seus dentes pode mudar. Ajuste o tom e a intensidade para comparar diferenças sutis.</p>
          </div>
        </section>
        <Simulator/>
        <section className="frame whitening-steps" aria-labelledby="whitening-steps-title">
          <div><p className="eyebrow">Como funciona</p><h2 id="whitening-steps-title">Simule em 3 passos simples</h2></div>
          <ol>
            {steps.map(([icon, title, text], i) => <li key={title}>
              <span className="whitening-step-icon"><Icon name={icon} size={27}/></span>
              <strong>{i + 1}. {title}</strong>
              <p>{text}</p>
            </li>)}
          </ol>
        </section>
        <section className="frame whitening-about" aria-labelledby="whitening-about-title">
          <StillLife/>
          <div className="whitening-about-copy">
            <h2 id="whitening-about-title">Sobre a simulação</h2>
            <ul>
              {points.map(([title, text]) => <li key={title}>
                <span><Icon name="check" size={20}/></span>
                <div><strong>{title}</strong><p>{text}</p></div>
              </li>)}
            </ul>
          </div>
        </section>
      </main>
      <Footer/>
    </>
  );
}
