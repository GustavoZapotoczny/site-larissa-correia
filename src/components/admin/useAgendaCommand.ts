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

  useEffect(() => {
    try { setWaiting(storedAttempt(storageKey)); }
    catch { setMessage('O navegador não permitiu restaurar a tentativa anterior.'); }
  }, [storageKey]);

  function forget() {
    sessionStorage.removeItem(storageKey);
    setWaiting(undefined);
  }

  async function send(command: AgendaCommand) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    let sent = false;
    try {
      const previous = storedAttempt(storageKey);
      if (previous) {
        setWaiting(previous);
        setMessage('Verifique a operação anterior antes de iniciar outra.');
        return;
      }
      const attempt = { key: crypto.randomUUID(), operation: command.op, startedAt: new Date().toISOString() };
      sessionStorage.setItem(storageKey, JSON.stringify(attempt));
      setWaiting(attempt);
      sent = true;
      await agendaPost({ kind: 'command', key: attempt.key, command });
      forget();
      saved(command);
    } catch (error) {
      if (sent && rejectedAgendaCommand(error)) forget();
      setMessage(sent
        ? agendaErrorMessage(error, 'A confirmação não chegou. Use “Verificar operação anterior” antes de tentar novamente.')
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
        setMessage('A janela de verificação terminou e não há comprovante disponível. Confira a Agenda e a Auditoria. A tentativa permanece pendente.');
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
