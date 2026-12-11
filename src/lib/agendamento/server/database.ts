import 'server-only';
import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  catalogoSchema, diasSchema, FalhaAgenda, horariosSchema, reciboSchema, type CodigoAgenda,
} from '../protocolo-api';
import { diasDoMes } from '../calendar';
import type { DadosContato, DateKey, MonthKey } from '../types';
import type { Database } from './database.types';
import type { TestBookingConfig } from './config';

type RateScope = 'catalog' | 'availability' | 'requests';
type RpcResult = { data: unknown; error: { code: string } | null; status: number };

const errosSql: Record<string, CodigoAgenda> = {
  BK001: 'agenda_fechada', BK002: 'servico_indisponivel', BK003: 'horario_indisponivel',
  BK004: 'idempotencia_conflito', BK005: 'data_invalida', BK006: 'contato_invalido',
  BK007: 'aviso_atualizado', '22007': 'data_invalida', '22008': 'data_invalida', '57014': 'tempo_esgotado',
};

function digest(config: TestBookingConfig, category: string, value: string) {
  return createHmac('sha256', config.hmacSecret).update(category + '\0' + value).digest('hex');
}

function api(config: TestBookingConfig) {
  const client = createClient<Database, 'booking_api'>(config.supabaseUrl, config.supabaseKey, {
    db: { schema: 'booking_api' },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: 'no-store', redirect: 'error' }) },
  });
  return client;
}

async function consultar(call: (signal: AbortSignal) => PromiseLike<RpcResult>) {
  const signal = AbortSignal.timeout(5000);
  const result = await call(signal).then((response) => response, () => {
    throw new FalhaAgenda(signal.aborted ? 'tempo_esgotado' : 'falha_banco');
  });
  if (signal.aborted) throw new FalhaAgenda('tempo_esgotado');
  if (result.error) {
    const code = Object.prototype.hasOwnProperty.call(errosSql, result.error.code) ? errosSql[result.error.code] : 'falha_banco';
    throw new FalhaAgenda(code);
  }
  return result.data;
}

export async function limitar(config: TestBookingConfig, scope: RateScope) {
  if (config.remoteClinic) {
    const clinic = await consultar((signal) => api(config).rpc('clinic_instance').abortSignal(signal));
    if (clinic !== config.remoteClinic) throw new FalhaAgenda('configuracao_incompleta');
  }
  // The test deployment shares a bucket. Never trust a client-supplied forwarding header.
  const subject = digest(config, 'rate', config.origin);
  const allowed = await consultar((signal) => api(config).rpc('consume_rate_limit', {
    p_scope: scope, p_subject: subject,
  }).abortSignal(signal));
  if (allowed === false) throw new FalhaAgenda('limite_requisicoes');
  if (allowed !== true) throw new FalhaAgenda('falha_banco');
}

export async function consultarCatalogo(config: TestBookingConfig) {
  const value = await consultar((signal) => api(config).rpc('catalog').abortSignal(signal));
  return catalogoSchema.parse(value);
}

export async function consultarDisponibilidade(
  config: TestBookingConfig, service: string, filtro: { mes: MonthKey } | { data: DateKey },
) {
  const dias = 'mes' in filtro ? diasDoMes(filtro.mes) : [filtro.data];
  const value = await consultar((signal) => api(config).rpc('availability', {
    p_service: service, p_from: dias[0], p_through: dias[dias.length - 1], p_days: 'mes' in filtro,
  }).abortSignal(signal));
  return 'mes' in filtro ? diasSchema.parse(value) : horariosSchema.parse(value);
}

type BookingRequest = {
  motivoId: string; data: DateKey; horarioId: string; avisoVersao: string; contato: DadosContato;
};

export async function registrarSolicitacao(config: TestBookingConfig, request: BookingRequest, key: string) {
  const { motivoId, data, horarioId, avisoVersao, contato } = request;
  const args = {
    p_service: motivoId, p_day: data, p_start: horarioId, p_notice_version: avisoVersao,
    p_full_name: contato.nome, p_phone: '+55' + contato.telefone, p_email: contato.email,
  };
  const value = await consultar((signal) => api(config).rpc('request_appointment', {
    ...args, p_key_digest: digest(config, 'key', key),
    p_request_digest: digest(config, 'request', JSON.stringify(args)),
  }).abortSignal(signal));
  return reciboSchema.parse(value);
}
