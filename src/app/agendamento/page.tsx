import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Footer } from '@/components/home/Footer';
import { Header } from '@/components/home/Header';
import { Icon } from '@/components/home/Icon';
import { motivosGerais } from '@/content/agendamento';
import { clinica } from '@/content/clinica';
import { agendaHref, contatoAvaliacaoHref, formularioAgendaHref } from '@/content/tratamento-links';
import { tratamentos } from '@/content/tratamentos';
import { hojePaulista } from '@/lib/agendamento/calendar';
import { requireAdmin } from '@/lib/admin/session';
import { FalhaAgenda } from '@/lib/agendamento/protocolo-api';
import { bookingMode } from '@/lib/agendamento/server/config';
import { consultarCatalogo, limitar } from '@/lib/agendamento/server/database';
import { cenarioAgenda } from '@/lib/agendamento/types';
import './agendamento.css';

export const dynamic = 'force-dynamic';

const title = 'Agendamento | ' + clinica.marca;
const description = 'Informações sobre a solicitação de avaliação odontológica na ' + clinica.marca + '.';

export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: true },
  openGraph: { title, description, siteName: clinica.marca, type: 'website', locale: 'pt_BR' },
};

type Props = {
  searchParams: Promise<{ tratamento?: string | string[]; cenario?: string | string[] }>;
};

function Unavailable({ mensagem, retry }: { mensagem: string; retry?: string }) {
  return (
    <section className="frame agenda-shell agenda-unavailable" aria-labelledby="agenda-flow-title">
      <div className="agenda-shell-header">
        <div>
          <h2 id="agenda-flow-title">Solicitação de avaliação</h2>
          <p>{mensagem}</p>
        </div>
      </div>
      <div className="agenda-finished">
        <p>Para conversar sobre sua avaliação, consulte os canais da clínica.</p>
        {retry && <a className="button secondary" href={retry}>Tentar novamente <Icon name="arrow" size={18}/></a>}
        <Link href={contatoAvaliacaoHref} className="button">Ver canais de contato <Icon name="arrow" size={18}/></Link>
      </div>
    </section>
  );
}

type BookingMode = ReturnType<typeof bookingMode>;

async function BookingFlow({ searchParams, mode }: Props & { mode: BookingMode }) {
  if (mode.kind === 'indisponivel') {
    return <Unavailable mensagem={mode.reason === 'configuracao'
      ? new FalhaAgenda('configuracao_incompleta').message
      : 'O envio online está indisponível.'}/>;
  }

  const { tratamento, cenario } = await searchParams;
  const tema = [...motivosGerais.map(({ id }) => id), ...tratamentos.map(({ slug }) => slug)]
    .find((id) => tratamento === id);
  if (mode.kind === 'demonstracao' && process.env.NODE_ENV === 'development') {
    const motivos = [...motivosGerais, ...tratamentos.map(({ slug, nome }) => ({
      id: slug, label: nome, procedimento: true,
    }))];
    const cenarioValidado = cenarioAgenda(cenario);
    const { BookingDemo } = await import('@/components/agendamento/BookingDemo');
    return <BookingDemo key={`${tema ?? ''}/${cenarioValidado ?? ''}`} hoje={hojePaulista()} motivos={motivos}
      motivoInicial={tema ?? ''} cenario={cenarioValidado}/>;
  }
  if (mode.kind !== 'teste') return <Unavailable mensagem="O envio online está indisponível."/>;
  if (mode.config.remoteClinic) await requireAdmin();

  try {
    await limitar(mode.config, 'catalog');
    const { hoje, limite, motivos, avisoVersao } = await consultarCatalogo(mode.config);
    if (motivos.length === 0) return <Unavailable mensagem="Nenhum motivo está disponível na agenda de testes."/>;
    const indicado = tema && motivos.find(({ id, tratamento }) => id === tema || tratamento === tema)?.id;
    const semAgendaPropria = tema && !indicado ? tratamentos.find(({ slug }) => slug === tema)?.nome : undefined;
    const outros = semAgendaPropria && motivos.find(({ id }) => id === 'outros-cuidados');
    const motivo = indicado || (outros ? outros.id : '');
    const { BookingTest } = await import('@/components/agendamento/BookingTest');
    return <>
      {mode.config.remoteClinic && <p className="frame agenda-status-note">
        Use apenas dados fictícios. Exemplo para o ensaio, com nome Paciente Fictício, e-mail paciente-123@example.invalid
        e telefone (10) 0000-0123.
      </p>}
      {semAgendaPropria && <p className="frame agenda-status-note" role="status">
        Motivo selecionado · {semAgendaPropria}. {outros
          ? 'Nesta agenda de testes, a avaliação usa a opção Outros cuidados.'
          : 'Escolha um dos motivos disponíveis para a avaliação.'}
      </p>}
      <BookingTest key={`${tema ?? ''}/${motivo}/${avisoVersao}`} hoje={hoje} limite={limite} motivos={motivos}
        motivoInicial={motivo} avisoVersao={avisoVersao}/>
    </>;
  } catch (error) {
    return <Unavailable mensagem={error instanceof FalhaAgenda ? error.message : new FalhaAgenda('erro_inesperado').message}
      retry={tema ? formularioAgendaHref(tema) : agendaHref}/>;
  }
}

export default function BookingPage({ searchParams }: Props) {
  const mode = bookingMode();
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
            <p>{mode.kind === 'indisponivel'
              ? `Consulte os canais de atendimento da ${clinica.marca} para conversar sobre sua avaliação.`
              : `Experimente as etapas para solicitar uma avaliação na ${clinica.marca}.`}</p>
          </div>
        </section>

        <div className="agenda-flow">
          <BookingFlow searchParams={searchParams} mode={mode}/>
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
