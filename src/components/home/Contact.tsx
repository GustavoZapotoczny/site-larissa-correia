import Link from 'next/link';
import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

export function ContactChannels() {
  const channels = [
    { label: 'WhatsApp', icon: 'chat', value: clinica.whatsapp, href: `https://wa.me/${clinica.whatsapp}`, external: true },
    { label: 'Telefone', icon: 'phone', value: clinica.telefone, href: `tel:${clinica.telefone.replace(/[^+\d]/g, '')}` },
    { label: 'E-mail', icon: 'mail', value: clinica.email, href: `mailto:${clinica.email}` },
    { label: 'Instagram', icon: 'instagram', value: clinica.instagram ? 'Acessar perfil' : '', href: clinica.instagram, external: true },
  ].filter(({value}) => Boolean(value));

  return (
    <div className="contact-panel clinic-channels">
      <h3>Canais de contato</h3>
      {channels.length ? <dl>
        {channels.map(({ label, icon, value, href, external }) => (
          <div key={label}>
            <dt><span className="clinic-channel-icon"><Icon name={icon} size={21}/></span>{label}</dt>
            <dd><a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined}>{value}</a></dd>
          </div>
        ))}
      </dl> : <p>Os canais oficiais de atendimento aguardam confirmação.</p>}
    </div>
  );
}

export function Contact({ compact = false }: { compact?: boolean }) {
  return (
    <section id={compact ? 'contato' : 'avaliacao'} className={`section booking${compact ? '' : ' clinic-booking'}`} aria-labelledby="booking-title">
      <div className="frame split booking-layout">
        <div>
          <p className="eyebrow">Agendamento</p>
          <h2 id="booking-title">{compact ? 'Vamos cuidar do seu sorriso?' : 'Agende uma avaliação'}</h2>
          <p>O agendamento online está indisponível.</p>
          {!compact && <p>Consulte os canais oficiais de atendimento da clínica.</p>}
        </div>
        {compact ? (
          <aside className="contact-panel">
            <span className="contact-icon"><Icon name="pin" size={23}/></span>
            <h3>{clinica.marca}</h3>
            <p>{clinica.endereco || clinica.cidade}</p>
            <Link className="button secondary" href="/contato#avaliacao">Ver canais de contato <Icon name="arrow" size={18}/></Link>
          </aside>
        ) : <ContactChannels/>}
      </div>
    </section>
  );
}
