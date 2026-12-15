import type { Metadata } from 'next';
import Link from 'next/link';
import { ClinicFaq } from '@/components/home/ClinicFaq';
import { Contact } from '@/components/home/Contact';
import { Footer } from '@/components/home/Footer';
import { Header } from '@/components/home/Header';
import { Icon } from '@/components/home/Icon';
import { SectionReveal } from '@/components/home/SectionReveal';
import { clinica } from '@/content/clinica';
import { siteMetadata } from '@/lib/institutional-seo';

const title = 'Contato | ' + clinica.marca;
const description = 'Consulte os canais de contato e as informações de atendimento da ' + clinica.marca + ' em ' + clinica.cidade + '.';

export const metadata: Metadata = {
  title, description,
  ...siteMetadata('/contato',title,description,'/images/icon-institucional.webp'),
};

function Location() {
  const { endereco, horarios, cidade, mapa } = clinica;
  const embed = endereco && mapa.incorporar;
  const directions = endereco && mapa.comoChegar;
  return (
    <section id="localizacao" className="section clinic-location" aria-labelledby="clinic-location-title">
      <div className="frame clinic-location-layout">
        <div>
          <h2 id="clinic-location-title">Localização e horários</h2>
          <dl>
            <div><dt>Endereço</dt><dd>{endereco || `Endereço completo a confirmar · ${cidade}, SP`}</dd></div>
            <div><dt>Horários de atendimento</dt><dd>{horarios || 'A confirmar'}</dd></div>
          </dl>
          {directions ? (
            <a className="button secondary" href={directions} target="_blank" rel="noreferrer">Como chegar <Icon name="arrow" size={18}/></a>
          ) : <button className="button secondary" type="button" disabled>Como chegar <Icon name="arrow" size={18}/></button>}
        </div>
        {embed ? (
          <iframe className="clinic-map" title={`Mapa — ${clinica.marca}`} src={embed} loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>
        ) : (
          <div className="clinic-map clinic-map-pending">
            <span className="clinic-channel-icon"><Icon name="pin" size={29}/></span>
            <p>Mapa disponível após a confirmação do endereço.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ContactPage() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header active="/contato"/>
      <main id="conteudo" tabIndex={-1}>
        <section className="clinic-contact-intro" aria-labelledby="clinic-contact-title">
          <div className="frame clinic-contact-intro-layout">
            <div>
              <p className="eyebrow">{clinica.marca}</p>
              <h1 id="clinic-contact-title">Entre em contato</h1>
              <p>Consulte os canais oficiais de atendimento e as informações da clínica.</p>
            </div>
            <div className="clinic-actions">
              <Link className="button" href="#avaliacao"><Icon name="phone" size={19}/> Ver canais de contato</Link>
              <Link className="button secondary" href="#localizacao"><Icon name="pin" size={19}/> Localização e horários</Link>
            </div>
          </div>
        </section>
        <Contact/>
        <Location/>
        <ClinicFaq contact/>
      </main>
      <Footer/>
      <SectionReveal/>
    </>
  );
}
