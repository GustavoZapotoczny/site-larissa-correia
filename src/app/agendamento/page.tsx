import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Footer } from '@/components/home/Footer';
import { Header } from '@/components/home/Header';
import { Icon } from '@/components/home/Icon';
import { clinica } from '@/content/clinica';
import { contatoAvaliacaoHref } from '@/content/tratamento-links';
import { siteMetadata } from '@/lib/institutional-seo';
import './agendamento.css';

const title = 'Agendamento | ' + clinica.marca;
const description = 'Consulte os canais oficiais para conversar sobre uma avaliação odontológica.';

export const metadata: Metadata = {
  title, description,
  ...siteMetadata('/agendamento', title, description, '/images/icon-agendamento.webp', false),
};

export default function BookingPage() {
  return (
    <>
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <Header active="/agendamento"/>
      <main id="conteudo" tabIndex={-1} className="agenda-page">
        <section className="agenda-hero" aria-labelledby="agenda-page-title">
          <div className="agenda-hero-art" aria-hidden="true">
            <Image src="/images/icon-agendamento.webp" alt="" fill priority sizes="100vw"/>
          </div>
          <div className="frame agenda-hero-copy">
            <p className="eyebrow">Agendamento</p>
            <h1 id="agenda-page-title">Agende sua avaliação</h1>
            <p>Consulte os canais de atendimento da {clinica.marca} para conversar sobre sua avaliação.</p>
          </div>
        </section>

        <div className="agenda-flow">
          <section className="frame agenda-shell agenda-unavailable" aria-labelledby="agenda-flow-title">
            <div className="agenda-shell-header">
              <div>
                <h2 id="agenda-flow-title">Solicitação de avaliação</h2>
                <p>O agendamento online está indisponível.</p>
              </div>
            </div>
            <div className="agenda-finished">
              <Link href={contatoAvaliacaoHref} className="button">Ver canais de contato <Icon name="arrow" size={18}/></Link>
            </div>
          </section>
        </div>

        <section className="agenda-care" aria-labelledby="agenda-care-title">
          <div className="frame agenda-care-layout">
            <div>
              <h2 id="agenda-care-title">Cuidado completo em um atendimento personalizado</h2>
              <p>Converse sobre suas necessidades, tire dúvidas e conheça as opções de cuidado para o seu sorriso.</p>
              <Link className="button secondary" href="/tratamentos">Conheça os tratamentos <Icon name="arrow" size={18}/></Link>
            </div>
            <figure className="agenda-care-art">
              <Image src="/images/icon-institucional.webp" alt="Composição ilustrativa de um arco, travertino e folhagem"
                fill sizes="(max-width: 700px) 90vw, 52vw"/>
            </figure>
          </div>
        </section>
      </main>
      <Footer/>
    </>
  );
}
