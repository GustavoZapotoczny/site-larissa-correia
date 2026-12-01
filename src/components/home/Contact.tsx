'use client';

import { useEffect, useState } from 'react';
import { clinica } from '@/content/clinica';
import { Icon } from './Icon';

const reasons = ['Avaliação geral', 'Clareamento', 'Lentes', 'Limpeza', 'Dor/urgência', 'Criança', 'Outro'];

export function Contact({ treatmentOptions }: { treatmentOptions: { slug: string; nome: string }[] }) {
  const [reason, setReason] = useState(reasons[0]);
  const [requested, setRequested] = useState<string>();
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('tratamento');
    const selected = treatmentOptions.find((item) => item.slug === slug);
    if (selected) {
      setRequested(selected.nome);
      setReason(selected.nome);
    }
  }, [treatmentOptions]);

  const whatsapp = clinica.whatsapp && 'https://wa.me/' + clinica.whatsapp +
    '?text=' + encodeURIComponent('Olá! Gostaria de agendar uma avaliação. Motivo: ' + reason + '.');

  return (
    <section id="contato" className="section booking" aria-labelledby="booking-title">
      <div className="frame split booking-layout" data-reveal>
        <div>
          <p className="eyebrow">Agende sua avaliação</p>
          <h2 id="booking-title">Vamos cuidar do seu sorriso?</h2>
          <p>Comece pelo motivo da sua avaliação.</p>
          <label className="reason-label" htmlFor="reason">Como podemos ajudar?</label>
          <select id="reason" value={reason} onChange={(event) => setReason(event.currentTarget.value)}>
            {(requested ? [...reasons, requested] : reasons).map((label) => <option key={label}>{label}</option>)}
          </select>
          {whatsapp ? <a className="button" href={whatsapp} target="_blank" rel="noreferrer">
            Continuar pelo WhatsApp <Icon name="arrow" size={18}/>
          </a> : <p className="muted">O contato pelo WhatsApp será disponibilizado após a confirmação do número da clínica.</p>}
        </div>
        <aside className="contact-panel">
          <span className="contact-icon"><Icon name="calendar" size={23}/></span>
          <h3>Informações da clínica</h3>
          <p>{clinica.endereco}</p>
          <p>{clinica.horarios}</p>
          <p>Telefone: {clinica.telefone.toLowerCase()}</p>
        </aside>
      </div>
      {whatsapp && <a className="button floating" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp <Icon name="arrow" size={18}/></a>}
    </section>
  );
}
