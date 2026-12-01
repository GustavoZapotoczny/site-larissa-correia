import Image from 'next/image';
import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { tratamentos } from '@/content/tratamentos';
import { Footer } from './home/Footer';
import { Consultation } from './home/Consultation';
import { Contact } from './home/Contact';
import { Header } from './home/Header';
import { Icon } from './home/Icon';
import { SectionReveal } from './home/SectionReveal';
import { Hero } from './home/Hero';
import { Treatments } from './home/Treatments';

const questions = [
  ['A avaliação tem custo?', 'Essa informação será confirmada diretamente com a clínica.'],
  ['Clareamento deixa os dentes sensíveis?', 'A sensibilidade varia de pessoa para pessoa. A doutora poderá orientar sobre riscos e cuidados após avaliar seu caso.'],
  ['Quanto tempo dura um clareamento?', 'O tempo depende da técnica indicada e das características de cada paciente.'],
  ['Atende convênio?', 'Consulte a clínica para confirmar convênios e formas de pagamento.'],
  ['Atende crianças?', 'Confirme a disponibilidade de atendimento infantil diretamente com a clínica.'],
];

const treatmentPreviews = tratamentos.map(({ nome, rotuloHome, slug, resumo, imagem }) => ({ nome: rotuloHome ?? nome, slug, resumo, imagem }));
const otherSlugs = ['facetas-em-resina', 'limpeza-e-prevencao', 'restauracoes-esteticas', 'odontopediatria'];

export default function Site() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header home/>
      <main id="conteudo">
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
        <section className="section about" id="sobre" aria-labelledby="about-title">
          <div className="frame split about-layout" data-reveal>
            <div className="portrait-arch">
              <Icon name="profile" size={86}/>
              <small>Retrato profissional a incluir</small>
            </div>
            <div className="about-copy">
              <p className="eyebrow">Conheça a profissional</p>
              <h2 id="about-title">{clinica.nomeExibicao}</h2>
              <p>Um espaço dedicado ao cuidado, à escuta e à saúde do seu sorriso.</p>
              <p className="about-credentials"><strong>Responsável técnica</strong><br/>{clinica.nomeCompleto}<br/>{clinica.cro}</p>
              <a className="button secondary" href="#contato">Entre em contato <Icon name="arrow" size={18}/></a>
            </div>
          </div>
        </section>
        <section className="section faq" id="duvidas" aria-labelledby="faq-title">
          <div className="frame split faq-layout" data-reveal>
            <div>
              <p className="eyebrow">Perguntas frequentes</p>
              <h2 id="faq-title">Dúvidas? Vamos conversar.</h2>
            </div>
            <div className="faq-items">
              {questions.map(([question, answer]) => <details key={question} name="home-faq">
                <summary>{question}<span className="faq-toggle"><Icon name="plus" size={17}/></span></summary>
                <p className="muted">{answer}</p>
              </details>)}
            </div>
          </div>
        </section>
        <Contact treatmentOptions={tratamentos.map(({ slug, nome }) => ({ slug, nome }))}/>
      </main>
      <Footer home/>
      <SectionReveal/>
    </>
  );
}
