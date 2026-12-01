import Image from 'next/image';
import Link from 'next/link';
import { categorias, type Tratamento } from '@/content/tratamentos';
import { tratamentoHref } from '@/content/tratamento-links';
import { Icon } from '@/components/home/Icon';

export type TreatmentPreview = Pick<Tratamento, 'slug' | 'nome' | 'categoria' | 'imagem' | 'resumo'>;

export function TreatmentCard({ item, heading: Heading = 'h2', eager = false }: { item: TreatmentPreview; heading?: 'h2' | 'h3'; eager?: boolean }) {
  const category = categorias.find(([id]) => id === item.categoria)?.[1];
  return (
    <Link href={tratamentoHref(item.slug)} className="catalog-card">
      <div className="catalog-card-image">
        <Image src={'/images/' + item.imagem + '.webp'} alt="" fill loading={eager ? 'eager' : 'lazy'} sizes="(max-width: 610px) 92vw, (max-width: 950px) 45vw, 29vw"/>
      </div>
      <div className="catalog-card-copy">
        <p className="catalog-category">{category}</p>
        <Heading>{item.nome}</Heading>
        <p>{item.resumo}</p>
        <span className="catalog-card-arrow" aria-hidden="true"><Icon name="arrow" size={19}/></span>
      </div>
    </Link>
  );
}
