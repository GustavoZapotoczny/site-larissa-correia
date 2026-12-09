'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { clinica } from '@/content/clinica';
import { motivoDoContato } from '@/content/agendamento';
import { formularioAgendaHref } from '@/content/tratamento-links';
import { Icon } from './Icon';

type BookingEntry = 'teste' | 'demonstracao' | 'indisponivel';

const reasons = ['Avaliação geral', 'Clareamento', 'Lentes', 'Limpeza', 'Dor/urgência', 'Criança', 'Outro'];

export function BookingFields({ initialReason = reasons[0], initialTreatment, mode, pending = false }: {
  initialReason?: string; initialTreatment?: string; mode: BookingEntry; pending?: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [reason, setReason] = useState(initialReason);
  useEffect(() => setReady(true), []);
  const options = reasons.includes(initialReason) ? reasons : [...reasons, initialReason];
  const motivo = (reason === initialReason && initialTreatment) || motivoDoContato(reason);
  const message = `Olá! Gostaria de agendar uma avaliação na ${clinica.marca}. Motivo: ${reason}.`;
  const whatsapp = clinica.whatsapp && `https://wa.me/${clinica.whatsapp}?text=${encodeURIComponent(message)}`;
  const label = mode === 'teste' ? 'Escolher data e horário' : 'Abrir demonstração';
  const available = ready && !pending;

  return (
    <>
      <label className="reason-label" htmlFor="reason">Motivo do atendimento</label>
      <select id="reason" value={reason} disabled={!available} onChange={(event) => setReason(event.currentTarget.value)}>
        {options.map((label) => <option key={label}>{label}</option>)}
      </select>
      {mode !== 'indisponivel' && (available
        ? <Link className="button secondary" href={formularioAgendaHref(motivo)}>{label} <Icon name="arrow" size={18}/></Link>
        : <span className="button secondary" aria-disabled="true">{label} <Icon name="arrow" size={18}/></span>)}
      {mode === 'teste' && <p className="muted">Ambiente de testes. Use dados fictícios. Nenhuma consulta real é reservada.</p>}
      {whatsapp ? <a className="button" href={whatsapp} target="_blank" rel="noreferrer">
        Continuar pelo WhatsApp <Icon name="arrow" size={18}/>
      </a> : <p className="muted">O agendamento pelo WhatsApp estará disponível após a confirmação do número da clínica.</p>}
      {whatsapp && <a className="button floating" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp <Icon name="arrow" size={18}/></a>}
    </>
  );
}

export function BookingReason({ options, mode }: { options: { slug: string; nome: string }[]; mode: BookingEntry }) {
  const slug = useSearchParams().get('tratamento');
  const requested = options.find((item) => item.slug === slug);
  return <BookingFields key={requested?.slug} initialReason={requested?.nome} initialTreatment={requested?.slug} mode={mode}/>;
}
