'use client';

import { useState } from 'react';
import { somarDias } from '@/lib/agendamento/calendar';
import { criarServicoDemo } from '@/lib/agendamento/demo';
import type { AgendaCenario, DateKey, Motivo } from '@/lib/agendamento/types';
import { BookingWizard } from './BookingWizard';

export function BookingDemo({ hoje, motivos, motivoInicial, cenario }: {
  hoje: DateKey; motivos: readonly Motivo[]; motivoInicial: string; cenario?: AgendaCenario;
}) {
  const limite = somarDias(hoje, 90);
  const [servico] = useState(() => criarServicoDemo(hoje, limite, cenario));

  return <BookingWizard hoje={hoje} limite={limite} motivos={motivos} motivoInicial={motivoInicial} servico={servico} modo="demonstracao"/>;
}
