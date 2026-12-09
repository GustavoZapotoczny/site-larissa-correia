'use client';

import { useEffect, useState } from 'react';
import type { z } from 'zod';
import type { OperationsFilters } from '@/lib/admin/operations';
import { operationalHistory, operationLabels } from '@/lib/admin/operations';
import { agendaReference, timeInSaoPaulo } from '@/lib/admin/agenda';
import { journeyMilestoneLabels, type AgendaCommand } from '@/lib/admin/agenda-contract';
import { AdminButton, AdminEmpty, AdminNotice } from './Primitives';
import { useAdminQuery } from './useAgendaData';
import { useAgendaCommand } from './useAgendaCommand';

export const titleValue = (value: number | null | undefined, suffix = '') => value == null ? '—' : value + suffix;

export function useOperations<T>(module: 'reception' | 'requests' | 'waiting' | 'suggestions', filters: OperationsFilters, schema: z.ZodType<T>) {
  return useAdminQuery('/api/admin/operacoes', JSON.stringify({ kind: 'read', module, filters }), schema, 'POST');
}

export function useServerClock(serverTime?: string) {
  const [clock, setClock] = useState<{ sample: string; now: number }>();
  useEffect(() => {
    if (!serverTime) return;
    const start = performance.now();
    const base = Date.parse(serverTime);
    const tick = () => setClock({ sample: serverTime, now: base + performance.now() - start });
    tick();
    const timer = setInterval(tick, 10000);
    return () => clearInterval(timer);
  }, [serverTime]);
  return clock?.sample === serverTime && clock ? clock.now : serverTime ? Date.parse(serverTime) : undefined;
}

export function useOperationalCommand(scope: string, refresh: () => void, done?: () => void) {
  const [notice, setNotice] = useState('');
  const command = useAgendaCommand(scope, (operation) => {
    setNotice(operationLabels[operation.op] + ' · operação registrada.');
    done?.();
    refresh();
  }, (result) => {
    setNotice(result.state === 'committed' ? 'Operação recuperada. Referência ' + agendaReference(result.result.id) + '.'
      : 'A tentativa foi encerrada sem gravação. Você pode iniciar nova operação.');
    done?.();
    refresh();
  });
  return { command, notice };
}

export function OperationRecovery({ command }: { command: ReturnType<typeof useAgendaCommand> }) {
  if (!command.waiting) return null;
  return <div className="adm-agenda-recovery">
    <AdminNotice>Há uma operação anterior aguardando verificação.</AdminNotice>
    <AdminButton disabled={command.busy} onClick={() => void command.recover()}>Verificar operação anterior</AdminButton>
    {command.message && <AdminNotice kind="error">{command.message}</AdminNotice>}
  </div>;
}

export function OperationsIssue({ issue, hasData, retry }: { issue?: string; hasData: boolean; retry: () => void }) {
  if (!issue && hasData) return null;
  return issue ? <div className="adm-ops-status"><AdminNotice kind="error">{issue}</AdminNotice>
    <AdminButton onClick={retry}>Tentar novamente</AdminButton></div> : <p className="adm-caption" role="status">Consultando registros locais…</p>;
}

export function Pager({ page, more, select }: { page: number; more?: boolean; select: (page: number) => void }) {
  if (!more && !page) return null;
  return <nav className="adm-audit-pagination" aria-label="Paginação">
    <AdminButton disabled={page===0} onClick={() => select(page-1)}>Anterior</AdminButton>
    <span>Página {page+1}</span>
    <AdminButton disabled={!more || page>=199} onClick={() => select(page+1)}>Próxima</AdminButton>
  </nav>;
}

export function OperationHistory({ id, module }: { id: string; module: 'reception' | 'waiting' }) {
  const { data, error, refresh } = useAdminQuery('/api/admin/operacoes',
    JSON.stringify({ kind: 'history', module, id }), operationalHistory, 'POST');
  return <section className="adm-ops-history">
    <h3>Histórico operacional</h3>
    <OperationsIssue hasData={!!data} issue={error} retry={refresh}/>
    {data && (!data.length ? <AdminEmpty title="Sem registros anteriores" description="As operações concluídas aparecerão aqui."/>
      : <ol>{data.map((record) => <li key={record.key}>
        <strong>{operationLabels[record.operation as AgendaCommand['op']] ?? record.operation}</strong>
        <small>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(record.date))}
          {' · '}{timeInSaoPaulo(record.date)}</small>
        {record.milestone && record.before && record.after && <>
          <small>{journeyMilestoneLabels[record.milestone]} · {formatCorrectionTime(record.before)} → {formatCorrectionTime(record.after)}</small>
          <small>{record.reason === 'erro-de-registro' ? 'Erro de registro' : 'Ajuste de horário verificado'}</small>
        </>}
      </li>)}</ol>)}
  </section>;
}

const correctionTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'America/Sao_Paulo' });
const formatCorrectionTime = (value: string) => correctionTime.format(new Date(value));
