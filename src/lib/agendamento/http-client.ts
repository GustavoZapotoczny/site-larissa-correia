import { z } from 'zod';
import { codigoAgenda, diasSchema, FalhaAgenda, horariosSchema, reciboSchema } from './protocolo-api';
import type { ServicoAgendamento } from './types';

const base = '/api/agendamento';

async function consultar<S extends z.ZodTypeAny>(schema: S, caminho: string, options: RequestInit): Promise<z.output<S>> {
  let response: Response;
  try {
    response = await fetch(base + caminho, { ...options, cache: 'no-store', credentials: 'omit' });
  } catch {
    throw new FalhaAgenda('falha_banco');
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const codigo = payload && typeof payload === 'object' && 'erro' in payload ? payload.erro : null;
    throw new FalhaAgenda(codigoAgenda(codigo));
  }
  const info = schema.safeParse(payload);
  if (!info.success) throw new FalhaAgenda('erro_inesperado');
  return info.data;
}

export function criarServicoHttp(avisoVersao: string): ServicoAgendamento {
  return {
    consultarDias({ motivoId, mes }, signal) {
      return consultar(diasSchema, '/disponibilidade?mes=' + mes, { headers: { 'X-Booking-Service': motivoId }, signal });
    },
    consultarHorarios({ motivoId, data }, signal) {
      return consultar(horariosSchema, '/disponibilidade?data=' + data, { headers: { 'X-Booking-Service': motivoId }, signal });
    },
    async solicitar(dados, signal, chave) {
      if (!chave) throw new FalhaAgenda('requisicao_invalida');
      const result = await consultar(reciboSchema, '/solicitacoes', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': chave },
        body: JSON.stringify({ ...dados, avisoVersao }),
      });
      return { modo: 'servidor', ...result };
    },
  };
}
