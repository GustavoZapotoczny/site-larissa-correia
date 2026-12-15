'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { patientRequest, type PatientResult, type views } from '@/lib/portal/contracts';
import { PortalWorkspace } from './Workspace';

const visitId = 'd0000000-0000-4000-8000-000000000001';
const staffId = 'd0000000-0000-4000-8000-000000000002';
const serviceId = 'd0000000-0000-4000-8000-000000000003';
const fileId = 'd0000000-0000-4000-8000-000000000004';

function createSession() {
  const requests: PatientResult<'requests'> = [];
  const receipts = new Map<string, string>();
  const preferences: NonNullable<PatientResult<'profile'>['preferences']> = {
    blocked: false, channels: { email: null, sms: null, whatsapp: null }, history: [],
  };
  const day = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const start = day + 'T13:00:00Z';
  const displayName = 'Profissional de demonstração';
  const service = 'Avaliação fictícia';
  const release = { id: fileId, title: 'Documento de exemplo', stage: null, guidance: null,
    released_at: start, version: 1, state: 'available', professional: displayName };
  return async (payload: unknown, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    const request = patientRequest.parse(payload);
    if (request.action === 'file') {
      if (request.id !== fileId) throw new Error('Exemplo indisponível.');
      const response = await fetch('/api/admin/portal-homologacao', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('A sessão do ensaio terminou. Volte ao painel.');
      return response;
    }
    if (request.action === 'read') {
      switch (request.query.op) {
        case 'home': case 'profile':
          return Response.json({ name: 'Paciente Fictício ICON', phone: null, email: 'paciente@example.invalid', preferences,
            next: { id: visitId, start, professional: displayName, service } });
        case 'agenda':
          return Response.json({ services: [{ id: serviceId, name: service }], visits: [{ id: visitId, starts_at: start,
            ends_at: day + 'T13:30:00Z', status: 'confirmado', professional: displayName, service, actionable: true, attendance: true }] });
        case 'slots':
          return Response.json([{ staff: staffId, professional: displayName, time: '10:00' }]);
        case 'treatment':
          return Response.json([{ ...release, title: 'Plano fictício', stage: 'planned' }]);
        case 'documents':
          return Response.json([release]);
        case 'financial':
          return Response.json({ titles: [{ id: visitId, created_at: start, amount: '15000',
            parts: [{ number: 1, due: day, amount: '15000', paid: '0', balance: '15000', status: 'open' }], payments: [] }],
            releases: [{ id: fileId, title: 'Proposta de exemplo', kind: 'budget', released_at: start, amount: '15000', state: null }] });
        case 'requests':
          return Response.json(requests.slice((request.query.page ?? 0)*16, ((request.query.page ?? 0)+1)*16));
      }
    }
    const existing = receipts.get(request.key);
    if (existing) return Response.json({ id: existing });
    const command = request.command;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (command.op === 'consent' || command.op === 'revoke') {
      preferences.channels[command.channel] = command.op;
      preferences.history.unshift({ channel: command.channel, action: command.op, legal_basis: 'Ensaio fictício', recorded_at: now });
    } else if (command.op === 'block') {
      preferences.blocked = true;
      preferences.history.unshift({ channel: null, action: 'block', legal_basis: 'Ensaio fictício', recorded_at: now });
    } else {
      requests.unshift({ id, kind: command.op, state: 'pending', created_at: now, decided_at: null, response: null,
        desired_day: 'day' in command ? command.day : null,
        desired_start: 'time' in command ? command.time : null });
    }
    receipts.set(request.key, id);
    return Response.json({ id });
  };
}

export function PortalDemo() {
  const router = useRouter();
  const [view, setView] = useState<keyof typeof views>('inicio');
  const [request] = useState(createSession);
  return <section className="pt-root" aria-label="Ensaio do Portal do Paciente">
    <div className="pt-main">
      <p className="pt-notice">Sessão fictícia isolada. As ações deste ensaio ficam na memória desta tela.</p>
      <PortalWorkspace view={view} demo={{ request, change: setView, leave: () => router.push('/admin') }}/>
    </div>
  </section>;
}
