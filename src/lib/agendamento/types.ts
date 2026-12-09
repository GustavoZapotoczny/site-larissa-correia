export const fusoAgenda = 'America/Sao_Paulo';
export const agendamentoDemo = process.env.NODE_ENV === 'development';

export type DateKey = `${number}-${number}-${number}`;
export type MonthKey = `${number}-${number}`;
export type AgendaCenario = 'falha-disponibilidade' | 'sem-horarios' | 'falha-envio';

export type Motivo = { id: string; label: string; procedimento?: boolean };
export type DisponibilidadeDia = { data: DateKey; disponivel: boolean };
export type Horario = {
  id: string;
  inicio: string;
  duracaoMinutos: number;
  padraoIntervaloMinutos: number;
  vagasRestantes: number;
};

export type DadosContato = { nome: string; telefone: string; email: string; ciente: boolean };
export type Solicitacao = { motivoId: string; data: DateKey; horarioId: string; contato: DadosContato };
export type EstadoAgendamento = 'solicitado' | 'confirmado' | 'recusado' | 'cancelado' | 'expirado'
  | 'remarcado' | 'concluido' | 'nao-compareceu';
export type ModoFormulario = 'demonstracao' | 'teste';

export type ResultadoSolicitacao =
  | { modo: 'demonstracao' }
  | { modo: 'servidor'; protocolo: string; estado: EstadoAgendamento };

export interface ServicoAgendamento {
  consultarDias(filtro: { mes: MonthKey; motivoId: string }, signal: AbortSignal): Promise<DisponibilidadeDia[]>;
  consultarHorarios(filtro: { data: DateKey; motivoId: string }, signal: AbortSignal): Promise<Horario[]>;
  solicitar(dados: Solicitacao, signal: AbortSignal, chave?: string): Promise<ResultadoSolicitacao>;
}

export function cenarioAgenda(valor: string | string[] | undefined): AgendaCenario | undefined {
  switch (valor) {
    case 'falha-disponibilidade':
    case 'sem-horarios':
    case 'falha-envio':
      return valor;
    default:
      return undefined;
  }
}
