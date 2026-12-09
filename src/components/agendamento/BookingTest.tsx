'use client';

import { useState } from 'react';
import { criarServicoHttp } from '@/lib/agendamento/http-client';
import type { DateKey, Motivo } from '@/lib/agendamento/types';
import { BookingWizard } from './BookingWizard';

export function BookingTest({ hoje, limite, motivos, motivoInicial, avisoVersao }: {
  hoje: DateKey; limite: DateKey; motivos: readonly Motivo[]; motivoInicial: string; avisoVersao: string;
}) {
  const [servico] = useState(() => criarServicoHttp(avisoVersao));
  return <BookingWizard hoje={hoje} limite={limite} motivos={motivos} motivoInicial={motivoInicial}
    servico={servico} modo="teste"/>;
}
