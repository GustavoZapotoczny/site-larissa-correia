import Link from 'next/link';
import { Suspense } from 'react';
import { clinica } from '@/content/clinica';
import { bookingMode } from '@/lib/agendamento/server/config';
import { tratamentos } from '@/content/tratamentos';
import { BookingFields, BookingReason } from './BookingReason';
import { Icon } from './Icon';

const treatmentOptions = tratamentos.map(({ slug, nome }) => ({ slug, nome }));

function Channels() {
  const channels = [
    { label: 'WhatsApp', icon: 'chat', value: clinica.whatsapp, href: `https://wa.me/${clinica.whatsapp}`, external: true },
    { label: 'Telefone', icon: 'phone', value: clinica.telefone, href: `tel:${clinica.telefone.replace(/[^+\d]/g, '')}` },
    { label: 'E-mail', icon: 'mail', value: clinica.email, href: `mailto:${clinica.email}` },
    { label: 'Instagram', icon: 'instagram', value: clinica.instagram ? 'Acessar perfil' : '', href: clinica.instagram, external: true },
  ];

  return (
    <div className="contact-panel clinic-channels">
      <h3>Canais de contato</h3>
      <dl>
        {channels.map(({ label, icon, value, href, external }) => (
          <div key={label}>
            <dt><span className="clinic-channel-icon"><Icon name={icon} size={21}/></span>{label}</dt>
            <dd>{value ? <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>{value}</a> : 'A confirmar'}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function Contact({ compact = false }: { compact?: boolean }) {
  const mode = bookingMode().kind;
  return (
    <section id={compact ? 'contato' : 'avaliacao'} className={`section booking${compact ? '' : ' clinic-booking'}`} aria-labelledby="booking-title">
      <div className="frame split booking-layout">
        <div>
          <p className="eyebrow">Agendamento</p>
          <h2 id="booking-title">{compact ? 'Vamos cuidar do seu sorriso?' : 'Agende uma avaliação'}</h2>
          <p>Escolha o motivo do atendimento.</p>
          <Suspense fallback={<BookingFields mode={mode} pending/>}>
            <BookingReason options={treatmentOptions} mode={mode}/>
          </Suspense>
        </div>
        {compact ? (
          <aside className="contact-panel">
            <span className="contact-icon"><Icon name="pin" size={23}/></span>
            <h3>{clinica.marca}</h3>
            <p>{clinica.endereco || clinica.cidade}</p>
            <Link className="button secondary" href="/contato">Ver canais de contato <Icon name="arrow" size={18}/></Link>
          </aside>
        ) : <Channels/>}
      </div>
    </section>
  );
}
