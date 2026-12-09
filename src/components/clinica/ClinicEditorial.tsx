import Image from 'next/image';

export function ClinicEditorial({ priority = false }: { priority?: boolean }) {
  return (
    <figure className="clinic-editorial">
      <div className="clinic-editorial-image">
        <Image src="/images/icon-institucional.webp" alt="Composição arquitetônica com travertino, arco e ramos de oliveira"
          fill priority={priority} sizes="(max-width: 800px) 94vw, (max-width: 1650px) 46vw, 740px"/>
      </div>
      <figcaption>Composição conceitual ilustrativa</figcaption>
    </figure>
  );
}
