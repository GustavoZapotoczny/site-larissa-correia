import { Breadcrumb } from '@/components/tratamentos/Breadcrumb';
import { Catalog } from '@/components/tratamentos/Catalog';
import { clinica } from '@/content/clinica';
import { notaRevisao, tratamentos } from '@/content/tratamentos';
import { treatmentMetadata } from './metadata';

export const metadata = treatmentMetadata(
  'Tratamentos odontológicos',
  'Explore procedimentos odontológicos por categoria. Indicações e disponibilidade dependem de confirmação com a clínica.',
  '/tratamentos', 'icon-implante', 'Ilustração de um implante dentário em fundo de travertino',
);

export default function TreatmentsPage() {
  const previews = tratamentos.map(({ slug, nome, categoria, imagem, resumo }) => ({ slug, nome, categoria, imagem, resumo }));
  return (
    <>
      <div className="catalog-intro">
        <div className="frame">
          <Breadcrumb items={[{ label: 'Início', href: '/' }, { label: 'Tratamentos' }]}/>
          <p className="eyebrow">{clinica.marca}</p>
          <h1>Tratamentos odontológicos</h1>
          <p>Explore as opções de cuidado, conheça as etapas e descubra o que conversar em uma avaliação.</p>
          <p className="clinical-review">{notaRevisao}</p>
        </div>
      </div>
      <Catalog items={previews}/>
    </>
  );
}
