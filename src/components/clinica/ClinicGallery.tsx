'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import type { ClinicPhoto } from '@/content/clinica';
import { Icon } from '@/components/home/Icon';

export function ClinicGallery({ photos }: { photos: readonly ClinicPhoto[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const photo = index === null ? undefined : photos[index];

  function browse(offset: number) {
    setIndex((current) => current === null ? current : (current + offset + photos.length) % photos.length);
  }

  if (!photos.length) return null;

  return (
    <section className="section clinic-gallery" aria-labelledby="clinic-gallery-title">
      <div className="frame">
        <h2 id="clinic-gallery-title">Nossa estrutura</h2>
        <ul className="clinic-gallery-list">
          {photos.map((item, position) => (
            <li key={item.src}>
              <button type="button" aria-label={`Ampliar: ${item.legenda || item.alt}`} onClick={(event) => {
                opener.current = event.currentTarget;
                setIndex(position);
                dialog.current?.showModal();
              }}>
                <Image src={item.src} alt={item.alt} width={item.largura} height={item.altura} sizes="(max-width: 700px) 78vw, 450px"/>
                {item.legenda && <span>{item.legenda}</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <dialog ref={dialog} className="clinic-gallery-modal" aria-labelledby="clinic-photo-title"
        onClose={() => {
          setIndex(null);
          opener.current?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            browse(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}>
        <div className="clinic-gallery-bar">
          <h3 id="clinic-photo-title">Nossa estrutura</h3>
          <button type="button" className="button secondary" onClick={() => dialog.current?.close()}><Icon name="close" size={18}/> Fechar</button>
        </div>
        {photo && (
          <figure className="clinic-gallery-photo"
            onTouchStart={(event) => {
              const touch = event.touches[0];
              touchStart.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchCancel={() => { touchStart.current = null; }}
            onTouchEnd={(event) => {
              const start = touchStart.current;
              touchStart.current = null;
              if (!start || event.touches.length) return;
              const end = event.changedTouches[0];
              const dx = end.clientX - start.x;
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(end.clientY - start.y)) browse(dx < 0 ? 1 : -1);
            }}>
            <Image src={photo.src} alt={photo.alt} width={photo.largura} height={photo.altura} sizes="(max-width: 800px) 88vw, 840px"/>
            <figcaption>{photo.legenda}</figcaption>
          </figure>
        )}
        {photos.length > 1 && (
          <div className="clinic-gallery-controls">
            <button type="button" className="button secondary" onClick={() => browse(-1)}>Anterior</button>
            <span role="status">{index === null ? '' : `Foto ${index + 1} de ${photos.length}`}</span>
            <button type="button" className="button secondary" onClick={() => browse(1)}>Próxima</button>
          </div>
        )}
      </dialog>
    </section>
  );
}
