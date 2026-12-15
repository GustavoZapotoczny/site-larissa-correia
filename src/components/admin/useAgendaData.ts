'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { z } from 'zod';
import { operationalAgenda } from '@/lib/admin/agenda-contract';

class AgendaRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

async function agendaResponse(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new AgendaRequestError(data.mensagem ?? 'A agenda está indisponível.', response.status, data.codigo);
  return data;
}

export async function agendaPost(body: object, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(10000);
  const response = await fetch('/api/admin/agenda', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline, cache: 'no-store',
  });
  return agendaResponse(response);
}

export const rejectedAgendaCommand = (error: unknown) =>
  error instanceof AgendaRequestError && (error.code === 'BK001' ||
    (error.status >= 400 && error.status < 500 && error.status !== 408 && error.code !== 'BK004'));
export const agendaErrorMessage = (error: unknown, fallback: string) =>
  error instanceof AgendaRequestError ? error.message : fallback;

let renewal: Promise<Response> | undefined;
function renewSession() {
  renewal ??= fetch('/api/admin/session/refresh', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
  }).finally(() => { renewal = undefined; });
  return renewal;
}

export function useAdminQuery<T>(url: string, query: string, schema: z.ZodType<T>, method: 'GET' | 'POST' = 'GET') {
  const [snapshot, setSnapshot] = useState<{ query: string; data: T }>();
  const [failure, setFailure] = useState<{ query: string; message: string; denied: boolean; expired: boolean }>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const lastPoll = useRef(0);
  useEffect(() => {
    let request: AbortController | undefined;
    async function load(immediate = false) {
      if (request && !immediate) return;
      request?.abort();
      const current = new AbortController();
      request = current;
      lastPoll.current = Date.now();
      try {
        const read = () => fetch(method === 'GET' ? url + '?' + query : url, {
          method,
          ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: query } : {}),
          signal: AbortSignal.any([current.signal, AbortSignal.timeout(5000)]), cache: 'no-store',
        });
        let response = await read();
        if (response.status === 401 && !current.signal.aborted) {
          const refreshed = await renewSession();
          if (current.signal.aborted) return;
          if (refreshed.ok) response = await read();
          else if (refreshed.status !== 401) throw new AgendaRequestError('Não foi possível renovar a sessão agora. Tente novamente.', refreshed.status);
        }
        const data = schema.safeParse(await agendaResponse(response));
        if (!data.success) throw new AgendaRequestError('A agenda retornou uma resposta incompleta. Tente novamente.', 503);
        if (!current.signal.aborted) { setSnapshot({ query, data: data.data }); setFailure(undefined); }
      } catch (error) {
        if (!current.signal.aborted) {
          const denied = error instanceof AgendaRequestError && [401, 403, 404].includes(error.status);
          setFailure({ query, denied, expired: error instanceof AgendaRequestError && error.status === 401,
            message: agendaErrorMessage(error, 'Não foi possível atualizar a agenda. Tente novamente.') });
          if (denied) setSnapshot(undefined);
        }
      } finally {
        if (request === current) request = undefined;
      }
    }
    const onFocus = () => {
      if (!document.hidden && Date.now() - lastPoll.current > 500) void load(true);
    };
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 8000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [method, query, revision, schema, url]);
  const issue = failure?.query === query ? failure : undefined;
  return { data: snapshot?.query === query ? snapshot.data : undefined, lastData: snapshot?.data,
    error: issue?.message, denied: !!issue?.denied, expired: !!issue?.expired, refresh };
}

export function useAgendaData(query: string) {
  return useAdminQuery('/api/admin/agenda', query, operationalAgenda);
}
