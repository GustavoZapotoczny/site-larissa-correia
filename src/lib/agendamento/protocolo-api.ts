import { z } from 'zod';
import type { DateKey, MonthKey } from './types';

function dataValida(value: string) {
  const stamp = new Date(value + 'T00:00:00Z');
  return Number.isFinite(stamp.getTime()) && stamp.toISOString().slice(0, 10) === value;
}

export const diaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(dataValida).transform((value) => value as DateKey);
export const mesSchema = z.string().regex(/^\d{4}-\d{2}$/).refine((value) => dataValida(value + '-01'))
  .transform((value) => value as MonthKey);
export const slugSchema = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const instanteSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00Z$/)
  .refine((value) => dataValida(value.slice(0, 10)));
export const avisoSchema = z.string().regex(/^[a-zA-Z0-9._-]{1,48}$/);

export const catalogoSchema = z.object({
  hoje: diaSchema,
  limite: diaSchema,
  avisoVersao: avisoSchema,
  motivos: z.array(z.object({
    id: slugSchema, label: z.string().min(1).max(120), tratamento: slugSchema.nullable(), procedimento: z.boolean(),
  }).strict()),
}).strict();

export const diasSchema = z.array(z.object({ data: diaSchema, disponivel: z.boolean() }).strict());
export const horariosSchema = z.array(z.object({
  id: instanteSchema, inicio: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  duracaoMinutos: z.number().int().positive(), padraoIntervaloMinutos: z.number().int().nonnegative(),
  vagasRestantes: z.number().int().positive(),
}).strict());
export const reciboSchema = z.object({ protocolo: z.string().regex(/^TST-[A-F0-9]{32}$/), estado: z.literal('solicitado') }).strict();

const errosAgenda = {
  agenda_fechada: [503, 'O agendamento online está indisponível. Consulte os canais da clínica.'],
  configuracao_incompleta: [503, 'O ambiente de teste ainda não está configurado para receber solicitações.'],
  servico_indisponivel: [409, 'Este motivo está indisponível. Volte à seleção e escolha outro.'],
  horario_indisponivel: [409, 'O horário selecionado não está mais disponível. Escolha outro horário.'],
  data_invalida: [400, 'A data está fora do período disponível. Escolha outra data.'],
  contato_invalido: [422, 'Revise os dados de contato preenchidos.'],
  idempotencia_conflito: [409, 'Os dados desta tentativa mudaram. Volte à revisão antes de enviar.'],
  aviso_atualizado: [409, 'O aviso de privacidade mudou. Reabra o formulário para ler a versão atual.'],
  limite_requisicoes: [429, 'O limite de tentativas foi atingido. Aguarde um minuto e tente novamente.'],
  falha_banco: [503, 'Não foi possível acessar a agenda agora. Tente novamente em instantes.'],
  tempo_esgotado: [504, 'A agenda demorou para responder. Tente novamente em instantes.'],
  requisicao_invalida: [400, 'Não foi possível interpretar a solicitação.'],
  requisicao_grande: [413, 'Os dados enviados excedem o limite permitido.'],
  origem_invalida: [403, 'Acesse o formulário pelo endereço autorizado do ambiente de teste.'],
  formato_invalido: [415, 'O formato dos dados enviados não é compatível.'],
  erro_inesperado: [500, 'Ocorreu uma falha inesperada. Tente novamente em instantes.'],
} as const;

export type CodigoAgenda = keyof typeof errosAgenda;
export class FalhaAgenda extends Error {
  readonly status: number;
  constructor(readonly codigo: CodigoAgenda) {
    super(errosAgenda[codigo][1]);
    this.name = 'FalhaAgenda';
    this.status = errosAgenda[codigo][0];
  }
}

export function codigoAgenda(valor: unknown): CodigoAgenda {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(errosAgenda, valor)
    ? valor as CodigoAgenda : 'erro_inesperado';
}
