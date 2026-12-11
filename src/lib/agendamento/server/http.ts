import 'server-only';
import { z } from 'zod';
import { avisoSchema, diaSchema, FalhaAgenda, instanteSchema, slugSchema } from '../protocolo-api';
import { contatoSchema } from '../validation';
import { bookingMode, type TestBookingConfig } from './config';
import { limitar } from './database';
import { getAccess } from '../../admin/session';

const maxBytes = 4096;
const baseHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

const submissionSchema = z.object({
  motivoId: slugSchema,
  data: diaSchema,
  horarioId: instanteSchema,
  avisoVersao: avisoSchema,
  contato: contatoSchema.strict().transform((value) => ({ ...value, nome: value.nome.normalize('NFC').replace(/\s+/g, ' ') })),
}).strict();

const keySchema = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);

function parseJSON(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    throw new FalhaAgenda('requisicao_invalida');
  }
}

async function boundedJSON(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    || ![null, 'identity'].includes(request.headers.get('content-encoding'))) {
    throw new FalhaAgenda('formato_invalido');
  }
  if (Number(request.headers.get('content-length')) > maxBytes) throw new FalhaAgenda('requisicao_grande');
  if (!request.body) throw new FalhaAgenda('requisicao_invalida');

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let content = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new FalhaAgenda('requisicao_grande');
      }
      content += decoder.decode(value, { stream: true });
    }
    return parseJSON(content + decoder.decode());
  } catch (error) {
    if (error instanceof FalhaAgenda) throw error;
    throw new FalhaAgenda('requisicao_invalida');
  } finally {
    reader.releaseLock();
  }
}

export async function lerSolicitacao(request: Request) {
  const key = keySchema.safeParse(request.headers.get('idempotency-key'));
  if (!key.success) throw new FalhaAgenda('requisicao_invalida');
  const payload = await boundedJSON(request);
  const info = submissionSchema.safeParse(payload);
  if (!info.success) {
    const firstField = info.error.issues[0]?.path[0];
    throw new FalhaAgenda(firstField === 'contato' ? 'contato_invalido'
      : firstField === 'data' ? 'data_invalida' : 'requisicao_invalida');
  }
  return { key: key.data, payload: info.data };
}

export async function bookingResponse(
  request: Request, scope: Parameters<typeof limitar>[1], handle: (config: TestBookingConfig) => Promise<unknown>,
) {
  try {
    const mode = bookingMode();
    if (mode.kind !== 'teste') {
      throw new FalhaAgenda(mode.kind === 'indisponivel' && mode.reason === 'configuracao'
        ? 'configuracao_incompleta' : 'agenda_fechada');
    }
    const origin = request.headers.get('origin');
    if ((request.method === 'POST' || origin !== null) && origin !== mode.config.origin
      || ['cross-site', 'same-site'].includes(request.headers.get('sec-fetch-site') ?? '')) {
      throw new FalhaAgenda('origem_invalida');
    }
    if (mode.config.remoteClinic && (await getAccess()).kind !== 'autorizado') {
      return Response.json({ erro: 'acesso_indisponivel', mensagem: 'Entre com MFA para testar o agendamento.' },
        { headers: baseHeaders, status: 403 });
    }
    await limitar(mode.config, scope);
    return Response.json(await handle(mode.config), { headers: baseHeaders });
  } catch (error) {
    const failure = error instanceof FalhaAgenda ? error : new FalhaAgenda('erro_inesperado');
    const headers = new Headers(baseHeaders);
    if (failure.status === 429) headers.set('Retry-After', '60');
    return Response.json({ erro: failure.codigo, mensagem: failure.message }, { headers, status: failure.status });
  }
}
