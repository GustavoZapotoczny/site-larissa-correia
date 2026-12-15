import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/tratamentos/Breadcrumb';
import { TreatmentCard } from '@/components/tratamentos/TreatmentCard';
import { Icon } from '@/components/home/Icon';
import { categorias, notaRevisao, tratamentos } from '@/content/tratamentos';
import { avaliacaoHref, catalogoHref, tratamentoHref } from '@/content/tratamento-links';
import { siteOrigin } from '@/lib/institutional-seo';
import { treatmentMetadata } from '../metadata';

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return tratamentos.map(({ slug }) => ({ slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const item = tratamentos.find((treatment) => treatment.slug === slug);
  if (!item) notFound();
  return treatmentMetadata(item.nome, item.resumo, tratamentoHref(item.slug), item.imagem, item.alt);
}

export default async function TreatmentPage({ params }: Props) {
  const { slug } = await params;
  const item = tratamentos.find((treatment) => treatment.slug === slug);
  if (!item) notFound();

  const category = categorias.find(([id]) => id === item.categoria)?.[1];
  const remaining = tratamentos.filter((treatment) => treatment.slug !== slug);
  const related = [
    ...remaining.filter((treatment) => treatment.categoria === item.categoria),
    ...remaining.filter((treatment) => treatment.categoria !== item.categoria),
  ].slice(0, 3);
  const breadcrumb = [
    { label: 'Início', href: '/' },
    { label: 'Tratamentos', href: catalogoHref },
    { label: item.nome },
  ];
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'MedicalProcedure', name: item.nome, description: item.explicacao },
      { '@type': 'FAQPage', mainEntity: item.faq.map(([name, text]) => ({
        '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text },
      })) },
      ...(siteOrigin ? [{
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumb.map(({ label, href }, i) => ({
          '@type': 'ListItem', position: i + 1, name: label,
          item: new URL(href ?? tratamentoHref(item.slug), siteOrigin).href,
        })),
      }] : []),
    ],
  };

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, '\\u003c') }}/>
      <header className="procedure-hero">
        <div className="frame">
          <Breadcrumb items={breadcrumb}/>
          <div className="procedure-hero-grid">
            <div>
              <p className="eyebrow">{category}</p>
              <h1>{item.nome}</h1>
              <p className="procedure-lede">{item.resumo}</p>
              <Link className="button" href={avaliacaoHref(item.slug)}><Icon name="calendar" size={19}/> Agendar avaliação</Link>
              <p className="clinical-review">{notaRevisao}</p>
            </div>
            <div className="procedure-image">
              <Image src={'/images/' + item.imagem + '.webp'} alt={item.alt} priority fill sizes="(max-width: 760px) 92vw, 44vw"/>
            </div>
          </div>
        </div>
      </header>

      <section className="frame procedure-content">
        <div>
          <h2>O que é</h2>
          <p>{item.explicacao}</p>
        </div>
        <div>
          <h2>Para quem pode ser indicado</h2>
          <p>{item.indicado}</p>
        </div>
      </section>

      <section className="procedure-steps">
        <div className="frame">
          <p className="eyebrow">Etapas do tratamento</p>
          <h2>Como funciona</h2>
          <p className="procedure-lede">{item.funcionamento}</p>
          <ol>{item.etapas.map((step) => <li key={step}>{step}</li>)}</ol>
        </div>
      </section>

      <section className="frame procedure-content">
        <div>
          <h2>Cuidados necessários</h2>
          <p>{item.cuidados}</p>
        </div>
        <div>
          <h2>Perguntas frequentes</h2>
          <div className="faq-items procedure-faq">
            {item.faq.map(([question, answer]) => (
              <details key={question} name="procedure-faq">
                <summary>{question}<span className="faq-toggle"><Icon name="plus" size={17}/></span></summary>
                <p className="muted">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <div className="frame procedure-cta">
        <div><h2>Converse sobre seu caso</h2><p>Confirme a disponibilidade e tire dúvidas em uma avaliação individual.</p></div>
        <Link className="button" href={avaliacaoHref(item.slug)}><Icon name="calendar" size={19}/> Agendar avaliação</Link>
      </div>

      <section className="frame procedure-related">
        <div className="related-heading">
          <h2>Tratamentos relacionados</h2>
          <Link href={catalogoHref} className="button secondary">Ver catálogo <Icon name="arrow" size={18}/></Link>
        </div>
        <ul className="catalog-grid">
          {related.map((treatment) => <li key={treatment.slug}><TreatmentCard item={treatment} heading="h3"/></li>)}
        </ul>
      </section>
    </article>
  );
}
