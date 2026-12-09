'use client';

import { useEffect, useRef, useState } from 'react';
import { agendaRecovery, pendingAgendaAttempt, type AgendaCommand, type AgendaRecovery, type PendingAgendaAttempt } from '@/lib/admin/agenda-contract';
import { agendaErrorMessage, agendaPost, rejectedAgendaCommand } from './useAgendaData';

function storedAttempt(storageKey: string) {
  const stored = sessionStorage.getItem(storageKey);
  if (!stored) return undefined;
  return pendingAgendaAttempt.parse(JSON.parse(stored));
}

export function useAgendaCommand(scope: string, saved: (command: AgendaCommand) => void, recovered: (result: AgendaRecovery) => void) {
  const storageKey = 'icon_agenda_attempt:' + scope;
  const [waiting, setWaiting] = useState<PendingAgendaAttempt>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const payload = useRef<{ key: string; value: string } | undefined>(undefined);

  useEffect(() => {
    try { setWaiting(storedAttempt(storageKey)); }
    catch { setMessage('O navegador não permitiu restaurar a tentativa anterior.'); }
  }, [storageKey]);

  function forget() {
    sessionStorage.removeItem(storageKey);
    payload.current = undefined;
    setWaiting(undefined);
  }

  async function send(command: AgendaCommand) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    let sent = false;
    let retry = false;
    try {
      const value = JSON.stringify(command);
      const previous = storedAttempt(storageKey);
      if (previous && (payload.current?.key !== previous.key || payload.current.value !== value)) {
        setMessage('Verifique a operação anterior antes de iniciar outra.');
        return;
      }
      retry = !!previous;
      const attempt = previous ?? { key: crypto.randomUUID(), operation: command.op, startedAt: new Date().toISOString() };
      sessionStorage.setItem(storageKey, JSON.stringify(attempt));
      setWaiting(attempt);
      payload.current = { key: attempt.key, value };
      sent = true;
      await agendaPost({ kind: 'command', key: attempt.key, command });
      forget();
      saved(command);
    } catch (error) {
      if (sent && !retry && rejectedAgendaCommand(error)) forget();
      setMessage(sent
        ? agendaErrorMessage(error, 'A resposta não chegou. Verifique a operação anterior ou repita com os mesmos dados.')
        : 'Não foi possível salvar a referência da tentativa neste navegador.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  async function recover() {
    if (pending.current || !waiting) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const value = agendaRecovery.parse(await agendaPost({ kind: 'recover', ...waiting }));
      if (value.state === 'unknown') {
        setMessage('A janela de verificação terminou. Confira a agenda e a auditoria antes de iniciar outra operação.');
        return;
      }
      forget();
      recovered(value);
    } catch (error) {
      setMessage(agendaErrorMessage(error, 'Não foi possível verificar a operação agora. Tente novamente.'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { busy, message, waiting, send, recover, clearMessage: () => setMessage('') };
}

export type AgendaCommandController = ReturnType<typeof useAgendaCommand>;
