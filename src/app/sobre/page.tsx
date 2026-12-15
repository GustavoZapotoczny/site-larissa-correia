import type { Metadata } from 'next';
import Link from 'next/link';
import { ClinicEditorial } from '@/components/clinica/ClinicEditorial';
import { ClinicGallery } from '@/components/clinica/ClinicGallery';
import { Consultation } from '@/components/home/Consultation';
import { Footer } from '@/components/home/Footer';
import { Header } from '@/components/home/Header';
import { Icon } from '@/components/home/Icon';
import { clinica } from '@/content/clinica';
import { agendarHref } from '@/content/tratamento-links';
import { siteMetadata } from '@/lib/institutional-seo';

const title = 'Sobre a ICON | ' + clinica.marca;
const description = 'Conheça a proposta de atendimento da ' + clinica.marca + ': escuta, informação e planejamento para a saúde bucal.';

export const metadata: Metadata = {
  title, description,
  ...siteMetadata('/sobre',title,description,'/images/icon-institucional.webp'),
};

const pillars = [
  { icon: 'chat', title: 'Escuta e atenção individual', text: 'A conversa começa pelo que você sente, pelo que espera e pelas dúvidas que quer esclarecer.' },
  { icon: 'plan', title: 'Informação e planejamento', text: 'Você conhece as opções indicadas para o seu caso e entende as etapas antes de decidir.' },
  { icon: 'tooth', title: 'Cuidado com a saúde bucal', text: 'A prevenção e a orientação fazem parte do cuidado, da avaliação às decisões sobre tratamento.' },
];

export default function AboutPage() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header active="/sobre"/>
      <main id="conteudo" tabIndex={-1}>
        <section className="clinic-intro" aria-labelledby="clinic-intro-title">
          <div className="frame clinic-intro-layout">
            <div className="clinic-intro-copy">
              <p className="eyebrow">{clinica.marca}</p>
              <h1 id="clinic-intro-title">Cuidado que começa com a escuta.</h1>
              <p>Na {clinica.marca}, cada sorriso merece atenção individual e um planejamento cuidadoso.</p>
              <div className="clinic-actions">
                <Link className="button" href={agendarHref}><Icon name="calendar" size={19}/> Agendar avaliação</Link>
                <Link className="button secondary" href="/tratamentos">Conheça nossos tratamentos <Icon name="arrow" size={18}/></Link>
              </div>
            </div>
            <ClinicEditorial priority/>
          </div>
        </section>
        <section className="section clinic-values" aria-labelledby="clinic-values-title">
          <div className="frame">
            <div className="clinic-values-intro">
              <h2 id="clinic-values-title">Sobre a {clinica.marca}</h2>
              <p>A proposta da ICON é dar a você tempo para contar o que precisa, entender suas opções e participar das decisões sobre o seu sorriso. A equipe orienta o planejamento de acordo com as necessidades de cada caso.</p>
            </div>
            <div className="clinic-pillars-area">
              <h3>Três pilares do atendimento</h3>
              <ul className="clinic-pillars">
                {pillars.map((pillar) => (
                  <li key={pillar.title}>
                    <span className="clinic-channel-icon"><Icon name={pillar.icon} size={27}/></span>
                    <h4>{pillar.title}</h4>
                    <p>{pillar.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
        {clinica.fotosAprovadas.length > 0 && <ClinicGallery photos={clinica.fotosAprovadas}/>}
        <Consultation/>
        <section className="section clinic-invitation" aria-labelledby="clinic-invitation-title">
          <div className="frame clinic-invitation-layout">
            <div>
              <h2 id="clinic-invitation-title">Vamos conversar sobre o seu sorriso?</h2>
              <p>Escolha o motivo da avaliação ou consulte os canais de atendimento.</p>
            </div>
            <div className="clinic-actions">
              <Link className="button" href={agendarHref}><Icon name="calendar" size={19}/> Agendar avaliação</Link>
              <Link className="button secondary" href="/contato">Entre em contato <Icon name="arrow" size={18}/></Link>
            </div>
          </div>
        </section>
      </main>
      <Footer/>
    </>
  );
}
