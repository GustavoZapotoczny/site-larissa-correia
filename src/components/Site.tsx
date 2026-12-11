import Image from 'next/image';
import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { tratamentos } from '@/content/tratamentos';
import { Footer } from './home/Footer';
import { Consultation } from './home/Consultation';
import { Contact } from './home/Contact';
import { ClinicFaq } from './home/ClinicFaq';
import { Header } from './home/Header';
import { Icon } from './home/Icon';
import { SectionReveal } from './home/SectionReveal';
import { Hero } from './home/Hero';
import { Treatments } from './home/Treatments';
import { ClinicEditorial } from './clinica/ClinicEditorial';
import { BlogHome } from './blog/BlogHome';

const treatmentPreviews = tratamentos.map(({ nome, rotuloHome, slug, resumo, imagem }) => ({ nome: rotuloHome ?? nome, slug, resumo, imagem }));
const otherSlugs = ['facetas-em-resina', 'limpeza-e-prevencao', 'restauracoes-esteticas', 'odontopediatria'];

export default function Site() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header home/>
      <main id="conteudo" tabIndex={-1}>
        <Hero/>
        <Treatments featured={treatmentPreviews.slice(0, 4)}
          other={otherSlugs.flatMap((slug) => treatmentPreviews.filter((item) => item.slug === slug))}/>
        <Consultation/>
        <section className="section simulator" id="simulador-digital" aria-labelledby="simulator-title">
          <div className="frame split simulator-layout" data-reveal>
            <div>
              <p className="eyebrow">Simulador de clareamento</p>
              <h2 id="simulator-title">Veja como seu sorriso pode ficar.</h2>
              <p>Explore tonalidades com uma foto do seu sorriso. A comparação é ilustrativa e a imagem é processada somente no seu dispositivo.</p>
              <div className="simulator-actions">
                <Link className="button secondary" href="/simulador"><Icon name="play" size={20}/> Simular clareamento</Link>
              </div>
            </div>
            <div className="simulator-visual" aria-hidden="true">
              <Image src="/images/icon-simulator.webp" fill sizes="(max-width: 700px) 100vw, 50vw" alt=""/>
            </div>
          </div>
        </section>
        <section className="section clinic-home" id="sobre" aria-labelledby="about-title">
          <div className="frame split clinic-home-layout" data-reveal>
            <div className="clinic-home-copy">
              <h2 id="about-title">Conheça a {clinica.marca}</h2>
              <p>Cuidado, atenção e planejamento para cada sorriso.</p>
              <Link className="button secondary" href="/sobre">Conheça a ICON <Icon name="arrow" size={18}/></Link>
            </div>
            <ClinicEditorial/>
          </div>
        </section>
        <BlogHome/>
        <ClinicFaq/>
        <Contact compact/>
      </main>
      <Footer home/>
      <SectionReveal/>
    </>
  );
}
